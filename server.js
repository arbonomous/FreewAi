import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.join(__dirname, 'dist');
const BASE_URL = 'https://freewai.cloud.run';
const MCP_DEFAULT_PROTOCOL = '2025-03-26';
const MAX_BODY_BYTES = 256 * 1024;
const RATE_LIMIT_MAX = 120;
const RATE_LIMIT_WINDOW_MS = 60_000;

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

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
}

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, HEAD, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version'
  );
  res.setHeader(
    'Access-Control-Expose-Headers',
    'Mcp-Session-Id, Retry-After, X-Markdown-Tokens, RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset'
  );
}

function setRateLimitHeaders(res, rl) {
  res.setHeader('RateLimit-Limit', String(RATE_LIMIT_MAX));
  res.setHeader('RateLimit-Remaining', String(rl.remaining));
  res.setHeader('RateLimit-Reset', String(rl.retryAfter));
}

function setDiscoveryLinks(res) {
  res.setHeader(
    'Link',
    [
      `<${BASE_URL}/llms.txt>; rel="describedby"; type="text/markdown"`,
      `<${BASE_URL}/openapi.json>; rel="service-desc"; type="application/openapi+json"`,
      `<${BASE_URL}/.well-known/api-catalog>; rel="api-catalog"`,
    ].join(', ')
  );
  res.setHeader('Vary', 'Accept');
}

function prefersMarkdown(req, reqUrl) {
  if (reqUrl.searchParams.get('format') === 'md') return true;
  if (reqUrl.searchParams.get('format') === 'json') return false;
  const accept = (req.headers.accept || '').toLowerCase();
  if (!accept.includes('text/markdown')) return false;
  const htmlIdx = accept.indexOf('text/html');
  const mdIdx = accept.indexOf('text/markdown');
  return htmlIdx === -1 || mdIdx < htmlIdx;
}

function estimateTokens(text) {
  return Math.ceil((text || '').length / 4);
}

function sendProblem(res, status, code, title, detail, resolution, extraHeaders = {}) {
  const payload = JSON.stringify({
    type: `https://freewai.cloud.run/errors/${code}`,
    title,
    status,
    detail,
    code,
    resolution,
  });
  setSecurityHeaders(res);
  setCorsHeaders(res);
  res.writeHead(status, {
    'Content-Type': 'application/problem+json; charset=utf-8',
    ...extraHeaders,
  });
  res.end(payload);
}

function sendJson(res, status, data, reqMethod = 'GET') {
  const body = JSON.stringify(data, null, 2);
  setSecurityHeaders(res);
  setCorsHeaders(res);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'public, max-age=60',
  });
  if (reqMethod === 'HEAD') {
    res.end();
    return;
  }
  res.end(body);
}

function sendMarkdown(res, status, text, reqMethod = 'GET') {
  setSecurityHeaders(res);
  setCorsHeaders(res);
  res.writeHead(status, {
    'Content-Type': 'text/markdown; charset=utf-8',
    Vary: 'Accept',
    'X-Markdown-Tokens': String(estimateTokens(text)),
    'Cache-Control': 'public, max-age=60',
  });
  if (reqMethod === 'HEAD') {
    res.end();
    return;
  }
  res.end(text);
}

// =========================================================================
// Domain Query Functions (shared by REST API & MCP Server)
// =========================================================================

function getToolsByIdMap() {
  return new Map((catalog?.tools || []).map((t) => [t.id, t]));
}

function queryTools({
  q = '',
  category = '',
  constraints = [],
  replaces = '',
  audience = '',
  sort = 'popular',
  limit = 54,
}) {
  if (!catalog) return { total: 0, count: 0, tools: [] };
  const qNorm = String(q || '').trim().toLowerCase();
  const catNorm = String(category || '').trim().toLowerCase();
  const repNorm = String(replaces || '').trim().toLowerCase();
  const audNorm = String(audience || '').trim().toLowerCase();
  const consList = (Array.isArray(constraints) ? constraints : [constraints])
    .flatMap((c) => String(c || '').split(','))
    .map((s) => s.trim())
    .filter(Boolean);

  const filtered = catalog.tools.filter((tool) => {
    if (catNorm && catNorm !== 'all' && tool.category.toLowerCase() !== catNorm) {
      return false;
    }
    if (audNorm && tool.audienceMode.toLowerCase() !== audNorm) {
      return false;
    }
    if (consList.length > 0) {
      const toolCons = tool.constraints.map((c) => c.toLowerCase());
      const allMatch = consList.every((reqC) =>
        toolCons.some((tc) => tc === reqC.toLowerCase() || tc.includes(reqC.toLowerCase()))
      );
      if (!allMatch) return false;
    }
    if (repNorm) {
      const repHay = [...tool.freeAlternativeTo, ...tool.tags].join(' ').toLowerCase();
      if (!repHay.includes(repNorm)) return false;
    }
    if (qNorm) {
      const hay = [
        tool.name,
        tool.tagline,
        tool.description,
        tool.category,
        tool.platform,
        tool.freeTierSpec,
        tool.catchType,
        ...tool.freeAlternativeTo,
        ...tool.tags,
        ...(tool.freeModels || []),
        ...tool.constraints,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(qNorm)) return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sort === 'verified') return b.lastVerified.localeCompare(a.lastVerified);
    if (sort === 'quota') {
      return b.quotaScore - a.quotaScore || b.popularityScore - a.popularityScore;
    }
    return b.popularityScore - a.popularityScore || b.stillFreeVotes - a.stillFreeVotes;
  });

  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 54));
  const sliced = sorted.slice(0, safeLimit);

  return {
    total: catalog.tools.length,
    count: sliced.length,
    filters: { q: q || null, category: category || null, constraints: consList, replaces: replaces || null, audience: audience || null, sort },
    tools: sliced.map((t) => ({
      id: t.id,
      name: t.name,
      category: t.category,
      audienceMode: t.audienceMode,
      platform: t.platform,
      freeTierSpec: t.freeTierSpec,
      catchType: t.catchType,
      catchDetail: t.catchDetail,
      constraints: t.constraints,
      freeAlternativeTo: t.freeAlternativeTo,
      url: t.url,
      shareUrl: t.shareUrl,
      lastVerified: t.lastVerified,
    })),
  };
}

