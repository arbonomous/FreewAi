import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALL_CATEGORIES,
  ALL_CONSTRAINTS,
  formatToolForAgent,
  formatToolkitExport,
  formatToolSummary,
  SEED_TOOLS,
  TOOLKIT_PRESETS,
  type FreeTool,
} from '../src/data/tools';
import {
  PAID_SUBSCRIPTIONS,
  SAVINGS_BUNDLES,
} from '../src/data/paidSubscriptions';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.join(__dirname, '..', 'dist');
const BASE_URL = new URL(process.env.FREEWAI_PUBLIC_ORIGIN || 'https://freewai.cloud.run').origin;

function ensureDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeFile(relPath: string, content: string) {
  const fullPath = path.join(distDir, relPath);
  ensureDir(path.dirname(fullPath));
  fs.writeFileSync(fullPath, content, 'utf8');
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inferEnvVars(tool: FreeTool): string[] {
  const text = `${tool.quickStartSnippet || ''} ${tool.apiEndpoint || ''}`;
  const matches = text.match(/\$([A-Z][A-Z0-9_]{2,})/g) || [];
  const unique = new Set(matches.map((m) => m.slice(1)));

  if (unique.size === 0) {
    if (tool.id === 'supabase') {
      unique.add('SUPABASE_URL');
      unique.add('SUPABASE_ANON_KEY');
    } else if (tool.id === 'langfuse') {
      unique.add('LANGFUSE_PUBLIC_KEY');
      unique.add('LANGFUSE_SECRET_KEY');
    } else if (tool.id === 'firebase-spark') {
      unique.add('VITE_FIREBASE_API_KEY');
      unique.add('VITE_FIREBASE_PROJECT_ID');
    }
  }
  return Array.from(unique);
}

const generatedAt = new Date().toISOString().slice(0, 10);

const enrichedTools = SEED_TOOLS.map((tool) => {
  const envVars = inferEnvVars(tool);
  const shareUrl = `${BASE_URL}/?tool=${encodeURIComponent(tool.id)}`;
  const isDev = tool.audienceMode === 'developer';
  const markdown = isDev ? formatToolForAgent(tool) : formatToolSummary(tool);
  return {
    ...tool,
    envVars,
    shareUrl,
    markdown,
  };
});

const toolsById = new Map(enrichedTools.map((t) => [t.id, t]));

const enrichedToolkits = TOOLKIT_PRESETS.map((preset) => {
  const selection: Record<string, FreeTool> = {};
  for (const step of preset.steps) {
    const picked = toolsById.get(step.defaultToolId) || enrichedTools[0];
    selection[step.id] = picked;
  }
  return {
    ...preset,
    shareUrl: `${BASE_URL}/?view=toolkit&preset=${encodeURIComponent(preset.id)}`,
    exportMarkdown: formatToolkitExport(preset, selection),
  };
});

const catalog = {
  name: 'FreewAi',
  version: '1.0.0',
  generatedAt,
  baseUrl: BASE_URL,
  counts: {
    tools: enrichedTools.length,
    categories: ALL_CATEGORIES.length,
    toolkits: enrichedToolkits.length,
    paidSubscriptions: PAID_SUBSCRIPTIONS.length,
    savingsBundles: SAVINGS_BUNDLES.length,
  },
  categories: ALL_CATEGORIES,
  constraints: ALL_CONSTRAINTS,
  tools: enrichedTools,
  toolkits: enrichedToolkits,
  paidSubscriptions: PAID_SUBSCRIPTIONS,
  savingsBundles: SAVINGS_BUNDLES,
};

// 1. dist/catalog.json
writeFile('catalog.json', JSON.stringify(catalog, null, 2));

// 2. dist/llms.txt (llmstxt.org compliant)
const categoryLines = ALL_CATEGORIES.map((cat) => {
  const count = enrichedTools.filter((t) => t.category === cat).length;
  const slug = `${BASE_URL}/?cat=${encodeURIComponent(cat)}`;
  const sample = enrichedTools
    .filter((t) => t.category === cat)
    .slice(0, 3)
    .map((t) => t.name)
    .join(', ');
  return `- [${cat} (${count})](${slug}): ${sample}`;
});

const toolkitLines = enrichedToolkits.map(
  (tk) =>
    `- [${tk.name}](${tk.shareUrl}) (${tk.audienceTag}, ${tk.steps.length} steps, $0/mo): ${tk.summary}`
);

const llmsTxt = `# FreewAi

> Universal $0/mo directory of ${enrichedTools.length} verified free AI tools across design, video, audio, 3D, writing, slides, coding, and developer infrastructure — complete with honest limits, watermark & commercial-use flags, side-by-side comparisons, zero-dollar toolkits, and a paid-subscription savings calculator. Zero-auth, read-only agent access via MCP and REST API.

## When to Use FreewAi

Use FreewAi whenever a user asks for:
- Free or $0/month AI tools across chat, UI design, image art, video, audio, 3D, writing, slides, coding, or APIs.
- A free alternative to a paid app (e.g., Midjourney, Photoshop, Premiere Pro, PowerPoint, Cursor, ChatGPT Plus, Adobe CC).
- Exact free-tier limits, catches, watermark rules, or commercial-use permissions before recommending software.
- Ready-to-use setup metadata (\`envVars\`, API endpoints, free model IDs, quick-start commands) for free developer APIs.
- A complete $0/mo workflow toolkit or an estimate of how much money can be saved by ditching paid AI subscriptions.

Call \`POST ${BASE_URL}/mcp\` (recommended) or \`GET ${BASE_URL}/api/v1/*\` directly with zero authentication. API v1 follows semantic versioning with \`RateLimit-*\` headers and at least 90 days notice via \`Deprecation\` / \`Sunset\` headers before removing any endpoint.

## Connect an AI Agent (Plug & Play)

- [Remote MCP Server](${BASE_URL}/mcp): Stateless Streamable HTTP JSON-RPC 2.0 endpoint. No API key required. Exposes 6 read-only tools: \`search_free_tools\`, \`find_free_alternative\`, \`get_tool_setup\`, \`compare_free_tools\`, \`get_zero_dollar_toolkit\`, \`calculate_savings\`.
- [MCP Discovery Card](${BASE_URL}/.well-known/mcp.json): Machine-readable MCP server card and tool capabilities.
- [Agent Skill (SKILL.md)](${BASE_URL}/SKILL.md): Drop-in instruction file teaching coding agents when and how to query FreewAi to stay at $0/mo.
- [OpenAPI 3.1 Spec](${BASE_URL}/openapi.json): Full REST API schema covering \`/api/v1/health\`, \`/api/v1/tools\`, \`/api/v1/tools/{id}\`, \`/api/v1/compare\`, \`/api/v1/toolkits\`, and \`/api/v1/savings\`.
- [API Catalog (RFC 9727)](${BASE_URL}/.well-known/api-catalog): Linkset catalog pointing to API, docs, and MCP discovery endpoints.
- [Full Catalog Markdown](${BASE_URL}/llms-full.txt): Complete 1-shot Markdown dump of all ${enrichedTools.length} tools, 6 toolkits, and 16 paid-subscription swaps.

## REST API Quick Endpoints

- \`GET ${BASE_URL}/api/v1/health\`: Service status and catalog counts.
- \`GET ${BASE_URL}/api/v1/tools?q=&category=&constraint=&replaces=&audience=&sort=&limit=\`: Search and filter all free tools.
- \`GET ${BASE_URL}/api/v1/tools/{id}\`: Full tool details, setup snippets, env vars, and rights (supports \`Accept: text/markdown\`).
- \`GET ${BASE_URL}/api/v1/compare?ids=id1,id2,id3\`: Side-by-side spec comparison matrix (2–3 tools).
- \`GET ${BASE_URL}/api/v1/toolkits/{id}\`: Resolved $0/mo workflow steps plus \`.cursorrules\` or Markdown checklist.
- \`GET ${BASE_URL}/api/v1/savings?bundle=content-creator\`: Compute monthly/annual savings from ditching paid AI subscriptions.

## Zero-Dollar Toolkits ($0/mo)

${toolkitLines.join('\n')}

## Categories (${enrichedTools.length} Tools)

${categoryLines.join('\n')}

## Key App Views

- [Directory](${BASE_URL}/): Search and filter all ${enrichedTools.length} free tools.
- [Build a $0 Toolkit](${BASE_URL}/?view=toolkit): Customize goal-based $0/mo stacks and export checklists or \`.cursorrules\`.
- [Ditch Paid AI](${BASE_URL}/?view=savings): Calculate $/mo and $/yr saved by replacing paid AI subscriptions.
`;
writeFile('llms.txt', llmsTxt);

// 3. dist/llms-full.txt
const fullSections: string[] = [
  '# FreewAi — Complete $0/mo AI Tools Catalog',
  '',
  `> Generated: ${generatedAt} | Total tools: ${enrichedTools.length} | Base URL: ${BASE_URL}`,
  `> Remote MCP: ${BASE_URL}/mcp | OpenAPI: ${BASE_URL}/openapi.json | Skill: ${BASE_URL}/SKILL.md`,
  '',
  '---',
  '',
];

for (const cat of ALL_CATEGORIES) {
  const catTools = enrichedTools.filter((t) => t.category === cat);
  fullSections.push(`## Category: ${cat} (${catTools.length})`, '');
  for (const t of catTools) {
    fullSections.push(t.markdown, '');
    if (t.freeAlternativeTo.length > 0 && t.audienceMode === 'developer') {
      fullSections.push(`- **Replaces:** ${t.freeAlternativeTo.join(', ')}`, '');
    }
    fullSections.push(`- **Direct link:** ${t.shareUrl}`, '', '---', '');
  }
}

fullSections.push('## Zero-Dollar Toolkits', '');
for (const tk of enrichedToolkits) {
  fullSections.push(tk.exportMarkdown, '', `Direct link: ${tk.shareUrl}`, '', '---', '');
}

fullSections.push('## Paid Subscriptions Replacement Map', '');
for (const sub of PAID_SUBSCRIPTIONS) {
  fullSections.push(
    `- **${sub.name}** ($${sub.monthlyPrice}/mo, ${sub.planLabel}) → default free swap: \`${sub.defaultFreeToolId}\` (options: ${sub.freeToolIds.map((id) => `\`${id}\``).join(', ')}) — ${sub.tradeOffNote}`
  );
}
fullSections.push('');
writeFile('llms-full.txt', fullSections.join('\n'));

// 4. dist/SKILL.md
const skillMd = `---
name: freewai
description: Look up verified $0/month free AI tools, inference APIs, creative tools, paid-subscription alternatives, side-by-side comparisons, and complete $0/mo toolkit blueprints using FreewAi's zero-auth MCP server or REST API. Use whenever recommending free AI software, finding a free alternative to a paid tool (Midjourney, Cursor, ChatGPT Plus, Adobe CC, etc.), keeping an app strictly $0/mo, or checking free-tier limits, watermarks, and commercial-use rules.
---

