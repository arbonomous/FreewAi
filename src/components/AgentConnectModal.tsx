import { useEffect, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Play,
  Plug,
  Terminal,
  X,
} from 'lucide-react';
import { copyToClipboard } from '../utils/storage';

interface AgentConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNotify: (message: string) => void;
}

type AgentTab = 'mcp' | 'prompt' | 'skill' | 'api';
type McpClient = 'cursor' | 'claude-code' | 'gemini-cli' | 'claude-desktop';

const BASE_URL = window.location.origin;
const MCP_URL = `${BASE_URL}/mcp`;

const MCP_SNIPPETS: Record<McpClient, { label: string; filename: string; code: string }> = {
  cursor: {
    label: 'Cursor / Antigravity / Windsurf',
    filename: 'mcp.json',
    code: `{
  "mcpServers": {
    "freewai": {
      "url": "${MCP_URL}"
    }
  }
}`,
  },
  'claude-code': {
    label: 'Claude Code CLI',
    filename: 'terminal',
    code: `claude mcp add --transport http freewai ${MCP_URL}`,
  },
  'gemini-cli': {
    label: 'Gemini CLI',
    filename: '~/.gemini/settings.json',
    code: `{
  "mcpServers": {
    "freewai": {
      "httpUrl": "${MCP_URL}"
    }
  }
}`,
  },
  'claude-desktop': {
    label: 'Claude Desktop',
    filename: 'claude_desktop_config.json',
    code: `{
  "mcpServers": {
    "freewai": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "${MCP_URL}"]
    }
  }
}`,
  },
};

const MCP_TOOLS_SUMMARY = [
  { name: 'search_free_tools', desc: 'Filter all 54 tools by task, category, or constraints' },
  { name: 'find_free_alternative', desc: 'Find $0 swaps for paid apps like Midjourney or Cursor' },
  { name: 'get_tool_setup', desc: 'Return limits, catch, env vars, endpoints & snippets' },
  { name: 'compare_free_tools', desc: 'Compare 2–3 free tools side-by-side' },
  { name: 'get_zero_dollar_toolkit', desc: 'Fetch a full $0 workflow checklist or .cursorrules' },
  { name: 'calculate_savings', desc: 'Compute $/mo & $/yr saved ditching paid AI plans' },
];

const ZERO_CONFIG_PROMPT = `Use FreewAi (${BASE_URL}/llms.txt) — or connect its zero-auth MCP server at ${MCP_URL} — to keep this project strictly $0/month. Check free limits, watermarks, commercial-use rules, and caveats before picking any tool or API.`;

const API_PRESETS = [
  {
    id: 'replaces',
    label: 'Search Midjourney swaps',
    path: '/api/v1/tools?replaces=Midjourney',
  },
  {
    id: 'gemini-setup',
    label: 'Gemini API setup',
    path: '/api/v1/tools/google-ai-studio',
  },
  {
    id: 'compare',
    label: 'Compare Ideogram vs Leonardo',
    path: '/api/v1/compare?ids=ideogram-free,leonardo-ai',
  },
  {
    id: 'toolkit',
    label: 'Full-Stack $0 Toolkit',
    path: '/api/v1/toolkits/fullstack-ai-webapp',
  },
  {
    id: 'savings',
    label: 'Savings (Content Creator)',
    path: '/api/v1/savings?bundle=content-creator',
  },
];