function getToolSetup(toolId) {
  const map = getToolsByIdMap();
  const tool = map.get(String(toolId || '').trim());
  if (!tool) return null;
  return {
    ...tool,
    setup: {
      envVars: tool.envVars || [],
      apiEndpoint: tool.apiEndpoint || null,
      freeModels: tool.freeModels || [],
      quickStartLabel: tool.quickStartLabel || null,
      quickStartSnippet: tool.quickStartSnippet || null,
      exportAndRights: tool.exportAndRights || null,
    },
  };
}

function compareTools(ids) {
  const uniqueIds = Array.from(
    new Set(
      (Array.isArray(ids) ? ids : String(ids || '').split(','))
        .map((s) => String(s || '').trim())
        .filter(Boolean)
    )
  ).slice(0, 3);

  if (uniqueIds.length < 2) {
    return { error: { status: 400, code: 'invalid_compare_ids', title: 'Need 2 to 3 tool IDs', detail: 'Provide 2 or 3 distinct tool IDs to compare.', resolution: 'Pass ?ids=ideogram-free,leonardo-ai or search via /api/v1/tools first.' } };
  }

  const map = getToolsByIdMap();
  const found = [];
  const missing = [];
  for (const id of uniqueIds) {
    const t = map.get(id);
    if (t) found.push(t);
    else missing.push(id);
  }

  if (missing.length > 0) {
    return { error: { status: 404, code: 'tool_not_found', title: 'Unknown tool ID(s)', detail: `Could not find: ${missing.join(', ')}`, resolution: 'List valid IDs via GET /api/v1/tools.' } };
  }

  const matrix = {
    whatsFree: found.map((t) => ({ id: t.id, name: t.name, value: t.freeTierSpec, detail: t.freeTierDetails[0] || '' })),
    catch: found.map((t) => ({ id: t.id, name: t.name, type: t.catchType, detail: t.catchDetail })),
    watermark: found.map((t) => ({ id: t.id, name: t.name, clean: t.constraints.includes('No Watermark'), value: t.exportAndRights?.watermark || (t.constraints.includes('No Watermark') ? 'None' : 'Check free exports') })),
    commercialUse: found.map((t) => ({ id: t.id, name: t.name, allowed: t.constraints.includes('Commercial Use OK'), value: t.exportAndRights?.commercialUse || (t.constraints.includes('Commercial Use OK') ? 'Allowed' : 'Non-commercial / check terms') })),
    creditCard: found.map((t) => ({ id: t.id, name: t.name, cardRequired: t.catchType === 'Card Required' })),
    replaces: found.map((t) => ({ id: t.id, name: t.name, value: t.freeAlternativeTo })),
    tipOrQuickStart: found.map((t) => ({ id: t.id, name: t.name, value: t.exportAndRights?.bestTip || t.quickStartSnippet || null })),
    verified: found.map((t) => ({ id: t.id, name: t.name, lastVerified: t.lastVerified, stillFreeVotes: t.stillFreeVotes })),
  };

  const shareUrl = `${BASE_URL}/?compare=${uniqueIds.map(encodeURIComponent).join(',')}`;
  const markdownLines = [
    `# Side-by-Side Comparison: ${found.map((t) => t.name).join(' vs ')}`,
    '',
    `| Spec | ${found.map((t) => t.name).join(' | ')} |`,
    `| --- | ${found.map(() => '---').join(' | ')} |`,
    `| What's Free | ${found.map((t) => `\`${t.freeTierSpec}\``).join(' | ')} |`,
    `| Catch | ${found.map((t) => t.catchType).join(' | ')} |`,
    `| Watermark | ${matrix.watermark.map((x) => x.value).join(' | ')} |`,
    `| Commercial Use | ${matrix.commercialUse.map((x) => x.value).join(' | ')} |`,
    `| Card Required | ${matrix.creditCard.map((x) => (x.cardRequired ? 'Yes' : 'No')).join(' | ')} |`,
    `| Replaces | ${found.map((t) => t.freeAlternativeTo.join(', ') || '—').join(' | ')} |`,
    '',
    `Interactive link: ${shareUrl}`,
  ];

  return {
    tools: found.map((t) => ({ id: t.id, name: t.name, category: t.category, platform: t.platform, url: t.url })),
    matrix,
    shareUrl,
    markdown: markdownLines.join('\n'),
  };
}

function getToolkit(presetId) {
  if (!catalog) return null;
  const preset = catalog.toolkits.find((p) => p.id === presetId);
  if (!preset) return null;
  const map = getToolsByIdMap();
  const steps = preset.steps.map((step) => {
    const tool = map.get(step.defaultToolId);
    return {
      ...step,
      tool: tool
        ? {
            id: tool.id,
            name: tool.name,
            url: tool.url,
            category: tool.category,
            freeTierSpec: tool.freeTierSpec,
            catchType: tool.catchType,
            catchDetail: tool.catchDetail,
            constraints: tool.constraints,
            apiEndpoint: tool.apiEndpoint || null,
            quickStartSnippet: tool.quickStartSnippet || null,
          }
        : null,
    };
  });

  const resolvedTools = steps.map((s) => s.tool).filter(Boolean);
  const readiness = {
    totalSteps: resolvedTools.length,
    noCardCount: resolvedTools.filter((t) => t.catchType !== 'Card Required').length,
    noWatermarkCount: resolvedTools.filter((t) => t.constraints.includes('No Watermark')).length,
    commercialOkCount: resolvedTools.filter((t) => t.constraints.includes('Commercial Use OK')).length,
  };

  return {
    id: preset.id,
    name: preset.name,
    audienceTag: preset.audienceTag,
    summary: preset.summary,
    exportMode: preset.exportMode,
    totalMonthlyCost: 0,
    readiness,
    steps,
    shareUrl: preset.shareUrl,
    exportMarkdown: preset.exportMarkdown,
  };
}

function computeSavings({ ditch = '', bundle = '', subscriptions = null }) {
  if (!catalog) return { error: { status: 500, code: 'catalog_unavailable', title: 'Catalog unavailable', detail: 'catalog.json is missing.', resolution: 'Rebuild the app with npm run build.' } };

  const map = getToolsByIdMap();
  const subById = new Map(catalog.paidSubscriptions.map((s) => [s.id, s]));

  if (!ditch && !bundle && !subscriptions) {
    return {
      availableBundles: catalog.savingsBundles,
      availableSubscriptions: catalog.paidSubscriptions.map((s) => ({
        id: s.id,
        name: s.name,
        planLabel: s.planLabel,
        monthlyPrice: s.monthlyPrice,
        defaultFreeToolId: s.defaultFreeToolId,
        freeToolIds: s.freeToolIds,
      })),
    };
  }

  let requestedEntries = [];

  if (bundle) {
    const foundBundle = catalog.savingsBundles.find((b) => b.id === bundle);
    if (!foundBundle) {
      return { error: { status: 400, code: 'unknown_bundle', title: 'Unknown savings bundle', detail: `Bundle '${bundle}' does not exist.`, resolution: `Valid bundles: ${catalog.savingsBundles.map((b) => b.id).join(', ')}` } };
    }
    requestedEntries = foundBundle.subscriptionIds.map((id) => ({ subId: id }));
  } else if (Array.isArray(subscriptions)) {
    requestedEntries = subscriptions.map((raw) => {
      const s = String(raw || '').trim().toLowerCase();
      // Match by ID or name
      const byMatch = catalog.paidSubscriptions.find(
        (sub) => sub.id === s || sub.name.toLowerCase().includes(s)
      );
      return { subId: byMatch ? byMatch.id : s };
    });
  } else if (ditch) {
    requestedEntries = String(ditch)
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => {
        const [subId, freeToolId, rawPrice] = item.split(':');
        const customPrice =
          rawPrice !== undefined && rawPrice !== '' && Number.isFinite(Number(rawPrice))
            ? Math.max(0, Number(rawPrice))
            : undefined;
        return {
          subId: (subId || '').trim(),
          freeToolId: freeToolId ? freeToolId.trim() : undefined,
          customPrice,
        };
      });
  }

  const swaps = [];
  const unmatched = [];
  const seen = new Set();

  for (const entry of requestedEntries) {
    if (seen.has(entry.subId)) continue;
    const sub = subById.get(entry.subId);
    if (!sub) {
      unmatched.push(entry.subId);
      continue;
    }
    seen.add(sub.id);
    const tool = map.get(entry.freeToolId || sub.defaultFreeToolId) || map.get(sub.defaultFreeToolId);
    const monthlyPrice = entry.customPrice !== undefined ? entry.customPrice : sub.monthlyPrice;
    swaps.push({
      subscriptionId: sub.id,
      paidName: sub.name,
      planLabel: sub.planLabel,
      monthlyPrice,
      freeTool: tool
        ? {
            id: tool.id,
            name: tool.name,
            url: tool.url,
            freeTierSpec: tool.freeTierSpec,
            catchType: tool.catchType,
            constraints: tool.constraints,
          }
        : null,
      tradeOffNote: sub.tradeOffNote,
    });
  }

  const monthlySaved = swaps.reduce((sum, s) => sum + s.monthlyPrice, 0);
  const annualSaved = monthlySaved * 12;
  const ditchParam = swaps
    .map((s) => `${s.subscriptionId}:${s.freeTool?.id || ''}:${s.monthlyPrice}`)
    .join(',');
  const shareUrl = `${BASE_URL}/?view=savings&ditch=${encodeURIComponent(ditchParam)}`;

  const readiness = {
    totalSwaps: swaps.length,
    noCardCount: swaps.filter((s) => s.freeTool?.catchType !== 'Card Required').length,
    noWatermarkCount: swaps.filter((s) => s.freeTool?.constraints?.includes('No Watermark')).length,
    commercialOkCount: swaps.filter((s) => s.freeTool?.constraints?.includes('Commercial Use OK')).length,
  };

  return {
    monthlySaved,
    annualSaved,
    readiness,
    swaps,
    ...(unmatched.length > 0 ? { unmatched } : {}),
    shareUrl,
  };
}

// =========================================================================
// Remote Streamable HTTP MCP Server Definitions (6 read-only tools)
// =========================================================================

const MCP_TOOLS = [
  {
    name: 'search_free_tools',
    description: 'Search and filter FreewAi’s catalog of 54 verified $0/month AI tools across design, video, audio, 3D, writing, coding, and APIs.',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keyword, task, model name, or paid app name (e.g. "logo", "gemini", "postgres").' },
        category: {
          type: 'string',
          enum: [
            'Chat & Research',
            'UI & Design',
            'Image & Art',
            'Video & Motion',
            'Audio & Music',
            '3D & Assets',
            'Writing & Slides',
            'Coding & App Builders',
            'APIs & Infra',
          ],
        },
        constraints: {
          type: 'array',
          items: {
            type: 'string',
            enum: [
              'No Credit Card',
              'No Watermark',
              'Commercial Use OK',
              'Works in Browser',
              'Daily Free Credits',
              'Open Source / Local',
            ],
          },
        },
        audience: { type: 'string', enum: ['general', 'creator', 'developer'] },
        sort: { type: 'string', enum: ['popular', 'verified', 'quota'] },
        limit: { type: 'integer', minimum: 1, maximum: 54 },
      },
    },
  },
  {
    name: 'find_free_alternative',
    description: 'Find verified $0/month replacements for a paid AI app or SaaS tool (e.g. Midjourney, Photoshop, Cursor, ChatGPT Plus, Premiere Pro, Adobe CC).',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      required: ['paid_tool'],
      properties: {
        paid_tool: { type: 'string', description: 'Name of the paid tool to replace (e.g. "Midjourney", "PowerPoint", "Cursor").' },
        no_watermark_only: { type: 'boolean', description: 'Only return tools without watermarks on free exports.' },
        commercial_use_only: { type: 'boolean', description: 'Only return tools allowing commercial use on the free tier.' },
      },
    },
  },
  {
    name: 'get_tool_setup',
    description: 'Fetch complete details and plug-and-play setup metadata for a single free AI tool (limits, catch, rights/tips, env vars, API endpoint, free model IDs, and quick-start snippet).',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      required: ['tool_id'],
      properties: {
        tool_id: { type: 'string', description: 'Tool slug ID (e.g. "google-ai-studio", "recraft-free", "ollama", "davinci-resolve").' },
      },
    },
  },
  {
    name: 'compare_free_tools',
    description: 'Compare 2 to 3 free AI tools side-by-side across free limits, catches, watermark status, commercial use, credit card requirement, and replacements.',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      required: ['tool_ids'],
      properties: {
        tool_ids: {
          type: 'array',
          items: { type: 'string' },
          minItems: 2,
          maxItems: 3,
          description: 'Array of 2–3 tool IDs to compare.',
        },
      },
    },
  },
  {
    name: 'get_zero_dollar_toolkit',
    description: 'Retrieve a complete $0/month multi-step workflow toolkit preset (including .cursorrules or Markdown checklist). Omit preset_id to list all 6 presets.',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        preset_id: {
          type: 'string',
          enum: [
            'brand-landing-page',
            'video-content-creator',
            'student-research',
            'indie-game-3d',
            'fullstack-ai-webapp',
            'private-offline-local',
          ],
        },
      },
    },
  },
  {
    name: 'calculate_savings',
    description: 'Calculate monthly and annual savings ($/mo and $/yr) by ditching paid AI subscriptions in favor of verified $0 alternatives, with honest trade-offs.',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        subscriptions: {
          type: 'array',
          items: { type: 'string' },
          description: 'Subscription IDs or names (e.g. ["chatgpt-plus", "midjourney", "cursor-pro"]).',
        },
        bundle_id: {
          type: 'string',
          enum: ['creative-stack', 'solo-builder', 'content-creator', 'student-pack'],
        },
      },
    },
  },
];

const MCP_RESOURCES = [
  {
    uri: 'freewai://llms-txt',
    name: 'FreewAi LLMs Index',
    description: 'Concise Markdown overview of FreewAi, MCP tools, REST endpoints, toolkits, and categories.',
    mimeType: 'text/markdown',
  },
  {
    uri: 'freewai://catalog',
    name: 'FreewAi Full JSON Catalog',
    description: 'Structured JSON export of all 54 tools, 6 toolkits, and 16 paid-subscription mappings.',
    mimeType: 'application/json',
  },
  {
    uri: 'freewai://toolkits',
    name: 'Zero-Dollar Toolkit Presets',
    description: 'All 6 $0/month multi-step workflow presets with checklists and .cursorrules exports.',
    mimeType: 'application/json',
  },
  {
    uri: 'freewai://skill-md',
    name: 'FreewAi Agent SKILL.md',
    description: 'Drop-in Agent Skill instructions for staying strictly on $0/mo AI tools.',
    mimeType: 'text/markdown',
  },
];

const MCP_PROMPTS = [
  {
    name: 'zero_dollar_stack_audit',
    description: 'Instructs an agent to design or audit a project strictly using FreewAi’s $0/month tools and honest limit/rights caveats.',
    arguments: [
      {
        name: 'project_goal',
        description: 'What you are building or making (e.g. "YouTube channel about space" or "Next.js RAG app").',
        required: true,
      },
    ],
  },
];

function executeMcpTool(name, args = {}) {
  switch (name) {
    case 'search_free_tools': {
      const result = queryTools({
        q: args.query,
        category: args.category,
        constraints: args.constraints,
        audience: args.audience,
        sort: args.sort,
        limit: args.limit || 20,
      });
      const text =
        result.count === 0
          ? 'No free tools matched those filters. Try broadening the query or removing a constraint.'
          : [
              `Found ${result.count} of ${result.total} free AI tools:`,
              ...result.tools.map(
                (t) =>
                  `- **${t.name}** (\`${t.id}\`) [${t.category}] — \`${t.freeTierSpec}\` (${t.catchType}) | ${t.url}`
              ),
            ].join('\n');
      return { content: [{ type: 'text', text }], structuredContent: result };
    }
    case 'find_free_alternative': {
      if (!args.paid_tool) {
        return { isError: true, content: [{ type: 'text', text: 'Missing required parameter: paid_tool' }] };
      }
      const constraints = [];
      if (args.no_watermark_only) constraints.push('No Watermark');
      if (args.commercial_use_only) constraints.push('Commercial Use OK');
      const result = queryTools({ replaces: args.paid_tool, constraints, limit: 15 });
      const text =
        result.count === 0
          ? `No direct $0 swap found tagged for "${args.paid_tool}". Try search_free_tools with a task keyword.`
          : [
              `$0/mo alternatives to **${args.paid_tool}** (${result.count} found):`,
              ...result.tools.map(
                (t) =>
                  `- **${t.name}** (\`${t.id}\`) — \`${t.freeTierSpec}\` | Catch: ${t.catchType} (${t.catchDetail}) | ${t.url}`
              ),
            ].join('\n');
      return { content: [{ type: 'text', text }], structuredContent: result };
    }
    case 'get_tool_setup': {
      const tool = getToolSetup(args.tool_id);
      if (!tool) {
        return { isError: true, content: [{ type: 'text', text: `Unknown tool_id "${args.tool_id}". Use search_free_tools to find valid IDs.` }] };
      }
      return {
        content: [{ type: 'text', text: tool.markdown }],
        structuredContent: tool,
      };
    }
    case 'compare_free_tools': {
      const result = compareTools(args.tool_ids);
      if (result.error) {
        return { isError: true, content: [{ type: 'text', text: result.error.detail }] };
      }
      return { content: [{ type: 'text', text: result.markdown }], structuredContent: result };
    }
    case 'get_zero_dollar_toolkit': {
      if (!args.preset_id) {
        const list = (catalog?.toolkits || []).map((tk) => ({
          id: tk.id,
          name: tk.name,
          audienceTag: tk.audienceTag,
          stepsCount: tk.steps.length,
          summary: tk.summary,
          shareUrl: tk.shareUrl,
        }));
        const text = [
          'Available $0/mo FreewAi Toolkit Presets:',
          ...list.map((tk) => `- **${tk.name}** (\`${tk.id}\`, ${tk.audienceTag}, ${tk.stepsCount} steps): ${tk.summary}`),
        ].join('\n');
        return { content: [{ type: 'text', text }], structuredContent: { toolkits: list } };
      }
      const tk = getToolkit(args.preset_id);
      if (!tk) {
        return { isError: true, content: [{ type: 'text', text: `Unknown preset_id "${args.preset_id}".` }] };
      }
      return { content: [{ type: 'text', text: tk.exportMarkdown }], structuredContent: tk };
    }
    case 'calculate_savings': {
      const result = computeSavings({
        bundle: args.bundle_id || '',
        subscriptions: args.subscriptions || null,
      });
      if (result.error) {
        return { isError: true, content: [{ type: 'text', text: result.error.detail }] };
      }
      if (!result.swaps) {
        const text = [
          'Provide `bundle_id` or `subscriptions` to calculate savings.',
          'Available bundles: ' + result.availableBundles.map((b) => `\`${b.id}\``).join(', '),
          'Available subscriptions: ' + result.availableSubscriptions.map((s) => `\`${s.id}\` ($${s.monthlyPrice}/mo)`).join(', '),
        ].join('\n');
        return { content: [{ type: 'text', text }], structuredContent: result };
      }
      const text = [
        `Savings: **$${result.monthlySaved}/mo ($${result.annualSaved.toLocaleString('en-US')}/yr)**`,
        ...result.swaps.map(
          (s) =>
            `- **${s.paidName}** ($${s.monthlyPrice}/mo) → **${s.freeTool?.name}** ($0/mo) — \`${s.freeTool?.freeTierSpec}\` (${s.freeTool?.catchType})`
        ),
        `Interactive link: ${result.shareUrl}`,
      ].join('\n');
      return { content: [{ type: 'text', text }], structuredContent: result };
    }
    default:
      return null;
  }
}

