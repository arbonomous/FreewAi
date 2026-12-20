# FreewAi

FreewAi is a directory of 54 AI tools with $0/month plans. Compare free-tier limits, watermarks and commercial-use terms, build a toolkit, or estimate savings from replacing paid subscriptions. FreewAi provides information about other tools; their plans and terms can change. The catalog comes from `src/data/`. Custom tools, votes, toolkit edits, and savings selections are stored in the visitor's own browser, not on the server; those browser-local values do not move between domains automatically.

## Use it

- [Open FreewAi](https://freewai.greatresultsintech.com/)
- [Developer docs](https://freewai.greatresultsintech.com/docs) · [OpenAPI](https://freewai.greatresultsintech.com/openapi.json) · [Agent discovery](https://freewai.greatresultsintech.com/llms.txt)
- [Original Cloud Run site](https://freewai.cloud.run/) (still available during migration)

For agents, point a compatible MCP client at `https://freewai.greatresultsintech.com/mcp` over Streamable HTTP. The server offers six public, read-only tools: search, find alternatives, get setup details, compare tools, build a toolkit, and calculate savings. No account or API key is required. For example, add this to a compatible client's MCP configuration:

```json
{
  "mcpServers": {
    "freewai": { "url": "https://freewai.greatresultsintech.com/mcp" }
  }
}
```

Or try the REST search:

```sh
curl 'https://freewai.greatresultsintech.com/api/v1/tools?q=Antigravity&limit=3'
```

## Build and run

```sh
bun install --frozen-lockfile
export FREEWAI_PUBLIC_ORIGIN=https://freewai.greatresultsintech.com
bun run build
```

`FREEWAI_PUBLIC_ORIGIN` sets links in generated documents, agent discovery and server responses. Use the target site's origin for each build. The Node adapter (`bun run start`) and Cloudflare Worker (`npx wrangler@4.175.0 dev --local`) use a shared router in `src/server-core.mjs`. `src/cloudflare-worker.mjs` connects the router to Cloudflare Static Assets and the public API rate-limit binding. No runtime secrets or database are required. Cloudflare's rate limiter doesn't expose an exact remaining count, so it isn't advertised on that host.

To smoke test an authorized deploy, load the directory, click For Agents, read `/api/v1/health`, and POST MCP `initialize`, `tools/list`, and a read-only `tools/call` to `/mcp`. Check `/docs`, `/openapi.json`, `/.well-known/mcp.json`, and direct tool links as well. Keep the old site available until verification is complete.