# FreewAi — $0/mo AI Tools & Infrastructure

FreewAi (${BASE_URL}) is a public, zero-auth, read-only directory of ${enrichedTools.length} verified $0/month AI tools across 9 categories (${ALL_CATEGORIES.join(', ')}).

## Option 1: Remote MCP Server (Recommended)

- **Endpoint:** \`${BASE_URL}/mcp\` (Streamable HTTP JSON-RPC 2.0, stateless, no API key)
- **Available read-only tools:**
  1. \`search_free_tools\` — filter by \`query\`, \`category\`, \`constraints\`, \`audience\`, \`sort\`, \`limit\`.
  2. \`find_free_alternative\` — find $0 swaps for a paid tool (e.g. \`paid_tool: "Midjourney"\`), with optional \`no_watermark_only\` and \`commercial_use_only\`.
  3. \`get_tool_setup\` — get exact free limits, catch, env vars, API endpoint, free model IDs, and quick-start snippet for any tool ID.
  4. \`compare_free_tools\` — compare 2–3 tools side-by-side across limits, watermarks, commercial rights, and catches.
  5. \`get_zero_dollar_toolkit\` — return a complete $0/mo workflow blueprint (\`brand-landing-page\`, \`video-content-creator\`, \`student-research\`, \`indie-game-3d\`, \`fullstack-ai-webapp\`, \`private-offline-local\`).
  6. \`calculate_savings\` — compute monthly/annual savings and honest trade-offs when replacing paid AI subscriptions.

## Option 2: Public REST API (No Key Needed)

\`\`\`sh
# Search tools or free swaps for paid software
curl "${BASE_URL}/api/v1/tools?replaces=Midjourney"

# Get ready-to-use setup metadata (supports Accept: text/markdown)
curl "${BASE_URL}/api/v1/tools/google-ai-studio" -H "Accept: text/markdown"

# Compare 2-3 tools side-by-side
curl "${BASE_URL}/api/v1/compare?ids=ideogram-free,leonardo-ai,recraft-free"

# Fetch a $0/mo stack / toolkit checklist
curl "${BASE_URL}/api/v1/toolkits/fullstack-ai-webapp"

# Calculate annual savings from a preset bundle
curl "${BASE_URL}/api/v1/savings?bundle=content-creator"
\`\`\`

OpenAPI 3.1 spec: \`${BASE_URL}/openapi.json\`

## Option 3: Static Context Files

- Concise index: \`${BASE_URL}/llms.txt\`
- Full catalog Markdown: \`${BASE_URL}/llms-full.txt\`
- Note: Sending \`Accept: text/markdown\` to \`${BASE_URL}/\` returns compact Markdown directly.

## Guardrails

- Always report the tool's **catch** (credit caps, watermarks, non-commercial terms, card required) alongside the free limit.
- Prefer tools matching \`No Credit Card\`, \`No Watermark\`, and \`Commercial Use OK\` when the user is shipping client or public work.
`;
writeFile('SKILL.md', skillMd);