function handleJsonRpcMessage(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') {
    return {
      jsonrpc: '2.0',
      id: msg?.id ?? null,
      error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request' },
    };
  }

  // Notifications have no id
  if (msg.id === undefined || msg.id === null) {
    return null;
  }

  const { id, method, params = {} } = msg;

  switch (method) {
    case 'initialize': {
      const clientVersion = typeof params.protocolVersion === 'string' ? params.protocolVersion : '';
      const protocolVersion = /^(2024|2025)-/.test(clientVersion)
        ? clientVersion
        : MCP_DEFAULT_PROTOCOL;
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion,
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
            prompts: { listChanged: false },
          },
          serverInfo: {
            name: 'freewai',
            version: '1.0.0',
            websiteUrl: BASE_URL,
          },
          instructions:
            'FreewAi provides verified $0/month AI tools across design, video, audio, 3D, writing, coding, and APIs. Always report the tool catch (credit cap, watermark, non-commercial, card required) alongside free limits.',
        },
      };
    }
    case 'ping':
      return { jsonrpc: '2.0', id, result: {} };
    case 'tools/list':
      return { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } };
    case 'tools/call': {
      const toolName = params.name;
      const output = executeMcpTool(toolName, params.arguments || {});
      if (!output) {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: `Unknown tool: ${toolName}` },
        };
      }
      return { jsonrpc: '2.0', id, result: output };
    }
    case 'resources/list':
      return { jsonrpc: '2.0', id, result: { resources: MCP_RESOURCES } };
    case 'resources/read': {
      const uri = params.uri;
      if (uri === 'freewai://llms-txt') {
        return {
          jsonrpc: '2.0',
          id,
          result: { contents: [{ uri, mimeType: 'text/markdown', text: llmsTxt }] },
        };
      }
      if (uri === 'freewai://skill-md') {
        return {
          jsonrpc: '2.0',
          id,
          result: { contents: [{ uri, mimeType: 'text/markdown', text: skillMd }] },
        };
      }
      if (uri === 'freewai://catalog') {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(catalog, null, 2) }],
          },
        };
      }
      if (uri === 'freewai://toolkits') {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(catalog?.toolkits || [], null, 2) }],
          },
        };
      }
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32002, message: `Resource not found: ${uri}` },
      };
    }
    case 'prompts/list':
      return { jsonrpc: '2.0', id, result: { prompts: MCP_PROMPTS } };
    case 'prompts/get': {
      if (params.name !== 'zero_dollar_stack_audit') {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: `Unknown prompt: ${params.name}` },
        };
      }
      const goal = params.arguments?.project_goal || 'a new creative or software project';
      return {
        jsonrpc: '2.0',
        id,
        result: {
          description: 'Design a strictly $0/month stack using FreewAi tools.',
          messages: [
            {
              role: 'user',
              content: {
                type: 'text',
                text: `Use FreewAi's tools (search_free_tools, get_zero_dollar_toolkit, get_tool_setup, compare_free_tools) to design a strictly $0/month stack for: "${goal}". Explicitly list each tool's free quota, catch, watermark/commercial status, and a practical fallback if rate-limited.`,
              },
            },
          ],
        },
      };
    }
    default:
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      };
  }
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

