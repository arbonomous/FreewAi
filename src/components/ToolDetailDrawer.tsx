import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileText,
  Flag,
  Lightbulb,
  Link2,
  Scale,
  ThumbsUp,
  X,
} from 'lucide-react';
import {
  formatToolForAgent,
  formatToolSummary,
  formatVerifiedDate,
  type FreeTool,
} from '../data/tools';
import { copyToClipboard, type VoteState } from '../utils/storage';
import { buildAbsoluteShareUrl } from '../utils/urlState';
import { CatchIcon, getCatchBadgeClasses } from './ToolCard';

interface ToolDetailDrawerProps {
  tool: FreeTool | null;
  voteState?: VoteState;
  isComparing: boolean;
  onToggleCompare: (tool: FreeTool) => void;
  onClose: () => void;
  onVote: (toolId: string, vote: VoteState) => void;
  onNotify: (message: string) => void;
}

export function ToolDetailDrawer({
  tool,
  voteState,
  isComparing,
  onToggleCompare,
  onClose,
  onVote,
  onNotify,
}: ToolDetailDrawerProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showExportPreview, setShowExportPreview] = useState(false);

  useEffect(() => {
    setCopiedKey(null);
    setShowExportPreview(false);
  }, [tool?.id]);

  useEffect(() => {
    if (!tool) return;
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
  }, [tool, onClose]);

  const isDevTool = tool?.audienceMode === 'developer';

  const exportMarkdown = useMemo(() => {
    if (!tool) return '';
    return isDevTool ? formatToolForAgent(tool) : formatToolSummary(tool);
  }, [isDevTool, tool]);

  if (!tool) return null;

  const watermarkSummary =
    tool.exportAndRights?.watermark ??
    (tool.constraints.includes('No Watermark')
      ? 'None'
      : 'Check free export settings');

  const commercialSummary =
    tool.exportAndRights?.commercialUse ??
    (tool.constraints.includes('Commercial Use OK')
      ? 'Allowed'
      : 'Non-commercial / check terms');

  const handleCopy = async (key: string, value: string, toastMessage: string) => {
    const ok = await copyToClipboard(value);
    if (ok) {
      setCopiedKey(key);
      onNotify(toastMessage);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 2000);
    } else {
      onNotify('Copy failed — select and copy manually.');
    }
  };

  const voteCount = tool.stillFreeVotes + (voteState === 'still_free' ? 1 : 0);
  const directToolShareUrl = buildAbsoluteShareUrl(
    `?tool=${encodeURIComponent(tool.id)}`
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-tool-title"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/75 backdrop-blur-xs"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-[#1F1F23] bg-[#0E0E10] shadow-2xl">
        {/* Sticky Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#1F1F23] px-5 py-4">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-[#1F1F23] bg-[#161619] px-2 py-0.5 text-[11px] font-medium text-[#A1A1AA]">
                {tool.category}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] font-medium ${getCatchBadgeClasses(tool.catchType)}`}
              >
                <CatchIcon catchType={tool.catchType} />
                {tool.catchType}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[#71717A]">
                Verified {formatVerifiedDate(tool.lastVerified)}
              </span>
            </div>
            <h2
              id="drawer-tool-title"
              className="text-xl font-semibold tracking-tight text-[#F4F4F5]"
            >
              {tool.name}
            </h2>
          </div>

          <button
            id="close-detail-drawer-btn"
            type="button"
            onClick={onClose}
            aria-label="Close detail drawer"
            className="rounded-lg border border-[#1F1F23] bg-[#161619] p-1.5 text-[#A1A1AA] transition-colors hover:border-[#2E2E35] hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* Description + Direct Links */}
          <div className="space-y-3">
            <p className="text-sm leading-relaxed text-[#A1A1AA]">
              {tool.description}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <a
                id="drawer-visit-tool-link"
                href={tool.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-2 text-xs font-semibold text-[#052E16] transition-colors hover:bg-[#34D399]"
              >
                <span>Open Tool</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>

              <button
                id="drawer-compare-btn"
                type="button"
                aria-pressed={isComparing}
                onClick={() => onToggleCompare(tool)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  isComparing
                    ? 'border-[#10B981] bg-emerald-500/15 text-[#34D399]'
                    : 'border-[#1F1F23] bg-[#161619] text-[#F4F4F5] hover:border-[#2E2E35]'
                }`}
              >
                {isComparing ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Comparing</span>
                  </>
                ) : (
                  <>
                    <Scale className="h-3.5 w-3.5 text-[#A1A1AA]" />
                    <span>+ Compare</span>
                  </>
                )}
              </button>

              <button
                id="copy-tool-link-btn"
                type="button"
                onClick={() =>
                  handleCopy(
                    'sharelink',
                    directToolShareUrl,
                    `Copied direct link to ${tool.name}`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F1F23] bg-[#161619] px-3 py-2 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-[#2E2E35]"
              >
                {copiedKey === 'sharelink' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#10B981]" />
                    <span className="text-[#34D399]">Copied</span>
                  </>
                ) : (
                  <>
                    <Link2 className="h-3.5 w-3.5 text-[#71717A]" />
                    <span>Share Link</span>
                  </>
                )}
              </button>

              {tool.docsUrl && (
                <a
                  href={tool.docsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F1F23] bg-[#161619] px-3 py-2 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-[#2E2E35]"
                >
                  <span>Pricing / Limits Docs</span>
                  <ExternalLink className="h-3.5 w-3.5 text-[#71717A]" />
                </a>
              )}
            </div>
          </div>

          {/* At a Glance Strip */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="rounded-lg border border-[#1F1F23] bg-[#111113] px-3 py-2.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
                Platform
              </div>
              <div className="mt-0.5 text-xs font-medium text-[#F4F4F5]">
                {tool.platform}
              </div>
            </div>
            <div className="rounded-lg border border-[#1F1F23] bg-[#111113] px-3 py-2.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
                Watermark
              </div>
              <div
                className={`mt-0.5 text-xs font-medium ${
                  tool.constraints.includes('No Watermark')
                    ? 'text-[#34D399]'
                    : 'text-[#FBBF24]'
                }`}
              >
                {watermarkSummary}
              </div>
            </div>
            <div className="rounded-lg border border-[#1F1F23] bg-[#111113] px-3 py-2.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
                Commercial Use
              </div>
              <div
                className={`mt-0.5 text-xs font-medium ${
                  tool.constraints.includes('Commercial Use OK')
                    ? 'text-[#34D399]'
                    : 'text-[#FBBF24]'
                }`}
              >
                {commercialSummary}
              </div>
            </div>
          </div>

          {/* Free Alternative To */}
          {tool.freeAlternativeTo.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                Free alternative to:
              </span>
              {tool.freeAlternativeTo.map((paid) => (
                <span
                  key={paid}
                  className="rounded-md border border-[#1F1F23] bg-[#161619] px-2 py-0.5 text-[#E4E4E7]"
                >
                  {paid}
                </span>
              ))}
            </div>
          )}

          {/* Free Tier Breakdown */}
          <div className="rounded-xl border border-[#1F1F23] bg-[#111113] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F1F23] pb-2.5">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                What You Get For $0
              </span>
              <span className="font-mono text-sm font-semibold tabular-nums text-[#10B981]">
                {tool.freeTierSpec}
              </span>
            </div>
            <ul className="mt-3 space-y-2 text-[13px] leading-relaxed text-[#D4D4D8]">
              {tool.freeTierDetails.map((detail) => (
                <li key={detail} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]" />
                  <span>{detail}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* The Catch */}
          <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3.5 py-3">
            <div className="mb-1 flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-[#FBBF24]">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>The Catch / Limit</span>
            </div>
            <p className="text-[13px] leading-relaxed text-[#D4D4D8]">
              {tool.catchDetail}
            </p>
          </div>

          {/* Adaptive Creative / General Section */}
          {!isDevTool && tool.exportAndRights && (
            <div className="space-y-2.5 rounded-xl border border-[#1F1F23] bg-[#111113] p-4">
              <div className="flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-[#34D399]">
                <Lightbulb className="h-3.5 w-3.5" />
                <span>Best Free Workflow &amp; Tip</span>
              </div>
              <div className="text-xs text-[#A1A1AA]">
                <span className="text-[#71717A]">Exports: </span>
                <span className="font-medium text-[#E4E4E7]">
                  {tool.exportAndRights.outputQuality}
                </span>
              </div>
              <p className="text-[13px] leading-relaxed text-[#D4D4D8]">
                {tool.exportAndRights.bestTip}
              </p>
            </div>
          )}

          {/* Adaptive Developer-Only Section */}
          {isDevTool && tool.freeModels && tool.freeModels.length > 0 && (
            <div className="space-y-2">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                Free Model IDs (click to copy)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {tool.freeModels.map((model) => {
                  const key = `model-${model}`;
                  const isCopied = copiedKey === key;
                  return (
                    <button
                      key={model}
                      type="button"
                      onClick={() =>
                        handleCopy(key, model, `Copied model ID: ${model}`)
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#1F1F23] bg-[#111113] px-2.5 py-1 font-mono text-xs text-[#F4F4F5] transition-colors hover:border-[#2E2E35] hover:bg-[#161619]"
                    >
                      <span>{model}</span>
                      {isCopied ? (
                        <Check className="h-3 w-3 text-[#10B981]" />
                      ) : (
                        <Copy className="h-3 w-3 text-[#71717A]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {isDevTool && tool.apiEndpoint && (
            <div className="space-y-1.5">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                Base Endpoint
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#1F1F23] bg-[#0A0A0B] px-3 py-2">
                <code className="truncate font-mono text-xs text-[#E4E4E7]">
                  {tool.apiEndpoint}
                </code>
                <button
                  id="copy-endpoint-btn"
                  type="button"
                  onClick={() =>
                    handleCopy(
                      'endpoint',
                      tool.apiEndpoint || '',
                      'Copied API base endpoint'
                    )
                  }
                  className="inline-flex shrink-0 items-center gap-1 rounded border border-[#1F1F23] bg-[#161619] px-2 py-1 font-mono text-[11px] text-[#A1A1AA] transition-colors hover:text-[#F4F4F5]"
                >
                  {copiedKey === 'endpoint' ? (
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
            </div>
          )}

          {isDevTool && tool.quickStartSnippet && (
            <div className="overflow-hidden rounded-xl border border-[#1F1F23] bg-[#0A0A0B]">
              <div className="flex items-center justify-between border-b border-[#1F1F23] bg-[#161619] px-3 py-2">
                <span className="font-mono text-[11px] text-[#A1A1AA]">
                  {tool.quickStartLabel || 'Quick start'}
                </span>
                <button
                  id="copy-quickstart-btn"
                  type="button"
                  onClick={() =>
                    handleCopy(
                      'quickstart',
                      tool.quickStartSnippet || '',
                      'Copied quick-start snippet'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[11px] text-[#A1A1AA] transition-colors hover:bg-[#1F1F23] hover:text-[#F4F4F5]"
                >
                  {copiedKey === 'quickstart' ? (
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
                <code>{tool.quickStartSnippet}</code>
              </pre>
            </div>
          )}

          {/* Badges */}
          <div className="flex flex-wrap gap-1.5">
            {tool.constraints.map((badge) => (
              <span
                key={badge}
                className="rounded-md border border-[#1F1F23] bg-[#161619] px-2.5 py-1 text-xs text-[#A1A1AA]"
              >
                {badge}
              </span>
            ))}
          </div>

          {/* Adaptive Copy Summary / Copy for AI Agent */}
          <div className="space-y-2 rounded-xl border border-[#1F1F23] bg-[#111113] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-medium text-[#F4F4F5]">
                  {isDevTool
                    ? 'Share with your coding agent'
                    : 'Save or share tool notes'}
                </div>
                <p className="text-xs text-[#71717A]">
                  {isDevTool
                    ? 'Structured Markdown spec with limits, models, and quick start.'
                    : 'Clean summary with limits, watermark status, rights, and best tip.'}
                </p>
              </div>
              <button
                id="copy-for-agent-btn"
                type="button"
                onClick={() =>
                  handleCopy(
                    'export',
                    exportMarkdown,
                    isDevTool
                      ? `Copied ${tool.name} spec for AI Agent`
                      : `Copied ${tool.name} summary`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-[#34D399] transition-colors hover:bg-emerald-500/20"
              >
                {copiedKey === 'export' ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>{isDevTool ? 'Copied Markdown!' : 'Copied Summary!'}</span>
                  </>
                ) : isDevTool ? (
                  <>
                    <Bot className="h-3.5 w-3.5" />
                    <span>Copy for AI Agent</span>
                  </>
                ) : (
                  <>
                    <FileText className="h-3.5 w-3.5" />
                    <span>Copy Tool Summary</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowExportPreview((v) => !v)}
              className="inline-flex items-center gap-1 font-mono text-[11px] text-[#71717A] transition-colors hover:text-[#A1A1AA]"
            >
              {showExportPreview ? (
                <>
                  <ChevronUp className="h-3 w-3" />
                  <span>Hide preview</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3 w-3" />
                  <span>Preview copied text</span>
                </>
              )}
            </button>

            {showExportPreview && (
              <pre className="max-h-56 overflow-auto rounded-lg border border-[#1F1F23] bg-[#0A0A0B] p-3 font-mono text-[11px] leading-relaxed text-[#A1A1AA]">
                {exportMarkdown}
              </pre>
            )}
          </div>
        </div>

        {/* Sticky Verification Footer */}
        <div className="border-t border-[#1F1F23] bg-[#0A0A0B] px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
              Verify Free Tier
            </span>
            <div className="flex items-center gap-2">
              <button
                id="vote-still-free-btn"
                type="button"
                aria-pressed={voteState === 'still_free'}
                onClick={() => onVote(tool.id, 'still_free')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  voteState === 'still_free'
                    ? 'border-[#10B981] bg-emerald-500/15 text-[#34D399]'
                    : 'border-[#1F1F23] bg-[#161619] text-[#D4D4D8] hover:border-[#2E2E35]'
                }`}
              >
                <ThumbsUp className="h-3.5 w-3.5" />
                <span>Still Free?</span>
                <span className="font-mono tabular-nums">{voteCount}</span>
              </button>
              <button
                id="vote-flag-change-btn"
                type="button"
                aria-pressed={voteState === 'flagged'}
                onClick={() => onVote(tool.id, 'flagged')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  voteState === 'flagged'
                    ? 'border-red-500/40 bg-red-500/15 text-red-400'
                    : 'border-[#1F1F23] bg-[#161619] text-[#D4D4D8] hover:border-[#2E2E35]'
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                <span>Flag Limit Change</span>
              </button>
            </div>
          </div>

          {voteState === 'flagged' && (
            <p className="mt-2 font-mono text-[11px] text-amber-400">
              Flagged locally in this browser — marked for limit re-verification.
            </p>
          )}
          {voteState === 'still_free' && (
            <p className="mt-2 font-mono text-[11px] text-[#34D399]">
              Upvoted freshness — saved locally as verified still free.
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}