// 5. dist/openapi.json (OpenAPI 3.1.0)
const openApi = {
  openapi: '3.1.0',
  info: {
    title: 'FreewAi Public API',
    version: '1.0.0',
    description:
      'Zero-auth, read-only REST API for querying FreewAi’s catalog of $0/month free AI tools, paid-app alternatives, side-by-side comparisons, $0/mo toolkits, and savings calculations.',
    contact: {
      name: 'FreewAi',
      url: BASE_URL,
    },
  },
  servers: [{ url: BASE_URL, description: 'Production' }],
  paths: {
    '/api/v1/health': {
      get: {
        operationId: 'getHealth',
        summary: 'Service health and catalog counts',
        responses: {
          '200': {
            description: 'Healthy service metadata',
            content: {
              'application/json': {
                schema: { type: 'object' },
              },
            },
          },
        },
      },
    },
    '/api/v1/tools': {
      get: {
        operationId: 'listTools',
        summary: 'Search and filter free AI tools',
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Search query across names, tags, models, and replaced paid apps' },
          { name: 'category', in: 'query', schema: { type: 'string', enum: ALL_CATEGORIES } },
          { name: 'constraint', in: 'query', schema: { type: 'string' }, description: 'Comma-separated constraint badges' },
          { name: 'replaces', in: 'query', schema: { type: 'string' }, description: 'Paid tool name to find free swaps for (e.g. Midjourney)' },
          { name: 'audience', in: 'query', schema: { type: 'string', enum: ['general', 'creator', 'developer'] } },
          { name: 'sort', in: 'query', description: 'The legacy popular value sorts by name (A–Z); no popularity data is collected.', schema: { type: 'string', enum: ['popular', 'verified', 'quota'], default: 'popular' } },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 54 } },
        ],
        responses: {
          '200': {
            description: 'Filtered list of free tools',
            content: { 'application/json': { schema: { type: 'object' } } },
          },
          '429': { $ref: '#/components/responses/RateLimited' },
        },
      },
    },
    '/api/v1/tools/{id}': {
      get: {
        operationId: 'getToolById',
        summary: 'Get full tool record and setup instructions',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'md'] } },
        ],
        responses: {
          '200': {
            description: 'Tool details and ready-to-use setup metadata',
            content: {
              'application/json': { schema: { type: 'object' } },
              'text/markdown': { schema: { type: 'string' } },
            },
          },
          '404': { $ref: '#/components/responses/NotFound' },
        },
      },
    },
    '/api/v1/compare': {
      get: {
        operationId: 'compareTools',
        summary: 'Compare 2 to 3 free AI tools side-by-side',
        parameters: [
          { name: 'ids', in: 'query', required: true, schema: { type: 'string' }, description: 'Comma-separated list of 2–3 tool IDs' },
        ],
        responses: {
          '200': {
            description: 'Structured comparison matrix',
            content: { 'application/json': { schema: { type: 'object' } } },
          },
          '400': { $ref: '#/components/responses/BadRequest' },
          '404': { $ref: '#/components/responses/NotFound' },
        },
      },
    },
    '/api/v1/toolkits': {
      get: {
        operationId: 'listToolkits',
        summary: 'List all 6 zero-dollar toolkit presets',
        responses: {
          '200': {
            description: 'Toolkit preset metadata list',
            content: { 'application/json': { schema: { type: 'object' } } },
          },
        },
      },
    },
    '/api/v1/toolkits/{id}': {
      get: {
        operationId: 'getToolkitById',
        summary: 'Resolve a $0/mo toolkit preset with tools and exported checklist',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', enum: TOOLKIT_PRESETS.map((p) => p.id) } },
          { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'md'] } },
        ],
        responses: {
          '200': {
            description: 'Resolved toolkit steps, readiness checks, and Markdown/.cursorrules export',
            content: {
              'application/json': { schema: { type: 'object' } },
              'text/markdown': { schema: { type: 'string' } },
            },
          },
          '404': { $ref: '#/components/responses/NotFound' },
        },
      },
    },
    '/api/v1/savings': {
      get: {
        operationId: 'calculateSavings',
        summary: 'Calculate monthly/annual savings by replacing paid AI subscriptions',
        parameters: [
          { name: 'ditch', in: 'query', schema: { type: 'string' }, description: 'Comma-separated subId or subId:freeToolId[:price]' },
          { name: 'bundle', in: 'query', schema: { type: 'string', enum: SAVINGS_BUNDLES.map((b) => b.id) } },
        ],
        responses: {
          '200': {
            description: 'Savings calculation, swaps, readiness counts, and share URL',
            content: { 'application/json': { schema: { type: 'object' } } },
          },
          '400': { $ref: '#/components/responses/BadRequest' },
        },
      },
    },
  },
  components: {
    schemas: {
      ProblemDetails: {
        type: 'object',
        properties: {
          type: { type: 'string' },
          title: { type: 'string' },
          status: { type: 'integer' },
          detail: { type: 'string' },
          code: { type: 'string' },
          resolution: { type: 'string' },
        },
      },
    },
    responses: {
      BadRequest: {
        description: 'Invalid request parameters',
        content: {
          'application/problem+json': {
            schema: { $ref: '#/components/schemas/ProblemDetails' },
          },
        },
      },
      NotFound: {
        description: 'Requested resource not found',
        content: {
          'application/problem+json': {
            schema: { $ref: '#/components/schemas/ProblemDetails' },
          },
        },
      },
      RateLimited: {
        description: 'Too many requests',
        content: {
          'application/problem+json': {
            schema: { $ref: '#/components/schemas/ProblemDetails' },
          },
        },
      },
    },
  },
};
writeFile('openapi.json', JSON.stringify(openApi, null, 2));

