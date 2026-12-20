import artifacts from '../.freewai-generated/artifacts.mjs';
import { createHandler } from './server-core.mjs';

const MAX_BODY_BYTES = 256 * 1024;
const NO_BODY = new Set([204, 205, 304]);

function responseWriter(method) {
  const headers = new Headers();
  let status = 200;
  let response;
  return {
    setHeader(name, value) { headers.set(name, value); },
    writeHead(code, values = {}) {
      status = code;
      for (const [name, value] of Object.entries(values)) headers.set(name, value);
    },
    end(body) {
      response = new Response(method === 'HEAD' || NO_BODY.has(status) ? null : body ?? null, { status, headers });
    },
    getResponse() { return response; },
  };
}

async function checkRateLimit(req) {
  // Only Cloudflare's edge-provided visitor IP is consulted, never the client's X-Forwarded-For.
  const key = req.headers['cf-connecting-ip'] || 'unknown';
  const { success } = await req.env.PUBLIC_API_LIMIT.limit({ key });
  // The binding exposes pass/fail, not an exact remaining counter.
  return { allowed: success, remaining: null, retryAfter: 60 };
}

async function readRequestBody({request}) {
  const length = Number(request.headers.get('content-length'));
  if (length > MAX_BODY_BYTES) throw new Error('PAYLOAD_TOO_LARGE');
  const reader = request.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let size = 0, content = '';
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) return content + decoder.decode();
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => {});
        throw new Error('PAYLOAD_TOO_LARGE');
      }
      content += decoder.decode(value, {stream:true});
    }
  } finally {
    reader.releaseLock();
  }
}

async function serveStatic(req, res, tools) {
  const {reqUrl, decodedPath, isAgentSurface, prefersMarkdown, setDiscoveryLinks, setSecurityHeaders, setCorsHeaders, sendNotFoundMarkdown, sendNotFound, sendProblem, sendMarkdown} = tools;
  if (['/docs','/docs/','/developers','/developers/'].includes(decodedPath) && prefersMarkdown(req,reqUrl)) {
    sendMarkdown(res, 200, artifacts.llmsTxt, req.method);
    return;
  }
  const aliases = {'/':'/index.html','/docs':'/docs/index.html','/docs/':'/docs/index.html','/developers':'/developers/index.html','/developers/':'/developers/index.html'};
  const url = new URL(req.request.url);
  if (Object.hasOwn(aliases,decodedPath)) url.pathname = aliases[decodedPath];
  const asset = await req.env.ASSETS.fetch(new Request(url,req.request));
  if (asset.status >= 300 && asset.status < 400) return asset;
  if (asset.status !== 404 && !asset.ok) return asset;
  if (asset.status === 404) {
    if (decodedPath.startsWith('/.well-known/') || /\.[^/]+$/.test(decodedPath)) {
      if (prefersMarkdown(req,reqUrl)) sendNotFoundMarkdown(res,decodedPath,req.method);
      else sendProblem(res,404,'not_found','Not Found',`File '${decodedPath}' does not exist.`,`Check ${artifacts.baseUrl}/llms.txt for valid discovery paths.`);
    } else sendNotFound(req,reqUrl,res,decodedPath);
    return;
  }
  setSecurityHeaders(res);
  if (isAgentSurface) setCorsHeaders(res);
  const isRoot = decodedPath === '/' || decodedPath === '/index.html';
  if (isRoot) setDiscoveryLinks(res);
  const types = {'/.well-known/api-catalog':'application/linkset+json; charset=utf-8','/llms.txt':'text/markdown; charset=utf-8','/llms-full.txt':'text/markdown; charset=utf-8','/SKILL.md':'text/markdown; charset=utf-8'};
  res.writeHead(asset.status, {
    ...Object.fromEntries(asset.headers),
    ...(types[decodedPath] ? {'Content-Type':types[decodedPath]} : {}),
    'Cache-Control': isRoot ? 'no-cache' : decodedPath.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
  });
  res.end(asset.body);
}

const handle = createHandler({...artifacts,checkRateLimit,readRequestBody,serveStatic});

export default {
  async fetch(request, env) {
    const req = {url:request.url, method:request.method, headers:Object.fromEntries(request.headers), request, env};
    const writer = responseWriter(request.method);
    try {
      const direct = await handle(req, writer);
      return direct instanceof Response ? direct : writer.getResponse() ?? new Response('Internal Server Error',{status:500});
    } catch {
      return Response.json({type:'about:blank',title:'Internal Server Error',status:500}, {status:500,headers:{'Content-Type':'application/problem+json; charset=utf-8','Cache-Control':'no-store'}});
    }
  },
};
