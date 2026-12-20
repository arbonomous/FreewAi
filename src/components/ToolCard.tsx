import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Droplets,
  Flag,
  Scale,
  ShieldCheck,
  ThumbsUp,
} from 'lucide-react';
import { formatVerifiedDate, type CatchType, type FreeTool } from '../data/tools';
import type { VoteState } from '../utils/storage';

interface ToolCardProps {
  tool: FreeTool;
  voteState?: VoteState;
  isComparing: boolean;
  onToggleCompare: (tool: FreeTool) => void;
  onSelect: (tool: FreeTool) => void;
}

export function getCatchBadgeClasses(catchType: CatchType): string {
  switch (catchType) {
    case 'No CC':
      return 'border-emerald-500/20 bg-emerald-500/10 text-[#34D399]';
    case 'Credit Cap':
      return 'border-amber-500/25 bg-amber-500/10 text-[#FBBF24]';
    case 'Watermark':
      return 'border-amber-500/35 bg-amber-500/12 text-[#F59E0B]';
    case 'Non-Commercial':
      return 'border-amber-500/30 bg-amber-500/10 text-[#FBBF24]';
    case 'Card Required':
      return 'border-amber-500/45 bg-amber-500/15 text-[#F59E0B]';
  }
}

export function CatchIcon({ catchType }: { catchType: CatchType }) {
  if (catchType === 'No CC') {
    return <ShieldCheck className="h-3 w-3 shrink-0" />;
  }
  if (catchType === 'Watermark') {
    return <Droplets className="h-3 w-3 shrink-0" />;
  }
  return <AlertTriangle className="h-3 w-3 shrink-0" />;
}

export function ToolCard({
  tool,
  voteState,
  isComparing,
  onToggleCompare,
  onSelect,
}: ToolCardProps) {
  const displayVotes =
    tool.stillFreeVotes + (voteState === 'still_free' ? 1 : 0);

  return (
    <article
      id={`tool-card-${tool.id}`}
      role="button"
      tabIndex={0}
      onClick={() => onSelect(tool)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(tool);
        }
      }}
      className={`group flex h-full w-full cursor-pointer flex-col justify-between rounded-xl border p-4 text-left transition-colors ${
        isComparing
          ? 'border-[#10B981]/60 bg-[#131615]'
          : 'border-[#1F1F23] bg-[#111113] hover:border-[#2E2E35] hover:bg-[#141417]'
      }`}
    >
      <div className="w-full space-y-3">
        {/* Header: Title + Category */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="truncate text-[15px] font-semibold leading-snug text-[#F4F4F5] group-hover:text-white">
                {tool.name}
              </h2>
              {tool.isUserSubmitted && (
                <span className="rounded border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-[#34D399]">
                  Community
                </span>
              )}
            </div>
            <div className="mt-0.5 font-mono text-[10px] text-[#71717A]">
              {tool.platform}
            </div>
          </div>
          <span className="shrink-0 rounded-md border border-[#1F1F23] bg-[#161619] px-2 py-0.5 text-[11px] font-medium text-[#A1A1AA]">
            {tool.category}
          </span>
        </div>

        {/* Tagline */}
        <p className="line-clamp-2 text-[13px] leading-relaxed text-[#A1A1AA]">
          {tool.tagline}
        </p>

        {/* Free Limit Readout */}
        <div className="rounded-lg border border-[#1F1F23] bg-[#0A0A0B] px-3 py-2">
          <div className="mb-0.5 font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
            What&apos;s Free
          </div>
          <div className="truncate font-mono text-[13px] font-medium tabular-nums text-[#10B981]">
            {tool.freeTierSpec}
          </div>
        </div>

        {/* Free Alternative To line */}
        {tool.freeAlternativeTo.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-[#71717A]">Replaces:</span>
            {tool.freeAlternativeTo.slice(0, 2).map((paid) => (
              <span
                key={paid}
                className="rounded border border-[#1F1F23] bg-[#161619] px-1.5 py-0.5 text-[#D4D4D8]"
              >
                {paid}
              </span>
            ))}
            {tool.freeAlternativeTo.length > 2 && (
              <span className="font-mono text-[10px] text-[#71717A]">
                +{tool.freeAlternativeTo.length - 2}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Footer: Catch + Compare toggle + Verified Date + Votes */}
      <div className="mt-4 flex w-full flex-wrap items-center justify-between gap-2 border-t border-[#1F1F23] pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${getCatchBadgeClasses(tool.catchType)}`}
          >
            <CatchIcon catchType={tool.catchType} />
            <span>{tool.catchType}</span>
          </span>

          <button
            id={`compare-toggle-${tool.id}`}
            type="button"
            aria-pressed={isComparing}
            onClick={(e) => {
              e.stopPropagation();
              onToggleCompare(tool);
            }}
            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium transition-colors ${
              isComparing
                ? 'border-[#10B981] bg-emerald-500/15 text-[#34D399]'
                : 'border-[#1F1F23] bg-[#161619] text-[#A1A1AA] hover:border-[#2E2E35] hover:text-[#F4F4F5]'
            }`}
          >
            {isComparing ? (
              <>
                <Check className="h-2.5 w-2.5" />
                <span>Comparing</span>
              </>
            ) : (
              <>
                <Scale className="h-2.5 w-2.5" />
                <span>+ Compare</span>
              </>
            )}
          </button>

          {voteState === 'flagged' && (
            <span className="inline-flex items-center gap-1 rounded-md border border-red-500/30 bg-red-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-red-400">
              <Flag className="h-2.5 w-2.5" />
              <span>Flagged</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums text-[#71717A]">
          <span
            className={`inline-flex items-center gap-1 ${
              voteState === 'still_free' ? 'text-[#34D399]' : ''
            }`}
          >
            <ThumbsUp className="h-3 w-3" />
            {displayVotes}
          </span>
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3 text-[#71717A]" />
            {formatVerifiedDate(tool.lastVerified)}
          </span>
        </div>
      </div>
    </article>
  );
}
