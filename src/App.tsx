import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Layers, PiggyBank, SearchX } from 'lucide-react';
import {
  DEFAULT_DITCH_IDS,
  PAID_SUBSCRIPTIONS,
  type PaidSubscription,
} from './data/paidSubscriptions';
import {
  ALL_CATEGORIES,
  SEED_TOOLS,
  TOOLKIT_PRESETS,
  type ConstraintBadge,
  type FreeTool,
  type SortOption,
  type ToolCategory,
} from './data/tools';
import {
  copyToClipboard,
  loadCustomTools,
  loadSavedSavings,
  loadSavedToolkit,
  loadVotes,
  saveCustomTools,
  saveSavings,
  saveToolkit,
  saveVotes,
  type VoteState,
} from './utils/storage';
import {
  buildAbsoluteShareUrl,
  buildUrlSearch,
  parseUrlState,
  type SavingsSelectionEntry,
} from './utils/urlState';
import { Navbar, type ActiveView } from './components/Navbar';
import { FilterBar } from './components/FilterBar';
import { ToolCard } from './components/ToolCard';
import { ToolDetailDrawer } from './components/ToolDetailDrawer';
import { StackBuilder } from './components/StackBuilder';
import { SavingsCalculator } from './components/SavingsCalculator';
import { CompareBar } from './components/CompareBar';
import { CompareModal } from './components/CompareModal';
import { SubmitModal } from './components/SubmitModal';
import { AgentConnectModal } from './components/AgentConnectModal';

function buildDefaultSavingsMap(): Record<string, SavingsSelectionEntry> {
  const map: Record<string, SavingsSelectionEntry> = {};
  for (const id of DEFAULT_DITCH_IDS) {
    const sub = PAID_SUBSCRIPTIONS.find((s) => s.id === id);
    if (sub) {
      map[id] = { freeToolId: sub.defaultFreeToolId };
    }
  }
  return map;
}

const DEFAULT_SUB_PRICES: Record<string, number> = Object.fromEntries(
  PAID_SUBSCRIPTIONS.map((s) => [s.id, s.monthlyPrice])
);

const DEFAULT_SUB_TOOLS: Record<string, string> = Object.fromEntries(
  PAID_SUBSCRIPTIONS.map((s) => [s.id, s.defaultFreeToolId])
);