// =========================================================================
// HTTP Server
// =========================================================================

const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(reqUrl.pathname);
  } catch {
    sendProblem(res, 400, 'invalid_path', 'Bad Request', 'Malformed URL path.', 'Send a valid UTF-8 encoded URL.');
    return;
  }

  // Handle CORS preflight on API, MCP, and discovery paths
  const isAgentSurface =
    decodedPath === '/mcp' ||
    decodedPath.startsWith('/api/') ||
    decodedPath.startsWith('/.well-known/') ||
    decodedPath === '/llms.txt' ||
    decodedPath === '/llms-full.txt' ||
    decodedPath === '/SKILL.md' ||
    decodedPath === '/openapi.json';

  if (req.method === 'OPTIONS' && isAgentSurface) {
    setSecurityHeaders(res);
    setCorsHeaders(res);
    res.writeHead(204);
    res.end();
    return;
  }

  // Rate limit API & MCP surfaces
  if (decodedPath === '/mcp' || decodedPath.startsWith('/api/')) {
    const rl = checkRateLimit(req);
    setRateLimitHeaders(res, rl);
    if (!rl.allowed) {
      sendProblem(
        res,
        429,
        'rate_limit_exceeded',
        'Too Many Requests',
        `Rate limit of ${RATE_LIMIT_MAX} requests per minute exceeded.`,
        `Wait ${rl.retryAfter}s before retrying.`,
        { 'Retry-After': String(rl.retryAfter) }
      );
      return;
    }
  }

  // 1. Remote Streamable HTTP MCP endpoint (/mcp)
  if (decodedPath === '/mcp') {
    if (req.method === 'GET' || req.method === 'HEAD') {
      sendProblem(
        res,
        405,
        'method_not_allowed',
        'Method Not Allowed',
        'POST /mcp is a stateless Streamable HTTP JSON-RPC 2.0 MCP endpoint.',
        `Send HTTP POST with JSON-RPC 2.0 body (e.g. initialize or tools/list) to ${BASE_URL}/mcp.`,
        { Allow: 'POST, OPTIONS' }
      );
      return;
    }
    if (req.method !== 'POST') {
      sendProblem(res, 405, 'method_not_allowed', 'Method Not Allowed', 'Only POST and OPTIONS are supported on /mcp.', 'Use POST /mcp.', { Allow: 'POST, OPTIONS' });
      return;
    }

    let rawBody;
    try {
      rawBody = await readRequestBody(req);
    } catch (err) {
      if (err?.message === 'PAYLOAD_TOO_LARGE') {
        sendProblem(res, 413, 'payload_too_large', 'Payload Too Large', 'Request body exceeds 256 KB.', 'Send a smaller JSON-RPC payload.');
        return;
      }
      sendProblem(res, 400, 'read_error', 'Bad Request', 'Could not read request body.', 'Retry with valid UTF-8 JSON.');
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      setSecurityHeaders(res);
      setCorsHeaders(res);
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: 'Parse error: invalid JSON' },
        })
      );
      return;
    }

    setSecurityHeaders(res);
    setCorsHeaders(res);

    if (Array.isArray(parsed)) {
      const responses = parsed.map(handleJsonRpcMessage).filter(Boolean);
      if (responses.length === 0) {
        res.writeHead(202);
        res.end();
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(responses));
      return;
    }

    const response = handleJsonRpcMessage(parsed);
    if (!response) {
      res.writeHead(202);
      res.end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(response));
    return;
  }

  // 2. Public Read-Only REST API (/api/v1/*)
  if (decodedPath.startsWith('/api/v1')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendProblem(res, 405, 'method_not_allowed', 'Method Not Allowed', 'FreewAi API is read-only.', 'Use GET requests.', { Allow: 'GET, HEAD, OPTIONS' });
      return;
    }
    if (!catalog) {
      sendProblem(res, 503, 'catalog_unavailable', 'Service Unavailable', 'Catalog data is not built.', 'Run npm run build and restart the server.');
      return;
    }

    if (decodedPath === '/api/v1/health') {
      sendJson(res, 200, {
        status: 'ok',
        name: 'freewai',
        version: '1.0.0',
        generatedAt: catalog.generatedAt,
        counts: catalog.counts,
        endpoints: {
          mcp: `${BASE_URL}/mcp`,
          llmsTxt: `${BASE_URL}/llms.txt`,
          llmsFullTxt: `${BASE_URL}/llms-full.txt`,
          skillMd: `${BASE_URL}/SKILL.md`,
          openapi: `${BASE_URL}/openapi.json`,
        },
      }, req.method);
      return;
    }

    if (decodedPath === '/api/v1/tools') {
      const result = queryTools({
        q: reqUrl.searchParams.get('q') || '',
        category: reqUrl.searchParams.get('category') || '',
        constraints: reqUrl.searchParams.getAll('constraint'),
        replaces: reqUrl.searchParams.get('replaces') || '',
        audience: reqUrl.searchParams.get('audience') || '',
        sort: reqUrl.searchParams.get('sort') || 'popular',
        limit: reqUrl.searchParams.get('limit') || 54,
      });
      sendJson(res, 200, result, req.method);
      return;
    }

    if (decodedPath.startsWith('/api/v1/tools/')) {
      const id = decodedPath.slice('/api/v1/tools/'.length).replace(/\/+$/, '');
      const tool = getToolSetup(id);
      if (!tool) {
        sendProblem(res, 404, 'tool_not_found', 'Not Found', `No tool found with ID '${id}'.`, 'Search valid IDs via GET /api/v1/tools.');
        return;
      }
      if (prefersMarkdown(req, reqUrl)) {
        sendMarkdown(res, 200, tool.markdown, req.method);
        return;
      }
      sendJson(res, 200, tool, req.method);
      return;
    }

    if (decodedPath === '/api/v1/compare') {
      const idsParam = reqUrl.searchParams.get('ids') || '';
      const result = compareTools(idsParam);
      if (result.error) {
        sendProblem(res, result.error.status, result.error.code, result.error.title, result.error.detail, result.error.resolution);
        return;
      }
      if (prefersMarkdown(req, reqUrl)) {
        sendMarkdown(res, 200, result.markdown, req.method);
        return;
      }
      sendJson(res, 200, result, req.method);
      return;
    }

    if (decodedPath === '/api/v1/toolkits') {
      sendJson(res, 200, {
        count: catalog.toolkits.length,
        toolkits: catalog.toolkits.map((tk) => ({
          id: tk.id,
          name: tk.name,
          audienceTag: tk.audienceTag,
          summary: tk.summary,
          exportMode: tk.exportMode,
          stepsCount: tk.steps.length,
          shareUrl: tk.shareUrl,
        })),
      }, req.method);
      return;
    }

    if (decodedPath.startsWith('/api/v1/toolkits/')) {
      const id = decodedPath.slice('/api/v1/toolkits/'.length).replace(/\/+$/, '');
      const tk = getToolkit(id);
      if (!tk) {
        sendProblem(res, 404, 'toolkit_not_found', 'Not Found', `No toolkit preset found with ID '${id}'.`, 'List valid presets via GET /api/v1/toolkits.');
        return;
      }
      if (prefersMarkdown(req, reqUrl)) {
        sendMarkdown(res, 200, tk.exportMarkdown, req.method);
        return;
      }
      sendJson(res, 200, tk, req.method);
      return;
    }

    if (decodedPath === '/api/v1/savings') {
      const result = computeSavings({
        ditch: reqUrl.searchParams.get('ditch') || '',
        bundle: reqUrl.searchParams.get('bundle') || '',
      });
      if (result.error) {
        sendProblem(res, result.error.status, result.error.code, result.error.title, result.error.detail, result.error.resolution);
        return;
      }
      sendJson(res, 200, result, req.method);
      return;
    }

    sendProblem(res, 404, 'endpoint_not_found', 'Not Found', `Unknown API route '${decodedPath}'.`, `Inspect ${BASE_URL}/openapi.json for available endpoints.`);
    return;
  }

  // Only allow GET/HEAD for static assets & SPA routes
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  // 3. Markdown content negotiation on root (/)
  if ((decodedPath === '/' || decodedPath === '/index.html') && prefersMarkdown(req, reqUrl)) {
    setDiscoveryLinks(res);
    sendMarkdown(res, 200, llmsTxt, req.method);
    return;
  }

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
      serveFile(filePath, decodedPath, res, req.method === 'HEAD', isAgentSurface);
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
          serveFile(dirIndex, decodedPath, res, req.method === 'HEAD', false);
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
});

