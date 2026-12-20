import { Compass, Layers, PiggyBank, Plus, Terminal } from 'lucide-react';

export type ActiveView = 'directory' | 'stack' | 'savings';

interface NavbarProps {
  activeView: ActiveView;
  onViewChange: (view: ActiveView) => void;
  totalTools: number;
  annualSavings: number;
  onOpenSubmit: () => void;
  onOpenAgents: () => void;
}

export function Navbar({
  activeView,
  onViewChange,
  totalTools,
  annualSavings,
  onOpenSubmit,
  onOpenAgents,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#1F1F23] bg-[#0A0A0B]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 px-4 py-3 sm:gap-3 sm:px-6">
        {/* Brand */}
        <button
          id="brand-home-btn"
          type="button"
          onClick={() => onViewChange('directory')}
          className="flex items-center gap-2.5 text-left transition-opacity hover:opacity-90"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#1F1F23] bg-[#111113]">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M6.5 20L10.2 4M17.5 20L13.8 4"
                stroke="#F4F4F5"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M12 6.5V9M12 12V14.5M12 17.5V19.5"
                stroke="#10B981"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <span className="flex items-baseline gap-2">
            <span className="text-lg font-semibold tracking-tight text-[#F4F4F5]">
              Freew<span className="text-[#10B981]">Ai</span>
            </span>
            <span className="rounded border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[#34D399]">
              $0/mo
            </span>
          </span>
        </button>

        {/* Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 lg:order-3">
          <button
            id="open-agent-modal-btn"
            type="button"
            onClick={onOpenAgents}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F1F23] bg-[#161619] px-2.5 py-1.5 text-xs font-medium text-[#D4D4D8] transition-colors hover:border-[#2E2E35] hover:text-white sm:px-3 sm:py-2 sm:text-sm"
          >
            <Terminal className="h-3.5 w-3.5 text-[#10B981]" />
            <span className="hidden sm:inline">For Agents</span>
            <span className="sm:hidden">Agents</span>
          </button>

          <button
            id="open-submit-modal-btn"
            type="button"
            onClick={onOpenSubmit}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-2.5 py-1.5 text-xs font-semibold text-[#052E16] transition-colors hover:bg-[#34D399] sm:px-3.5 sm:py-2 sm:text-sm"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span className="hidden sm:inline">Submit Tool</span>
            <span className="sm:hidden">Submit</span>
          </button>
        </div>

        {/* Navigation tabs */}
        <nav
          aria-label="Primary"
          className="no-scrollbar flex w-full items-center gap-1 overflow-x-auto rounded-lg border border-[#1F1F23] bg-[#111113] p-1 lg:order-2 lg:w-auto"
        >
          <button
            id="nav-directory-tab"
            type="button"
            onClick={() => onViewChange('directory')}
            className={`inline-flex shrink-0 flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 sm:text-sm lg:flex-initial ${
              activeView === 'directory'
                ? 'bg-[#1F1F23] text-[#F4F4F5]'
                : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
            }`}
          >
            <Compass className="h-3.5 w-3.5 shrink-0" />
            <span>Directory</span>
            <span className="hidden rounded bg-[#0A0A0B] px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-[#71717A] sm:inline-block">
              {totalTools}
            </span>
          </button>

          <button
            id="nav-stack-tab"
            type="button"
            onClick={() => onViewChange('stack')}
            className={`inline-flex shrink-0 flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 sm:text-sm lg:flex-initial ${
              activeView === 'stack'
                ? 'bg-[#1F1F23] text-[#F4F4F5]'
                : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
            }`}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">$0 Toolkit</span>
            <span className="hidden sm:inline">Build a $0 Toolkit</span>
          </button>

          <button
            id="nav-savings-tab"
            type="button"
            onClick={() => onViewChange('savings')}
            className={`inline-flex shrink-0 flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 sm:text-sm lg:flex-initial ${
              activeView === 'savings'
                ? 'bg-[#1F1F23] text-[#F4F4F5]'
                : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
            }`}
          >
            <PiggyBank className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
            <span>Ditch Paid AI</span>
            {annualSavings > 0 && (
              <span className="hidden rounded border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-[#34D399] sm:inline-block">
                ${annualSavings.toLocaleString('en-US')}/yr
              </span>
            )}
          </button>
        </nav>
      </div>
    </header>
  );
}