export default function App() {
  // Parse initial URL state once on mount (URL takes precedence over localStorage)
  const initialUrl = useMemo(
    () =>
      typeof window !== 'undefined' ? parseUrlState(window.location.search) : {},
    []
  );

  const [customTools, setCustomTools] = useState<FreeTool[]>(() =>
    loadCustomTools()
  );
  const [votes, setVotes] = useState<Record<string, VoteState>>(() =>
    loadVotes()
  );

  const [activeView, setActiveView] = useState<ActiveView>(
    () => initialUrl.view || 'directory'
  );

  // Directory filters
  const [searchQuery, setSearchQuery] = useState(() => initialUrl.q || '');
  const [selectedCategory, setSelectedCategory] = useState<'All' | ToolCategory>(
    () => initialUrl.cat || 'All'
  );
  const [selectedConstraints, setSelectedConstraints] = useState<ConstraintBadge[]>(
    () => initialUrl.filters || []
  );
  const [sortBy, setSortBy] = useState<SortOption>(
    () => initialUrl.sort || 'popular'
  );

  // Active modals/drawers
  const [selectedToolId, setSelectedToolId] = useState<string | null>(
    () => initialUrl.tool || null
  );
  const [isSubmitOpen, setIsSubmitOpen] = useState(false);
  const [isAgentModalOpen, setIsAgentModalOpen] = useState(false);

  // Side-by-side comparison state
  const [compareIds, setCompareIds] = useState<string[]>(
    () => initialUrl.compareIds || []
  );
  const [isCompareOpen, setIsCompareOpen] = useState<boolean>(
    () => Boolean(initialUrl.openCompare)
  );

  // Dynamic Toolkit Builder persisted state
  const initialToolkit = useMemo(() => loadSavedToolkit(), []);
  const [activePresetId, setActivePresetId] = useState<string>(() => {
    const candidate = initialUrl.preset || initialToolkit?.activePresetId;
    return candidate && TOOLKIT_PRESETS.some((p) => p.id === candidate)
      ? candidate
      : TOOLKIT_PRESETS[0].id;
  });
  const [overridesByPreset, setOverridesByPreset] = useState<
    Record<string, Record<string, string>>
  >(() => {
    const base = initialToolkit?.overridesByPreset || {};
    if (initialUrl.picks) {
      const targetPreset =
        initialUrl.preset && TOOLKIT_PRESETS.some((p) => p.id === initialUrl.preset)
          ? initialUrl.preset
          : TOOLKIT_PRESETS[0].id;
      return {
        ...base,
        [targetPreset]: { ...initialUrl.picks },
      };
    }
    return base;
  });

  // Savings calculator persisted state
  const initialSavings = useMemo(() => loadSavedSavings(), []);
  const [savingsSelections, setSavingsSelections] = useState<
    Record<string, SavingsSelectionEntry>
  >(() => {
    if (initialUrl.ditch) return initialUrl.ditch;
    if (initialSavings && Object.keys(initialSavings).length > 0) {
      return initialSavings;
    }
    return buildDefaultSavingsMap();
  });

  // Toast feedback
  const [toast, setToast] = useState<string | null>(null);
  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const allTools = useMemo(
    () => [...customTools, ...SEED_TOOLS],
    [customTools]
  );

  const selectedTool = useMemo(
    () => allTools.find((t) => t.id === selectedToolId) || null,
    [allTools, selectedToolId]
  );

  const compareTools = useMemo(
    () =>
      compareIds
        .map((id) => allTools.find((t) => t.id === id))
        .filter((t): t is FreeTool => Boolean(t)),
    [allTools, compareIds]
  );

  const annualSavings = useMemo(() => {
    let monthly = 0;
    for (const sub of PAID_SUBSCRIPTIONS) {
      const entry = savingsSelections[sub.id];
      if (!entry) continue;
      monthly +=
        entry.customPrice !== undefined ? Math.max(0, entry.customPrice) : sub.monthlyPrice;
    }
    return Math.round(monthly * 12);
  }, [savingsSelections]);

  // Compute canonical URL search string
  const currentUrlSearch = useMemo(
    () =>
      buildUrlSearch({
        view: activeView,
        q: searchQuery,
        cat: selectedCategory,
        filters: selectedConstraints,
        sort: sortBy,
        toolId: selectedToolId,
        compareIds,
        openCompare: isCompareOpen,
        presetId: activePresetId,
        defaultPresetId: TOOLKIT_PRESETS[0].id,
        picks: overridesByPreset[activePresetId] || {},
        ditch: savingsSelections,
        defaultDitchIds: DEFAULT_DITCH_IDS,
        defaultSubPrices: DEFAULT_SUB_PRICES,
        defaultSubTools: DEFAULT_SUB_TOOLS,
      }),
    [
      activePresetId,
      activeView,
      compareIds,
      isCompareOpen,
      overridesByPreset,
      savingsSelections,
      searchQuery,
      selectedCategory,
      selectedConstraints,
      selectedToolId,
      sortBy,
    ]
  );

  // Sync browser URL seamlessly via replaceState
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const target = `${window.location.pathname}${currentUrlSearch}`;
    const current = `${window.location.pathname}${window.location.search}`;
    if (target !== current) {
      window.history.replaceState(null, '', target);
    }
  }, [currentUrlSearch]);

  const currentShareUrl = useMemo(
    () => buildAbsoluteShareUrl(currentUrlSearch),
    [currentUrlSearch]
  );

  const compareShareUrl = useMemo(
    () =>
      buildAbsoluteShareUrl(
        compareIds.length >= 2 ? `?compare=${compareIds.join(',')}` : ''
      ),
    [compareIds]
  );

  const toolkitShareUrl = useMemo(
    () =>
      buildAbsoluteShareUrl(
        buildUrlSearch({
          view: 'stack',
          q: '',
          cat: 'All',
          filters: [],
          sort: 'popular',
          toolId: null,
          compareIds: [],
          openCompare: false,
          presetId: activePresetId,
          defaultPresetId: TOOLKIT_PRESETS[0].id,
          picks: overridesByPreset[activePresetId] || {},
          ditch: {},
          defaultDitchIds: DEFAULT_DITCH_IDS,
          defaultSubPrices: DEFAULT_SUB_PRICES,
          defaultSubTools: DEFAULT_SUB_TOOLS,
        })
      ),
    [activePresetId, overridesByPreset]
  );

  const savingsShareUrl = useMemo(
    () =>
      buildAbsoluteShareUrl(
        buildUrlSearch({
          view: 'savings',
          q: '',
          cat: 'All',
          filters: [],
          sort: 'popular',
          toolId: null,
          compareIds: [],
          openCompare: false,
          presetId: TOOLKIT_PRESETS[0].id,
          defaultPresetId: TOOLKIT_PRESETS[0].id,
          picks: {},
          ditch: savingsSelections,
          defaultDitchIds: DEFAULT_DITCH_IDS,
          defaultSubPrices: DEFAULT_SUB_PRICES,
          defaultSubTools: DEFAULT_SUB_TOOLS,
        })
      ),
    [savingsSelections]
  );

  const categoryCounts = useMemo(() => {
    const counts = { All: allTools.length } as Record<'All' | ToolCategory, number>;
    for (const cat of ALL_CATEGORIES) counts[cat] = 0;
    for (const tool of allTools) counts[tool.category] += 1;
    return counts;
  }, [allTools]);

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allTools.filter((tool) => {
      if (selectedCategory !== 'All' && tool.category !== selectedCategory) {
        return false;
      }
      if (
        selectedConstraints.length > 0 &&
        !selectedConstraints.every((c) => tool.constraints.includes(c))
      ) {
        return false;
      }
      if (!q) return true;

      const haystack = [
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

      return haystack.includes(q);
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'verified') {
        return b.lastVerified.localeCompare(a.lastVerified);
      }
      if (sortBy === 'quota') {
        return b.quotaScore - a.quotaScore || b.popularityScore - a.popularityScore;
      }
      const aVotes = a.stillFreeVotes + (votes[a.id] === 'still_free' ? 1 : 0);
      const bVotes = b.stillFreeVotes + (votes[b.id] === 'still_free' ? 1 : 0);
      return b.popularityScore - a.popularityScore || bVotes - aVotes;
    });
  }, [allTools, searchQuery, selectedCategory, selectedConstraints, sortBy, votes]);

  const handleToggleConstraint = (constraint: ConstraintBadge) => {
    setSelectedConstraints((prev) =>
      prev.includes(constraint)
        ? prev.filter((item) => item !== constraint)
        : [...prev, constraint]
    );
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('All');
    setSelectedConstraints([]);
    setSortBy('popular');
  };

  const handleShareDirectoryView = async () => {
    const ok = await copyToClipboard(currentShareUrl);
    notify(ok ? 'Copied shareable directory link!' : 'Copy failed.');
  };

  const handleToggleCompare = (tool: FreeTool) => {
    setCompareIds((prev) => {
      if (prev.includes(tool.id)) {
        const next = prev.filter((id) => id !== tool.id);
        if (next.length < 2) setIsCompareOpen(false);
        return next;
      }
      if (prev.length >= 3) {
        notify('Compare tray holds up to 3 tools — remove one first.');
        return prev;
      }
      notify(`Added ${tool.name} to compare.`);
      return [...prev, tool.id];
    });
  };

  const handleAddCompareById = (toolId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(toolId) || prev.length >= 3) return prev;
      return [...prev, toolId];
    });
  };

  const handleRemoveCompare = (toolId: string) => {
    setCompareIds((prev) => {
      const next = prev.filter((id) => id !== toolId);
      if (next.length < 2) setIsCompareOpen(false);
      return next;
    });
  };

  const handleClearCompare = () => {
    setCompareIds([]);
    setIsCompareOpen(false);
  };

  const handleAutoPickRival = (baseTool: FreeTool) => {
    const rival = allTools
      .filter((t) => t.id !== baseTool.id && t.category === baseTool.category)
      .sort((a, b) => b.popularityScore - a.popularityScore)[0];
    if (rival) {
      setCompareIds([baseTool.id, rival.id]);
      setIsCompareOpen(true);
    }
  };

  const handleVote = (toolId: string, nextVote: VoteState) => {
    setVotes((prev) => {
      const updated = { ...prev };
      if (updated[toolId] === nextVote) {
        delete updated[toolId];
        notify('Verification vote cleared.');
      } else {
        updated[toolId] = nextVote;
        notify(
          nextVote === 'still_free'
            ? 'Marked as still free (saved locally).'
            : 'Flagged for limit change review (saved locally).'
        );
      }
      saveVotes(updated);
      return updated;
    });
  };

  const handleAddTool = (newTool: FreeTool) => {
    setCustomTools((prev) => {
      const updated = [newTool, ...prev];
      saveCustomTools(updated);
      return updated;
    });
    setIsSubmitOpen(false);
    setActiveView('directory');
    setSelectedCategory('All');
    setSelectedConstraints([]);
    setSearchQuery('');
    notify(`Added "${newTool.name}" to your live directory.`);
  };

  const handleSelectPreset = (presetId: string) => {
    const preset = TOOLKIT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(presetId);
    setOverridesByPreset((prev) => {
      saveToolkit({ activePresetId: presetId, overridesByPreset: prev });
      return prev;
    });
    notify(`Loaded toolkit: ${preset.name}`);
  };

  const handleChangeStepTool = (stepId: string, toolId: string) => {
    setOverridesByPreset((prev) => {
      const preset = TOOLKIT_PRESETS.find((p) => p.id === activePresetId);
      const step = preset?.steps.find((s) => s.id === stepId);
      const nextPresetOverrides = { ...(prev[activePresetId] || {}) };
      if (step && step.defaultToolId === toolId) {
        delete nextPresetOverrides[stepId];
      } else {
        nextPresetOverrides[stepId] = toolId;
      }
      const next = {
        ...prev,
        [activePresetId]: nextPresetOverrides,
      };
      saveToolkit({ activePresetId, overridesByPreset: next });
      return next;
    });
  };

  // Savings Calculator handlers
  const handleToggleSubscription = (sub: PaidSubscription) => {
    setSavingsSelections((prev) => {
      const next = { ...prev };
      if (next[sub.id]) {
        delete next[sub.id];
      } else {
        next[sub.id] = { freeToolId: sub.defaultFreeToolId };
      }
      saveSavings(next);
      return next;
    });
  };

  const handleChangeSwapTool = (subId: string, freeToolId: string) => {
    setSavingsSelections((prev) => {
      const existing = prev[subId];
      if (!existing) return prev;
      const next = {
        ...prev,
        [subId]: { ...existing, freeToolId },
      };
      saveSavings(next);
      return next;
    });
  };

  const handleChangeSubPrice = (subId: string, customPrice: number | undefined) => {
    setSavingsSelections((prev) => {
      const existing = prev[subId];
      if (!existing) return prev;
      const next = {
        ...prev,
        [subId]: { ...existing, customPrice },
      };
      saveSavings(next);
      return next;
    });
  };

  const handleApplySavingsBundle = (subIds: string[], bundleName: string) => {
    const next: Record<string, SavingsSelectionEntry> = {};
    for (const id of subIds) {
      const sub = PAID_SUBSCRIPTIONS.find((s) => s.id === id);
      if (sub) {
        next[id] = { freeToolId: sub.defaultFreeToolId };
      }
    }
    setSavingsSelections(next);
    saveSavings(next);
    notify(`Applied ${bundleName} bundle`);
  };

  const handleClearSavings = () => {
    setSavingsSelections({});
    saveSavings({});
    notify('Cleared selected subscriptions.');
  };

  const noCcCount = useMemo(
    () => allTools.filter((t) => t.constraints.includes('No Credit Card')).length,
    [allTools]
  );

  const noWatermarkCount = useMemo(
    () => allTools.filter((t) => t.constraints.includes('No Watermark')).length,
    [allTools]
  );

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-[#F4F4F5]">
      <Navbar
        activeView={activeView}
        onViewChange={setActiveView}
        totalTools={allTools.length}
        annualSavings={annualSavings}
        onOpenSubmit={() => setIsSubmitOpen(true)}
        onOpenAgents={() => setIsAgentModalOpen(true)}
      />

      <main
        className={`mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 ${
          compareTools.length > 0 ? 'pb-28' : ''
        }`}
      >
        {activeView === 'directory' ? (
          <div className="space-y-5">
            {/* Compact Universal Directory Header */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div className="space-y-1.5">
                <h1 className="text-2xl font-semibold tracking-tight text-[#F4F4F5] sm:text-3xl">
                  Every $0/mo AI tool worth using.
                </h1>
                <p className="max-w-2xl text-sm leading-relaxed text-[#A1A1AA]">
                  Exact free limits, honest catches, watermark &amp; commercial-use
                  flags, side-by-side comparisons, and free alternatives across
                  design, video, audio, writing, and coding.
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
                <div className="rounded-lg border border-[#1F1F23] bg-[#111113] px-3 py-1.5">
                  <span className="text-[#10B981]">{noCcCount}</span>
                  <span className="ml-1.5 text-[#71717A]">No CC</span>
                </div>
                <div className="rounded-lg border border-[#1F1F23] bg-[#111113] px-3 py-1.5">
                  <span className="text-[#F4F4F5]">{noWatermarkCount}</span>
                  <span className="ml-1.5 text-[#71717A]">No Watermark</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView('savings')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F1F23] bg-[#111113] px-3 py-1.5 font-sans text-xs font-medium text-[#D4D4D8] transition-colors hover:border-[#2E2E35] hover:text-white"
                >
                  <PiggyBank className="h-3.5 w-3.5 text-[#10B981]" />
                  <span>Savings Calculator</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('stack')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F1F23] bg-[#111113] px-3 py-1.5 font-sans text-xs font-medium text-[#D4D4D8] transition-colors hover:border-[#2E2E35] hover:text-white"
                >
                  <Layers className="h-3.5 w-3.5 text-[#10B981]" />
                  <span>$0 Toolkits</span>
                </button>
              </div>
            </div>

            {/* Filter & Search Command Bar */}
            <FilterBar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedCategory={selectedCategory}
              onCategoryChange={setSelectedCategory}
              selectedConstraints={selectedConstraints}
              onToggleConstraint={handleToggleConstraint}
              sortBy={sortBy}
              onSortChange={setSortBy}
              categoryCounts={categoryCounts}
              resultCount={filteredTools.length}
              totalCount={allTools.length}
              onResetFilters={handleResetFilters}
              onShareView={handleShareDirectoryView}
            />

            {/* Grid */}
            {filteredTools.length > 0 ? (
              <div
                id="tools-grid"
                className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3"
              >
                {filteredTools.map((tool) => (
                  <ToolCard
                    key={tool.id}
                    tool={tool}
                    voteState={votes[tool.id]}
                    isComparing={compareIds.includes(tool.id)}
                    onToggleCompare={handleToggleCompare}
                    onSelect={(t) => setSelectedToolId(t.id)}
                  />
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#27272A] bg-[#111113] px-6 py-16 text-center">
                <SearchX className="h-8 w-8 text-[#71717A]" />
                <h2 className="mt-3 text-base font-medium text-[#F4F4F5]">
                  No free tools match your filters
                </h2>
                <p className="mt-1 max-w-sm text-xs text-[#71717A]">
                  Try clearing a filter pill or searching another task or paid
                  app name (like Midjourney, Figma, or Premiere).
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-4 rounded-lg bg-[#10B981] px-4 py-2 text-xs font-semibold text-[#052E16] transition-colors hover:bg-[#34D399]"
                >
                  Reset all filters
                </button>
              </div>
            )}
          </div>
        ) : activeView === 'stack' ? (
          <StackBuilder
            tools={allTools}
            activePresetId={activePresetId}
            overridesForPreset={overridesByPreset[activePresetId] || {}}
            shareUrl={toolkitShareUrl}
            onSelectPreset={handleSelectPreset}
            onChangeStepTool={handleChangeStepTool}
            onInspectTool={(t) => setSelectedToolId(t.id)}
            onNotify={notify}
          />
        ) : (
          <SavingsCalculator
            tools={allTools}
            selections={savingsSelections}
            onToggleSubscription={handleToggleSubscription}
            onChangeSwapTool={handleChangeSwapTool}
            onChangePrice={handleChangeSubPrice}
            onApplyBundle={handleApplySavingsBundle}
            onClearAll={handleClearSavings}
            onInspectTool={(t) => setSelectedToolId(t.id)}
            shareUrl={savingsShareUrl}
            onNotify={notify}
          />
        )}
      </main>

      {/* Compact Footer */}
      <footer className="mt-12 border-t border-[#1F1F23] py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 px-4 text-xs text-[#71717A] sm:flex-row sm:items-center sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#A1A1AA]">FreewAi</span>
            <span>·</span>
            <span>
              {allTools.length} tools indexed · $0/mo only. Limits can change
              without notice.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
            <button
              type="button"
              onClick={() => setIsAgentModalOpen(true)}
              className="text-[#34D399] transition-colors hover:text-[#6EE7B7]"
            >
              For Agents
            </button>
            <a
              href="/docs"
              className="transition-colors hover:text-[#F4F4F5]"
            >
              /docs
            </a>
            <a
              href="/mcp"
              className="transition-colors hover:text-[#F4F4F5]"
            >
              /mcp
            </a>
            <a
              href="/llms.txt"
              className="transition-colors hover:text-[#F4F4F5]"
            >
              /llms.txt
            </a>
            <a
              href="/SKILL.md"
              className="transition-colors hover:text-[#F4F4F5]"
            >
              /SKILL.md
            </a>
            <a
              href="/openapi.json"
              className="transition-colors hover:text-[#F4F4F5]"
            >
              /openapi.json
            </a>
          </div>
        </div>
      </footer>

      {/* Floating Compare Tray */}
      <CompareBar
        compareTools={compareTools}
        onRemove={handleRemoveCompare}
        onClear={handleClearCompare}
        onAutoPickRival={handleAutoPickRival}
        onOpenModal={() => setIsCompareOpen(true)}
      />

      {/* Side-by-Side Comparison Modal */}
      <CompareModal
        isOpen={isCompareOpen}
        compareTools={compareTools}
        allTools={allTools}
        votes={votes}
        shareUrl={compareShareUrl}
        onClose={() => setIsCompareOpen(false)}
        onRemoveTool={handleRemoveCompare}
        onAddTool={handleAddCompareById}
        onInspectTool={(t) => {
          setIsCompareOpen(false);
          setSelectedToolId(t.id);
        }}
        onNotify={notify}
      />

      {/* Detail Slide-over Drawer */}
      <ToolDetailDrawer
        tool={selectedTool}
        voteState={selectedTool ? votes[selectedTool.id] : undefined}
        isComparing={selectedTool ? compareIds.includes(selectedTool.id) : false}
        onToggleCompare={handleToggleCompare}
        onClose={() => setSelectedToolId(null)}
        onVote={handleVote}
        onNotify={notify}
      />

      {/* Submit Modal */}
      <SubmitModal
        isOpen={isSubmitOpen}
        onClose={() => setIsSubmitOpen(false)}
        onSubmit={handleAddTool}
      />

      {/* Plug & Play for Agents Modal */}
      <AgentConnectModal
        isOpen={isAgentModalOpen}
        onClose={() => setIsAgentModalOpen(false)}
        onNotify={notify}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          id="app-toast"
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-lg border border-emerald-500/30 bg-[#111113] px-4 py-2.5 text-xs font-medium text-[#F4F4F5] shadow-xl ${
            compareTools.length > 0 ? 'bottom-24 sm:bottom-20' : 'bottom-5'
          }`}
        >
          <Check className="h-3.5 w-3.5 text-[#10B981]" />
          <span className="whitespace-nowrap">{toast}</span>
        </div>
      )}
    </div>
  );
}