// 6. dist/.well-known/mcp.json & dist/.well-known/mcp/server-card.json
const mcpCard = {
  mcpVersion: '2025-03-26',
  name: 'freewai',
  displayName: 'FreewAi — $0/mo AI Tools Directory',
  version: '1.0.0',
  description:
    'Zero-auth, read-only MCP server exposing 54 verified $0/month AI tools, paid-app alternatives, side-by-side comparisons, $0 toolkits, and savings calculations.',
  url: `${BASE_URL}/mcp`,
  transport: {
    type: 'streamable-http',
    url: `${BASE_URL}/mcp`,
  },
  authentication: {
    type: 'none',
    required: false,
  },
  documentation: `${BASE_URL}/llms.txt`,
  skill: `${BASE_URL}/SKILL.md`,
  openapi: `${BASE_URL}/openapi.json`,
  tools: [
    'search_free_tools',
    'find_free_alternative',
    'get_tool_setup',
    'compare_free_tools',
    'get_zero_dollar_toolkit',
    'calculate_savings',
  ],
  resources: [
    'freewai://llms-txt',
    'freewai://catalog',
    'freewai://toolkits',
    'freewai://skill-md',
  ],
  prompts: ['zero_dollar_stack_audit'],
};
writeFile('.well-known/mcp.json', JSON.stringify(mcpCard, null, 2));
writeFile('.well-known/mcp/server-card.json', JSON.stringify(mcpCard, null, 2));

