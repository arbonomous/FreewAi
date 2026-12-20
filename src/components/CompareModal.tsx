import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  Link2,
  Plus,
  Scale,
  ThumbsUp,
  X,
} from 'lucide-react';
import { formatVerifiedDate, type FreeTool } from '../data/tools';
import { copyToClipboard, type VoteState } from '../utils/storage';
import { CatchIcon, getCatchBadgeClasses } from './ToolCard';

interface CompareModalProps {
  isOpen: boolean;
  compareTools: FreeTool[];
  allTools: FreeTool[];
  votes: Record<string, VoteState>;
  shareUrl: string;
  onClose: () => void;
  onRemoveTool: (toolId: string) => void;
  onAddTool: (toolId: string) => void;
  onInspectTool: (tool: FreeTool) => void;
  onNotify: (message: string) => void;
}

export function CompareModal({
  isOpen,
  compareTools,
  allTools,
  votes,
  shareUrl,
  onClose,
  onRemoveTool,
  onAddTool,
  onInspectTool,
  onNotify,
}: CompareModalProps) {
  const [copiedLink, setCopiedLink] = useState(false);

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

  const addableTools = useMemo(() => {
    const selectedIds = new Set(compareTools.map((t) => t.id));
    return allTools
      .filter((t) => !selectedIds.has(t.id))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allTools, compareTools]);

  if (!isOpen) return null;

  const handleCopyLink = async () => {
    const ok = await copyToClipboard(shareUrl);
    if (ok) {
      setCopiedLink(true);
      onNotify('Copied shareable comparison link!');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } else {
      onNotify('Copy failed — copy the URL from the address bar.');
    }
  };

  return (
    <div
      id="compare-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-modal-title"
    >
      <div
        className="absolute inset-0 bg-black/80 backdrop-blur-xs"
        onClick={onClose}
      />

      <div className="relative z-10 flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#1F1F23] bg-[#0E0E10] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F1F23] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-[#34D399]">
              <Scale className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="compare-modal-title"
                className="text-base font-semibold tracking-tight text-[#F4F4F5] sm:text-lg"
              >
                Side-by-Side Comparison
              </h2>
              <p className="font-mono text-[11px] text-[#71717A]">
                Comparing {compareTools.length} $0/mo{' '}
                {compareTools.length === 1 ? 'tool' : 'tools'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {compareTools.length < 3 && (
              <div className="relative flex items-center">
                <Plus className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#71717A]" />
                <select
                  id="compare-add-tool-select"
                  aria-label="Add another tool to compare"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      onAddTool(e.target.value);
                      e.target.value = '';
                    }
                  }}
                  className="max-w-[190px] rounded-lg border border-[#1F1F23] bg-[#161619] py-1.5 pl-7 pr-3 text-xs font-medium text-[#D4D4D8] hover:border-[#2E2E35] focus:border-[#10B981] focus:outline-none"
                >
                  <option value="" disabled>
                    Add tool to compare...
                  </option>
                  {addableTools.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              id="copy-compare-link-btn"
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-[#34D399] transition-colors hover:bg-emerald-500/20"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Link Copied!</span>
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5" />
                  <span>Copy Compare Link</span>
                </>
              )}
            </button>

            <button
              id="close-compare-modal-btn"
              type="button"
              onClick={onClose}
              aria-label="Close comparison modal"
              className="rounded-lg border border-[#1F1F23] bg-[#161619] p-1.5 text-[#A1A1AA] transition-colors hover:border-[#2E2E35] hover:text-[#F4F4F5]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Matrix */}
        <div className="flex-1 overflow-auto">
          {compareTools.length === 0 ? (
            <div className="px-6 py-16 text-center text-sm text-[#71717A]">
              No tools selected. Add at least two tools to compare specs.
            </div>
          ) : (
            <table className="w-full min-w-[600px] border-collapse text-left">
              <thead className="sticky top-0 z-10 bg-[#111113]">
                <tr className="border-b border-[#1F1F23]">
                  <th className="w-40 px-4 py-4 align-bottom font-mono text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                    Spec
                  </th>
                  {compareTools.map((tool) => (
                    <th key={tool.id} className="px-4 py-4 align-top">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#F4F4F5]">
                            {tool.name}
                          </div>
                          <div className="mt-0.5 text-[11px] font-normal text-[#71717A]">
                            {tool.category} · {tool.platform}
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${tool.name}`}
                          onClick={() => onRemoveTool(tool.id)}
                          className="rounded p-1 text-[#71717A] hover:bg-[#1F1F23] hover:text-[#F4F4F5]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-2.5 flex items-center gap-1.5">
                        <a
                          href={tool.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md bg-[#10B981] px-2.5 py-1 text-[11px] font-semibold text-[#052E16] hover:bg-[#34D399]"
                        >
                          <span>Open</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => onInspectTool(tool)}
                          className="rounded-md border border-[#1F1F23] bg-[#161619] px-2.5 py-1 text-[11px] font-medium text-[#D4D4D8] hover:border-[#2E2E35]"
                        >
                          Details
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-[#1F1F23] text-xs">
                {/* What's Free */}
                <tr>
                  <td className="bg-[#0A0A0B]/60 px-4 py-3.5 font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                    What&apos;s Free
                  </td>
                  {compareTools.map((tool) => (
                    <td key={tool.id} className="px-4 py-3.5 align-top">
                      <div className="font-mono text-[13px] font-medium text-[#10B981]">
                        {tool.freeTierSpec}
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#A1A1AA]">
                        {tool.freeTierDetails[0]}
                      </p>
                    </td>
                  ))}
                </tr>

                {/* The Catch */}
                <tr>
                  <td className="bg-[#0A0A0B]/60 px-4 py-3.5 font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                    The Catch
                  </td>
                  {compareTools.map((tool) => (
                    <td key={tool.id} className="px-4 py-3.5 align-top">
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-medium ${getCatchBadgeClasses(tool.catchType)}`}
                      >
                        <CatchIcon catchType={tool.catchType} />
                        {tool.catchType}
                      </span>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-[#D4D4D8]">
                        {tool.catchDetail}
                      </p>
                    </td>
                  ))}
                </tr>

                {/* Watermark */}
                <tr>
                  <td className="bg-[#0A0A0B]/60 px-4 py-3.5 font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                    Watermark
                  </td>
                  {compareTools.map((tool) => {
                    const clean = tool.constraints.includes('No Watermark');
                    const text =
                      tool.exportAndRights?.watermark ??
                      (clean ? 'None' : 'Check free exports');
                    return (
                      <td
                        key={tool.id}
                        className={`px-4 py-3.5 align-top font-medium ${
                          clean ? 'text-[#34D399]' : 'text-[#FBBF24]'
                        }`}
                      >
                        {text}
                      </td>
                    );
                  })}
                </tr>

                {/* Commercial Use */}
                <tr>
                  <td className="bg-[#0A0A0B]/60 px-4 py-3.5 font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                    Commercial Use
                  </td>
                  {compareTools.map((tool) => {
                    const ok = tool.constraints.includes('Commercial Use OK');
                    const text =
                      tool.exportAndRights?.commercialUse ??
                      (ok ? 'Allowed' : 'Non-commercial / check terms');
                    return (
                      <td
                        key={tool.id}
                        className={`px-4 py-3.5 align-top font-medium ${
                          ok ? 'text-[#34D399]' : 'text-[#FBBF24]'
                        }`}
                      >
                        {text}
                      </td>
                    );
                  })}
                </tr>

                {/* Credit Card */}
                <tr>
                  <td className="bg-[#0A0A0B]/60 px-4 py-3.5 font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                    Credit Card
                  </td>
                  {compareTools.map((tool) => {
                    const noCard = tool.catchType !== 'Card Required';
                    return (
                      <td
                        key={tool.id}
                        className={`px-4 py-3.5 align-top font-mono text-xs font-medium ${
                          noCard ? 'text-[#34D399]' : 'text-[#FBBF24]'
                        }`}
                      >
                        {noCard ? 'No card needed' : 'Card required'}
                      </td>
                    );
                  })}
                </tr>

                {/* Free Alternative To */}
                <tr>
                  <td className="bg-[#0A0A0B]/60 px-4 py-3.5 font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                    Replaces
                  </td>
                  {compareTools.map((tool) => (
                    <td key={tool.id} className="px-4 py-3.5 align-top">
                      <div className="flex flex-wrap gap-1">
                        {tool.freeAlternativeTo.length > 0 ? (
                          tool.freeAlternativeTo.map((paid) => (
                            <span
                              key={paid}
                              className="rounded border border-[#1F1F23] bg-[#161619] px-1.5 py-0.5 text-[11px] text-[#D4D4D8]"
                            >
                              {paid}
                            </span>
                          ))
                        ) : (
                          <span className="text-[#71717A]">—</span>
                        )}
                      </div>
                    </td>
                  ))}
                </tr>

                {/* Best Tip / Quick Start */}
                <tr>
                  <td className="bg-[#0A0A0B]/60 px-4 py-3.5 font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                    Tip / Start
                  </td>
                  {compareTools.map((tool) => (
                    <td key={tool.id} className="px-4 py-3.5 align-top">
                      {tool.exportAndRights?.bestTip ? (
                        <p className="text-[11px] leading-relaxed text-[#D4D4D8]">
                          {tool.exportAndRights.bestTip}
                        </p>
                      ) : tool.quickStartSnippet ? (
                        <code className="block overflow-x-auto rounded border border-[#1F1F23] bg-[#0A0A0B] p-2 font-mono text-[10px] text-[#A1A1AA]">
                          {tool.quickStartSnippet.split('\n')[0]}
                        </code>
                      ) : (
                        <span className="text-[#71717A]">—</span>
                      )}
                    </td>
                  ))}
                </tr>

                {/* Verified */}
                <tr>
                  <td className="bg-[#0A0A0B]/60 px-4 py-3.5 font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                    Verified
                  </td>
                  {compareTools.map((tool) => {
                    const voteCount =
                      tool.stillFreeVotes + (votes[tool.id] === 'still_free' ? 1 : 0);
                    return (
                      <td
                        key={tool.id}
                        className="px-4 py-3.5 align-top font-mono text-[11px] tabular-nums text-[#A1A1AA]"
                      >
                        <div>{formatVerifiedDate(tool.lastVerified)}</div>
                        <div className="mt-1 inline-flex items-center gap-1 text-[#71717A]">
                          <ThumbsUp className="h-3 w-3" />
                          <span>{voteCount} still free</span>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