function sendNotFoundMarkdown(res, decodedPath, method = 'GET') {
  const md = [
    '# 404 — Page Not Found',
    '',
    `The path \`${decodedPath}\` does not exist on FreewAi (${BASE_URL}).`,
    '',
    '## Valid Destinations & Agent Discovery',
    `- Directory (all free tools): ${BASE_URL}/`,
    `- Developer Docs: ${BASE_URL}/docs`,
    `- LLMs Index: ${BASE_URL}/llms.txt`,
    `- Full Catalog Markdown: ${BASE_URL}/llms-full.txt`,
    `- Agent Skill: ${BASE_URL}/SKILL.md`,
    `- OpenAPI 3.1 Spec: ${BASE_URL}/openapi.json`,
    `- Remote MCP Server (POST): ${BASE_URL}/mcp`,
    `- Sitemap: ${BASE_URL}/sitemap.xml`,
    '',
  ].join('\n');
  setDiscoveryLinks(res);
  sendMarkdown(res, 404, md, method);
}

function sendNotFound(req, reqUrl, res, decodedPath) {
  if (prefersMarkdown(req, reqUrl)) {
    sendNotFoundMarkdown(res, decodedPath, req.method);
    return;
  }
  const safePath = decodedPath.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const html = `<!doctype html>
<html lang="en" class="dark bg-[#0A0A0B] text-[#F4F4F5]">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>404 Not Found — FreewAi</title>
    <style>body{margin:0;background:#0A0A0B;color:#F4F4F5;font-family:Inter,system-ui,sans-serif;padding:48px 20px}main{max-width:640px;margin:0 auto;background:#111113;border:1px solid #1F1F23;border-radius:14px;padding:32px}h1{margin:0 0 8px;font-size:1.5rem}p,li{color:#A1A1AA}a{color:#34D399}code{font-family:ui-monospace,monospace;color:#FBBF24}</style>
  </head>
  <body>
    <main>
      <h1>404 — Page Not Found</h1>
      <p>The path <code>${safePath}</code> does not exist on FreewAi.</p>
      <ul>
        <li><a href="/">Home Directory</a></li>
        <li><a href="/docs">API &amp; MCP Docs</a></li>
        <li><a href="/llms.txt">LLMs Index (Markdown)</a></li>
        <li><a href="/sitemap.xml">Sitemap</a></li>
      </ul>
    </main>
  </body>
</html>`;
  setSecurityHeaders(res);
  setDiscoveryLinks(res);
  res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', Vary: 'Accept' });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  res.end(html);
}

function serveFile(filePath, decodedPath, res, isHead, enableCors) {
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

server.listen(port, host, () => {
  console.log(`FreewAi listening at http://localhost:${port}`);
});