// 7. dist/.well-known/api-catalog (RFC 9727 linkset+json)
const apiCatalog = {
  linkset: [
    {
      anchor: `${BASE_URL}/api/v1`,
      'service-desc': [
        {
          href: `${BASE_URL}/openapi.json`,
          type: 'application/openapi+json',
        },
      ],
      'service-doc': [
        {
          href: `${BASE_URL}/llms.txt`,
          type: 'text/markdown',
        },
      ],
      describedby: [
        {
          href: `${BASE_URL}/SKILL.md`,
          type: 'text/markdown',
        },
      ],
      status: [
        {
          href: `${BASE_URL}/api/v1/health`,
          type: 'application/json',
        },
      ],
    },
    {
      anchor: `${BASE_URL}/mcp`,
      describedby: [
        {
          href: `${BASE_URL}/.well-known/mcp.json`,
          type: 'application/json',
        },
      ],
    },
  ],
};
writeFile('.well-known/api-catalog', JSON.stringify(apiCatalog, null, 2));

// 8. dist/robots.txt
const robotsTxt = `User-agent: *
Allow: /

User-agent: GPTBot
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Google-Extended
Allow: /

Sitemap: ${BASE_URL}/sitemap.xml
`;
writeFile('robots.txt', robotsTxt);

// 9. dist/sitemap.xml
const sitemapUrls = [
  `${BASE_URL}/`,
  `${BASE_URL}/?view=toolkit`,
  `${BASE_URL}/?view=savings`,
  `${BASE_URL}/llms.txt`,
  `${BASE_URL}/llms-full.txt`,
  `${BASE_URL}/SKILL.md`,
  `${BASE_URL}/openapi.json`,
  `${BASE_URL}/docs`,
  `${BASE_URL}/developers`,
  `${BASE_URL}/.well-known/mcp.json`,
  ...enrichedToolkits.map((tk) => tk.shareUrl),
];
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls
  .map(
    (u) => `  <url>
    <loc>${escapeHtml(u)}</loc>
    <lastmod>${generatedAt}</lastmod>
  </url>`
  )
  .join('\n')}