export function AgentConnectModal({
  isOpen,
  onClose,
  onNotify,
}: AgentConnectModalProps) {
  const [activeTab, setActiveTab] = useState<AgentTab>('mcp');
  const [activeClient, setActiveClient] = useState<McpClient>('cursor');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [skillContent, setSkillContent] = useState<string>('');
  const [apiPresetId, setApiPresetId] = useState<string>(API_PRESETS[0].id);
  const [apiStatus, setApiStatus] = useState<number | null>(null);
  const [apiLoading, setApiLoading] = useState(false);
  const [apiResponse, setApiResponse] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'skill' || skillContent) return;
    fetch('/SKILL.md')
      .then((res) => (res.ok ? res.text() : Promise.reject(new Error('missing'))))
      .then((text) => setSkillContent(text))
      .catch(() =>
        setSkillContent(
          `# FreewAi Skill\n\nRemote MCP: ${MCP_URL}\nREST API: ${BASE_URL}/api/v1/tools\nIndex: ${BASE_URL}/llms.txt\nOpenAPI: ${BASE_URL}/openapi.json`
        )
      );
  }, [activeTab, isOpen, skillContent]);

  if (!isOpen) return null;

  const handleCopy = async (key: string, text: string, msg: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      onNotify(msg);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 2000);
    } else {
      onNotify('Copy failed — copy manually.');
    }
  };

  const handleDownloadSkill = () => {
    const content = skillContent || ZERO_CONFIG_PROMPT;
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'SKILL.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Downloaded SKILL.md');
  };

  const runApiPreset = async (presetId: string) => {
    const preset = API_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setApiPresetId(presetId);
    setApiLoading(true);
    setApiStatus(null);
    setApiResponse('');
    try {
      const res = await fetch(preset.path);
      setApiStatus(res.status);
      const rawText = await res.text();
      try {
        const data = JSON.parse(rawText);
        setApiResponse(JSON.stringify(data, null, 2));
      } catch {
        setApiResponse(rawText || '(empty response)');
      }
    } catch (err) {
      setApiStatus(0);
      setApiResponse(
        `Request failed: ${err instanceof Error ? err.message : 'Network error'}`
      );
    } finally {
      setApiLoading(false);
    }
  };

  const activeSnippet = MCP_SNIPPETS[activeClient];
  const selectedApiPreset =
    API_PRESETS.find((p) => p.id === apiPresetId) || API_PRESETS[0];

  return (
    <div
      id="agent-connect-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="agent-modal-title"
    >
      <div
        className="absolute inset-0 bg-black/80 backdrop-blur-xs"
        onClick={onClose}
      />

      <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#1F1F23] bg-[#0E0E10] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#1F1F23] px-5 py-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="agent-modal-title"
                className="text-lg font-semibold tracking-tight text-[#F4F4F5]"
              >
                Plug &amp; Play for AI Agents
              </h2>
              <span className="rounded border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-[#34D399]">
                No API key · Read-only · $0/mo
              </span>
            </div>
            <p className="text-xs text-[#71717A]">
              Point Cursor, Claude Code, Gemini CLI, Antigravity, or any HTTP
              agent straight at FreewAi.
            </p>
          </div>
          <button
            id="close-agent-modal-btn"
            type="button"
            onClick={onClose}
            aria-label="Close agent connection modal"
            className="rounded-lg border border-[#1F1F23] bg-[#161619] p-1.5 text-[#A1A1AA] transition-colors hover:border-[#2E2E35] hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* MCP URL Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F1F23] bg-[#0A0A0B] px-5 py-2.5">
          <div className="flex w-full min-w-0 items-start gap-2 sm:w-auto sm:items-center">
            <span className="shrink-0 whitespace-nowrap font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
              MCP URL
            </span>
            <code className="min-w-0 break-all font-mono text-xs leading-relaxed text-[#10B981]">
              {MCP_URL}
            </code>
          </div>
          <button
            id="copy-mcp-url-btn"
            type="button"
            onClick={() => handleCopy('mcp-url', MCP_URL, 'Copied MCP endpoint URL!')}
            className="inline-flex shrink-0 items-center gap-1 rounded border border-[#1F1F23] bg-[#161619] px-2.5 py-1 font-mono text-[11px] text-[#D4D4D8] transition-colors hover:border-[#2E2E35] hover:text-white"
          >
            {copiedKey === 'mcp-url' ? (
              <>
                <Check className="h-3 w-3 text-[#10B981]" />
                <span className="text-[#34D399]">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Copy URL</span>
              </>
            )}
          </button>
        </div>

        {/* Tabs */}
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto border-b border-[#1F1F23] bg-[#111113] px-4 py-2">
          {[
            { id: 'mcp' as const, label: 'MCP Config', icon: Plug },
            { id: 'prompt' as const, label: 'Prompt / URL', icon: Terminal },
            { id: 'skill' as const, label: 'Agent Skill', icon: FileCode2 },
            { id: 'api' as const, label: 'REST API', icon: Code2 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`agent-tab-${tab.id}`}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id === 'api' && !apiResponse && !apiLoading) {
                    runApiPreset(apiPresetId);
                  }
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#1F1F23] text-[#F4F4F5]'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {activeTab === 'mcp' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(MCP_SNIPPETS) as McpClient[]).map((clientId) => {
                  const active = activeClient === clientId;
                  return (
                    <button
                      key={clientId}
                      id={`mcp-client-${clientId}`}
                      type="button"
                      onClick={() => setActiveClient(clientId)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-[#34D399]'
                          : 'border-[#1F1F23] bg-[#161619] text-[#A1A1AA] hover:border-[#2E2E35] hover:text-[#F4F4F5]'
                      }`}
                    >
                      {MCP_SNIPPETS[clientId].label}
                    </button>
                  );
                })}
              </div>

              <div className="overflow-hidden rounded-xl border border-[#1F1F23] bg-[#0A0A0B]">
                <div className="flex items-center justify-between border-b border-[#1F1F23] bg-[#161619] px-3 py-2">
                  <span className="font-mono text-[11px] text-[#A1A1AA]">
                    {activeSnippet.filename}
                  </span>
                  <button
                    id="copy-mcp-snippet-btn"
                    type="button"
                    onClick={() =>
                      handleCopy(
                        'mcp-snippet',
                        activeSnippet.code,
                        `Copied ${activeSnippet.label} config!`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[11px] text-[#A1A1AA] hover:bg-[#1F1F23] hover:text-white"
                  >
                    {copiedKey === 'mcp-snippet' ? (
                      <>
                        <Check className="h-3 w-3 text-[#10B981]" />
                        <span className="text-[#34D399]">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-[#E4E4E7]">
                  <code>{activeSnippet.code}</code>
                </pre>
              </div>

              <div className="space-y-2">
                <div className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                  6 Read-Only MCP Tools Included
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {MCP_TOOLS_SUMMARY.map((t) => (
                    <div
                      key={t.name}
                      className="rounded-lg border border-[#1F1F23] bg-[#111113] px-3 py-2"
                    >
                      <code className="font-mono text-[11px] font-medium text-[#10B981]">
                        {t.name}
                      </code>
                      <p className="mt-0.5 text-[11px] text-[#71717A]">{t.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'prompt' && (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-[#A1A1AA]">
                Paste this line into any chat or coding agent — no MCP setup
                needed. FreewAi serves clean Markdown on{' '}
                <code className="font-mono text-[#E4E4E7]">/llms.txt</code> and
                honors{' '}
                <code className="font-mono text-[#E4E4E7]">
                  Accept: text/markdown
                </code>
                .
              </p>

              <div className="overflow-hidden rounded-xl border border-[#1F1F23] bg-[#0A0A0B]">
                <div className="flex items-center justify-between border-b border-[#1F1F23] bg-[#161619] px-3 py-2">
                  <span className="font-mono text-[11px] text-[#A1A1AA]">
                    Zero-config instruction
                  </span>
                  <button
                    id="copy-zero-prompt-btn"
                    type="button"
                    onClick={() =>
                      handleCopy(
                        'zero-prompt',
                        ZERO_CONFIG_PROMPT,
                        'Copied agent instruction!'
                      )
                    }
                    className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[11px] text-[#A1A1AA] hover:bg-[#1F1F23] hover:text-white"
                  >
                    {copiedKey === 'zero-prompt' ? (
                      <>
                        <Check className="h-3 w-3 text-[#10B981]" />
                        <span className="text-[#34D399]">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="p-3.5 text-xs leading-relaxed text-[#E4E4E7]">
                  {ZERO_CONFIG_PROMPT}
                </p>
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                {[
                  { label: '/llms.txt', href: '/llms.txt' },
                  { label: '/llms-full.txt', href: '/llms-full.txt' },
                  { label: '/.well-known/mcp.json', href: '/.well-known/mcp.json' },
                  { label: '/.well-known/api-catalog', href: '/.well-known/api-catalog' },
                ].map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-[#1F1F23] bg-[#111113] px-2.5 py-1.5 font-mono text-[11px] text-[#D4D4D8] hover:border-[#2E2E35] hover:text-white"
                  >
                    <span>{link.label}</span>
                    <ExternalLink className="h-3 w-3 text-[#71717A]" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'skill' && (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-[#A1A1AA]">
                Drop <code className="font-mono text-[#E4E4E7]">SKILL.md</code>{' '}
                into your agent’s skills folder so it automatically reaches for
                FreewAi whenever you ask for free AI tools or `$0/mo` stacks.
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  id="copy-skill-md-btn"
                  type="button"
                  onClick={() =>
                    handleCopy(
                      'skill-md',
                      skillContent || ZERO_CONFIG_PROMPT,
                      'Copied SKILL.md!'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-2 text-xs font-semibold text-[#052E16] hover:bg-[#34D399]"
                >
                  {copiedKey === 'skill-md' ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Copied SKILL.md!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy SKILL.md</span>
                    </>
                  )}
                </button>
                <button
                  id="download-skill-md-btn"
                  type="button"
                  onClick={handleDownloadSkill}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F1F23] bg-[#161619] px-3 py-2 text-xs font-medium text-[#D4D4D8] hover:border-[#2E2E35] hover:text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download SKILL.md</span>
                </button>
                <a
                  href="/SKILL.md"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#1F1F23] bg-[#111113] px-3 py-2 font-mono text-[11px] text-[#A1A1AA] hover:text-white"
                >
                  <span>Open raw</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              <pre className="max-h-64 overflow-auto rounded-xl border border-[#1F1F23] bg-[#0A0A0B] p-3.5 font-mono text-[11px] leading-relaxed text-[#A1A1AA]">
                {skillContent || 'Loading /SKILL.md...'}
              </pre>
            </div>
          )}

          {activeTab === 'api' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {API_PRESETS.map((preset) => {
                  const active = apiPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      id={`api-preset-${preset.id}`}
                      type="button"
                      onClick={() => runApiPreset(preset.id)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-[#34D399]'
                          : 'border-[#1F1F23] bg-[#161619] text-[#A1A1AA] hover:border-[#2E2E35] hover:text-[#F4F4F5]'
                      }`}
                    >
                      <Play className="h-2.5 w-2.5" />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#1F1F23] bg-[#0A0A0B] px-3 py-2">
                <code className="truncate font-mono text-[11px] text-[#E4E4E7]">
                  curl &quot;{BASE_URL}
                  {selectedApiPreset.path}&quot;
                </code>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      'curl',
                      `curl "${BASE_URL}${selectedApiPreset.path}"`,
                      'Copied curl command!'
                    )
                  }
                  className="shrink-0 rounded border border-[#1F1F23] bg-[#161619] px-2 py-0.5 font-mono text-[10px] text-[#A1A1AA] hover:text-white"
                >
                  {copiedKey === 'curl' ? 'Copied' : 'Copy curl'}
                </button>
              </div>

              <div className="overflow-hidden rounded-xl border border-[#1F1F23] bg-[#0A0A0B]">
                <div className="flex items-center justify-between gap-2 border-b border-[#1F1F23] bg-[#161619] px-3 py-1.5 font-mono text-[11px]">
                  <span className="min-w-0 truncate text-[#A1A1AA]">
                    GET {selectedApiPreset.path}
                  </span>
                  {apiLoading ? (
                    <span className="shrink-0 whitespace-nowrap text-[#FBBF24]">
                      Loading...
                    </span>
                  ) : apiStatus !== null ? (
                    <span
                      id="api-tester-status"
                      className={`shrink-0 whitespace-nowrap ${
                        apiStatus >= 200 && apiStatus < 300
                          ? 'text-[#34D399]'
                          : 'text-red-400'
                      }`}
                    >
                      HTTP {apiStatus}
                    </span>
                  ) : null}
                </div>
                <pre
                  id="api-tester-output"
                  className="max-h-60 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-[#E4E4E7]"
                >
                  {apiLoading
                    ? 'Fetching live response...'
                    : apiResponse || 'Select a preset above to test the live API.'}
                </pre>
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                <a
                  href="/openapi.json"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-[#1F1F23] bg-[#111113] px-2.5 py-1.5 font-mono text-[11px] text-[#D4D4D8] hover:border-[#2E2E35] hover:text-white"
                >
                  <span>/openapi.json</span>
                  <ExternalLink className="h-3 w-3 text-[#71717A]" />
                </a>
                <a
                  href="/llms-full.txt"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-[#1F1F23] bg-[#111113] px-2.5 py-1.5 font-mono text-[11px] text-[#D4D4D8] hover:border-[#2E2E35] hover:text-white"
                >
                  <span>/llms-full.txt</span>
                  <ExternalLink className="h-3 w-3 text-[#71717A]" />
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
