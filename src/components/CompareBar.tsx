import { Scale, Sparkles, X } from 'lucide-react';
import type { FreeTool } from '../data/tools';

interface CompareBarProps {
  compareTools: FreeTool[];
  onRemove: (toolId: string) => void;
  onClear: () => void;
  onAutoPickRival: (baseTool: FreeTool) => void;
  onOpenModal: () => void;
}

export function CompareBar({
  compareTools,
  onRemove,
  onClear,
  onAutoPickRival,
  onOpenModal,
}: CompareBarProps) {
  if (compareTools.length === 0) return null;

  const canCompare = compareTools.length >= 2;

  return (
    <div
      id="compare-tray"
      role="region"
      aria-label="Tool comparison tray"
      className="fixed bottom-4 left-1/2 z-40 w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 rounded-xl border border-[#2E2E35] bg-[#111113]/95 p-3 shadow-2xl backdrop-blur-md"
    >
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        {/* Selected chips */}
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
            <Scale className="h-3.5 w-3.5 text-[#10B981]" />
            <span>Compare</span>
          </span>

          {compareTools.map((tool) => (
            <span
              key={tool.id}
              className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[#1F1F23] bg-[#0A0A0B] px-2.5 py-1 text-xs font-medium text-[#F4F4F5]"
            >
              <span className="truncate max-w-[140px]">{tool.name}</span>
              <button
                type="button"
                aria-label={`Remove ${tool.name} from comparison`}
                onClick={() => onRemove(tool.id)}
                className="rounded p-0.5 text-[#71717A] transition-colors hover:bg-[#1F1F23] hover:text-[#F4F4F5]"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}

          {compareTools.length === 1 && (
            <button
              id="auto-pick-rival-btn"
              type="button"
              onClick={() => onAutoPickRival(compareTools[0])}
              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-emerald-500/40 bg-emerald-500/5 px-2.5 py-1 text-xs font-medium text-[#34D399] transition-colors hover:bg-emerald-500/15"
            >
              <Sparkles className="h-3 w-3" />
              <span>+ Auto-pick rival</span>
            </button>
          )}
        </div>

        {/* Actions */}
        <div className="flex shrink-0 items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClear}
            className="rounded-lg border border-[#1F1F23] bg-[#161619] px-2.5 py-1.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:text-[#F4F4F5]"
          >
            Clear
          </button>
          <button
            id="open-compare-modal-btn"
            type="button"
            disabled={!canCompare}
            onClick={onOpenModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-1.5 text-xs font-semibold text-[#052E16] transition-colors hover:bg-[#34D399] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Scale className="h-3.5 w-3.5" />
            <span>Compare ({compareTools.length})</span>
          </button>
        </div>
      </div>
    </div>
  );
}