</urlset>
`;
writeFile('sitemap.xml', sitemapXml);

// 9b. dist/og-image.svg (1200x630 social & entity card)
const ogSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#0A0A0B"/>
  <rect x="44" y="44" width="1112" height="542" rx="28" fill="#111113" stroke="#1F1F23" stroke-width="2"/>
  <rect x="96" y="96" width="60" height="60" rx="14" fill="#0A0A0B" stroke="#1F1F23" stroke-width="2"/>
  <path d="M113 142L121 110M139 142L131 110" stroke="#F4F4F5" stroke-width="4" stroke-linecap="round"/>
  <path d="M126 114V121M126 127V134M126 140V143" stroke="#10B981" stroke-width="4.2" stroke-linecap="round"/>
  <text x="176" y="139" fill="#F4F4F5" font-family="Inter, system-ui, sans-serif" font-size="42" font-weight="700">Freew<tspan fill="#10B981">Ai</tspan></text>
  <rect x="920" y="102" width="184" height="44" rx="10" fill="rgba(16,185,129,0.12)" stroke="rgba(16,185,129,0.35)" stroke-width="1.5"/>
  <text x="1012" y="131" text-anchor="middle" fill="#34D399" font-family="monospace" font-size="22" font-weight="600">$0 / MO ONLY</text>
  <text x="96" y="268" fill="#F4F4F5" font-family="Inter, system-ui, sans-serif" font-size="60" font-weight="700">Every $0/mo AI tool</text>
  <text x="96" y="340" fill="#F4F4F5" font-family="Inter, system-ui, sans-serif" font-size="60" font-weight="700">worth using.</text>
  <text x="96" y="408" fill="#A1A1AA" font-family="Inter, system-ui, sans-serif" font-size="26">${enrichedTools.length} tools · 9 categories · Compare · Savings Calculator · MCP Server</text>
  <line x1="96" y1="472" x2="1104" y2="472" stroke="#1F1F23" stroke-width="1.5"/>
  <text x="96" y="528" fill="#10B981" font-family="monospace" font-size="24">${BASE_URL}/mcp</text>
  <text x="1104" y="528" text-anchor="end" fill="#71717A" font-family="monospace" font-size="22">Zero-auth · Read-only</text>
</svg>
`;
writeFile('og-image.svg', ogSvg);

