import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHandler } from './src/server-core.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.join(__dirname, 'dist');
const BASE_URL = new URL(process.env.FREEWAI_PUBLIC_ORIGIN || 'https://freewai.cloud.run').origin;
const MAX_BODY_BYTES = 256 * 1024;
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

// Load generated catalog & discovery texts once at startup
let catalog = null;
let llmsTxt = '';
let skillMd = '';

function loadStaticArtifacts() {
  try {
    const raw = fs.readFileSync(path.join(distDir, 'catalog.json'), 'utf8');
    catalog = JSON.parse(raw);
  } catch (err) {
    console.warn('[server] catalog.json not found yet — run npm run build first.', err?.message || '');
    catalog = null;
  }
  try {
    llmsTxt = fs.readFileSync(path.join(distDir, 'llms.txt'), 'utf8');
  } catch {
    llmsTxt = '# FreewAi\n\nCatalog not built yet.';
  }
  try {
    skillMd = fs.readFileSync(path.join(distDir, 'SKILL.md'), 'utf8');
  } catch {
    skillMd = '';
  }
}

loadStaticArtifacts();

const RATE_LIMIT_MAX = 120;
const RATE_LIMIT_WINDOW_MS = 60_000;
// Simple in-memory per-IP sliding window rate limiter
const rateBuckets = new Map();

function checkRateLimit(req) {
  const forwarded = req.headers['x-forwarded-for'];
  const ip =
    (typeof forwarded === 'string' && forwarded.split(',')[0].trim()) ||
    req.socket.remoteAddress ||
    'unknown';
  const now = Date.now();
  let bucket = rateBuckets.get(ip);
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
    rateBuckets.set(ip, bucket);
  }
  bucket.count += 1;

  // Periodic cleanup if map grows large
  if (rateBuckets.size > 5000) {
    for (const [key, entry] of rateBuckets.entries()) {
      if (now >= entry.resetAt) rateBuckets.delete(key);
    }
  }

  const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
  return {
    allowed: bucket.count <= RATE_LIMIT_MAX,
    retryAfter,
    remaining: Math.max(0, RATE_LIMIT_MAX - bucket.count),
  };
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

function serveStatic(req, res, {reqUrl, decodedPath, isAgentSurface, prefersMarkdown, setDiscoveryLinks, setSecurityHeaders, setCorsHeaders, sendNotFoundMarkdown, sendNotFound, sendProblem, sendMarkdown}) {
  // 4. Static file serving + SPA fallback
  const safePath = path.normalize(decodedPath).replace(/^(\.\.(\/|\\|$))+/, '');
  let filePath = path.join(distDir, safePath === '/' ? 'index.html' : safePath);

  if (!filePath.startsWith(distDir)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (!err && stats.isFile()) {
      serveFile(filePath, decodedPath, res, req.method === 'HEAD', isAgentSurface, {setDiscoveryLinks,setSecurityHeaders,setCorsHeaders});
      return;
    }

    // Serve static directory index (e.g. /docs, /developers)
    if (!err && stats.isDirectory()) {
      if ((decodedPath === '/docs' || decodedPath === '/docs/' || decodedPath === '/developers' || decodedPath === '/developers/') && prefersMarkdown(req, reqUrl)) {
        sendMarkdown(res, 200, llmsTxt, req.method);
        return;
      }
      const dirIndex = path.join(filePath, 'index.html');
      fs.stat(dirIndex, (idxErr, idxStats) => {
        if (!idxErr && idxStats.isFile()) {
          serveFile(dirIndex, decodedPath, res, req.method === 'HEAD', false, {setDiscoveryLinks,setSecurityHeaders,setCorsHeaders});
          return;
        }
        sendNotFound(req, reqUrl, res, decodedPath);
      });
      return;
    }

    // Return RFC 9457 JSON 404 for missing well-known / API / static asset files with extension
    if (decodedPath.startsWith('/.well-known/') || path.extname(decodedPath)) {
      if (prefersMarkdown(req, reqUrl)) {
        sendNotFoundMarkdown(res, decodedPath, req.method);
        return;
      }
      sendProblem(res, 404, 'not_found', 'Not Found', `File '${decodedPath}' does not exist.`, `Check ${BASE_URL}/llms.txt for valid discovery paths.`);
      return;
    }

    // Return a real HTTP 404 (never soft-200 SPA shell) for unknown paths
    sendNotFound(req, reqUrl, res, decodedPath);
  });
}

function serveFile(filePath, decodedPath, res, isHead, enableCors, {setDiscoveryLinks,setSecurityHeaders,setCorsHeaders}) {
  const ext = path.extname(filePath).toLowerCase();
  let contentType = MIME_TYPES[ext] || 'application/octet-stream';
  if (decodedPath === '/.well-known/api-catalog') {
    contentType = 'application/linkset+json; charset=utf-8';
  } else if (decodedPath === '/llms.txt' || decodedPath === '/llms-full.txt') {
    contentType = 'text/markdown; charset=utf-8';
  }

  const isImmutableAsset = decodedPath.startsWith('/assets/');
  const cacheControl = isImmutableAsset
    ? 'public, max-age=31536000, immutable'
    : 'public, max-age=300';

  setSecurityHeaders(res);
  if (enableCors) setCorsHeaders(res);
  if (decodedPath === '/' || decodedPath === '/index.html') {
    setDiscoveryLinks(res);
  }

  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': decodedPath === '/' || decodedPath === '/index.html' ? 'no-cache' : cacheControl,
  });

  if (isHead) {
    res.end();
    return;
  }

  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end('Internal Server Error');
  });
  stream.pipe(res);
}

const server = http.createServer(createHandler({baseUrl:BASE_URL, catalog,llmsTxt,skillMd,checkRateLimit,readRequestBody,serveStatic}));
server.listen(port, host, () => {
  console.log(`FreewAi listening at http://localhost:${port}`);
});