// 9c. Static Developer Portal / API Docs pages (/docs and /developers)
const docsHtml = `<!doctype html>
<html lang="en" class="dark bg-[#0A0A0B] text-[#F4F4F5]">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>FreewAi API &amp; MCP Docs — Zero-Auth Developer Portal</title>
    <meta name="description" content="Connect any AI agent or application to FreewAi using our zero-auth remote MCP server (/mcp), public REST API (/api/v1/*), OpenAPI 3.1 spec, and Agent Skill (/SKILL.md)." />
    <link rel="canonical" href="${BASE_URL}/docs" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="FreewAi API &amp; MCP Docs" />
    <meta property="og:image" content="${BASE_URL}/og-image.svg" />
    <style>
      body{margin:0;background:#0A0A0B;color:#F4F4F5;font-family:Inter,system-ui,sans-serif;line-height:1.6}
      main{max-width:860px;margin:0 auto;padding:40px 20px}
      h1{font-size:2rem;margin:0 0 8px} h2{font-size:1.25rem;margin:32px 0 10px;color:#34D399}
      p,li{color:#A1A1AA} a{color:#34D399} code,pre{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
      pre{background:#111113;border:1px solid #1F1F23;border-radius:10px;padding:14px;overflow-x:auto;color:#E4E4E7;font-size:.875rem}
      .pill{display:inline-block;padding:2px 8px;border:1px solid rgba(16,185,129,.35);background:rgba(16,185,129,.1);color:#34D399;border-radius:6px;font-size:.75rem;font-family:monospace}
      table{width:100%;border-collapse:collapse;margin-top:10px;font-size:.9rem}
      th,td{border:1px solid #1F1F23;padding:8px 10px;text-align:left} th{background:#111113;color:#F4F4F5}
    </style>
  </head>
  <body>
    <main>
      <p><a href="/">← Back to FreewAi Directory</a></p>
      <h1>FreewAi API &amp; MCP Docs <span class="pill">v1 · Zero-Auth · $0/mo</span></h1>
      <p>Point any AI agent, IDE, CLI, or script straight at FreewAi to query ${enrichedTools.length} verified $0/month AI tools, paid-app replacements, side-by-side comparisons, $0 toolkits, and savings calculations. No API key required.</p>

      <h2>1. Remote MCP Server (Streamable HTTP)</h2>
      <p>Endpoint: <code>${BASE_URL}/mcp</code> (stateless JSON-RPC 2.0 via <code>POST</code>; no authentication).</p>
      <pre>{
  "mcpServers": {
    "freewai": {
      "url": "${BASE_URL}/mcp"
    }
  }
}</pre>
      <p>Exposed read-only tools: <code>search_free_tools</code>, <code>find_free_alternative</code>, <code>get_tool_setup</code>, <code>compare_free_tools</code>, <code>get_zero_dollar_toolkit</code>, <code>calculate_savings</code>.</p>

      <h2>2. Public REST API (/api/v1/*)</h2>
      <table>
        <tr><th>Endpoint</th><th>Description</th></tr>
        <tr><td><code>GET /api/v1/health</code></td><td>Status and live catalog counts</td></tr>
        <tr><td><code>GET /api/v1/tools</code></td><td>Filter by <code>q</code>, <code>category</code>, <code>constraint</code>, <code>replaces</code>, <code>audience</code>, <code>sort</code>, <code>limit</code></td></tr>
        <tr><td><code>GET /api/v1/tools/{id}</code></td><td>Full tool setup, env vars, endpoints &amp; snippets (honors <code>Accept: text/markdown</code>)</td></tr>
        <tr><td><code>GET /api/v1/compare?ids=a,b</code></td><td>Side-by-side matrix for 2–3 tools</td></tr>
        <tr><td><code>GET /api/v1/toolkits/{id}</code></td><td>Resolved $0/mo workflow steps &amp; checklist/<code>.cursorrules</code> export</td></tr>
        <tr><td><code>GET /api/v1/savings?bundle=...</code></td><td>Monthly/annual savings calculator</td></tr>
      </table>
      <pre>curl "${BASE_URL}/api/v1/tools?replaces=Midjourney"
curl "${BASE_URL}/api/v1/tools/google-ai-studio" -H "Accept: text/markdown"</pre>

      <h2>3. Rate Limits, Versioning &amp; Deprecation Policy</h2>
      <ul>
        <li><strong>Rate limit:</strong> 120 requests per IP per 60 seconds. API/MCP requests return <code>RateLimit-Limit</code> and <code>RateLimit-Reset</code>; <code>RateLimit-Remaining</code> is included when available headers (plus <code>Retry-After</code> on HTTP <code>429</code>).</li>
        <li><strong>Errors:</strong> RFC 9457 <code>application/problem+json</code> with stable <code>code</code> and <code>resolution</code> fields.</li>
        <li><strong>Versioning &amp; Sunset:</strong> All routes are path-versioned under <code>/api/v1/</code>. Breaking changes move to <code>/api/v2/</code> with at least 90 days notice signaled via HTTP <code>Deprecation</code> and <code>Sunset</code> headers.</li>
      </ul>

      <h2>4. Discovery Files</h2>
      <ul>
        <li><a href="${BASE_URL}/llms.txt">/llms.txt</a> — concise Markdown index</li>
        <li><a href="${BASE_URL}/llms-full.txt">/llms-full.txt</a> — complete catalog dump</li>
        <li><a href="${BASE_URL}/SKILL.md">/SKILL.md</a> — drop-in Agent Skill</li>
        <li><a href="${BASE_URL}/openapi.json">/openapi.json</a> — OpenAPI 3.1.0 specification</li>
        <li><a href="${BASE_URL}/.well-known/mcp.json">/.well-known/mcp.json</a> — MCP server card</li>
        <li><a href="${BASE_URL}/.well-known/api-catalog">/.well-known/api-catalog</a> — RFC 9727 linkset catalog</li>
      </ul>
    </main>
  </body>
</html>
`;
writeFile('docs/index.html', docsHtml);
writeFile('developers/index.html', docsHtml);

// 10. Non-destructive semantic pre-rendered fallback inside dist/index.html
const indexHtmlPath = path.join(distDir, 'index.html');
if (fs.existsSync(indexHtmlPath)) {
  const html = fs.readFileSync(indexHtmlPath, 'utf8');
  const topTools = [...enrichedTools]
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 12);

  const fallbackHtml = `<div id="root"><main style="max-width:960px;margin:0 auto;padding:32px 20px;font-family:Inter,system-ui,sans-serif;color:#F4F4F5;background:#0A0A0B">
      <header style="margin-bottom:24px">
        <h1 style="font-size:28px;margin:0 0 8px">FreewAi — Every $0/mo AI tool worth using.</h1>
        <p style="color:#A1A1AA;margin:0">Directory of ${enrichedTools.length} verified free AI tools across ${ALL_CATEGORIES.length} categories with exact limits, catches, watermark &amp; commercial-use flags, side-by-side comparisons, $0 toolkits, and a savings calculator.</p>
      </header>
      <section style="margin-bottom:24px">
        <h2 style="font-size:18px;margin:0 0 10px">For AI Agents &amp; Developers (Zero-Auth, Read-Only)</h2>
        <ul>
          <li>Developer Docs &amp; API Reference: <a href="${BASE_URL}/docs">${BASE_URL}/docs</a></li>
          <li>Remote MCP Server (Streamable HTTP): <a href="${BASE_URL}/mcp">${BASE_URL}/mcp</a></li>
          <li>LLMs Index: <a href="${BASE_URL}/llms.txt">${BASE_URL}/llms.txt</a></li>
          <li>Full Catalog Markdown: <a href="${BASE_URL}/llms-full.txt">${BASE_URL}/llms-full.txt</a></li>
          <li>Agent Skill: <a href="${BASE_URL}/SKILL.md">${BASE_URL}/SKILL.md</a></li>
          <li>OpenAPI 3.1 Spec: <a href="${BASE_URL}/openapi.json">${BASE_URL}/openapi.json</a></li>
          <li>Source Code (GitHub): <a href="https://github.com/arbonomous/FreewAi">https://github.com/arbonomous/FreewAi</a></li>
        </ul>
      </section>
      <section style="margin-bottom:24px">
        <h2 style="font-size:18px;margin:0 0 10px">Categories</h2>
        <ul>
          ${ALL_CATEGORIES.map((cat) => {
            const count = enrichedTools.filter((t) => t.category === cat).length;
            return `<li><a href="${BASE_URL}/?cat=${encodeURIComponent(cat)}">${escapeHtml(cat)}</a> (${count} tools)</li>`;
          }).join('\n          ')}
        </ul>
      </section>
      <section>
        <h2 style="font-size:18px;margin:0 0 10px">Free AI Tools (A–Z)</h2>
        <ul>
          ${topTools
            .map(
              (t) =>
                `<li><a href="${escapeHtml(t.shareUrl)}">${escapeHtml(t.name)}</a> — ${escapeHtml(t.freeTierSpec)} (${escapeHtml(t.catchType)}): ${escapeHtml(t.tagline)}</li>`
            )
            .join('\n          ')}
        </ul>
      </section>
    </main></div>`;

  if (html.includes('<div id="root"></div>')) {
    fs.writeFileSync(
      indexHtmlPath,
      html.replace('<div id="root"></div>', fallbackHtml),
      'utf8'
    );
  }
}

console.log(
  `[export-catalog] Generated catalog.json (${enrichedTools.length} tools), llms.txt, llms-full.txt, SKILL.md, openapi.json, og-image.svg, docs/, developers/, .well-known/mcp.json, .well-known/mcp/server-card.json, .well-known/api-catalog, robots.txt, sitemap.xml, and semantic index.html fallback.`
);

ensureDir(path.join(distDir, "..", ".freewai-generated"));
fs.writeFileSync(path.join(distDir, "..", ".freewai-generated", "artifacts.mjs"), `export default ${JSON.stringify({baseUrl: BASE_URL, catalog, llmsTxt, skillMd})};\n`, "utf8");
