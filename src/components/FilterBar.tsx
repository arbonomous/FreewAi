import { useEffect, useRef } from 'react';
import { ArrowUpDown, Link2, RotateCcw, Search, X } from 'lucide-react';
import {
  ALL_CATEGORIES,
  ALL_CONSTRAINTS,
  type ConstraintBadge,
  type SortOption,
  type ToolCategory,
} from '../data/tools';

interface FilterBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedCategory: 'All' | ToolCategory;
  onCategoryChange: (category: 'All' | ToolCategory) => void;
  selectedConstraints: ConstraintBadge[];
  onToggleConstraint: (constraint: ConstraintBadge) => void;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  categoryCounts: Record<'All' | ToolCategory, number>;
  resultCount: number;
  totalCount: number;
  onResetFilters: () => void;
  onShareView: () => void;
}

export function FilterBar({
  searchQuery,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  selectedConstraints,
  onToggleConstraint,
  sortBy,
  onSortChange,
  categoryCounts,
  resultCount,
  totalCount,
  onResetFilters,
  onShareView,
}: FilterBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedCategory !== 'All' ||
    selectedConstraints.length > 0 ||
    sortBy !== 'popular';

  return (
    <section
      aria-label="Filter free AI tools"
      className="space-y-3 rounded-xl border border-[#1F1F23] bg-[#111113] p-3 sm:p-4"
    >
      {/* Top row: Search + Sort */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
          <input
            ref={inputRef}
            id="tool-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && searchQuery) {
                e.stopPropagation();
                onSearchChange('');
              }
            }}
            placeholder="Search tools, tasks, or paid apps to replace (e.g. Midjourney, video, logo, Figma)..."
            aria-label="Search free AI tools"
            className="w-full rounded-lg border border-[#1F1F23] bg-[#0A0A0B] py-2 pl-9 pr-14 text-sm text-[#F4F4F5] placeholder-[#71717A] transition-colors focus:border-[#10B981] focus:outline-none"
          />
          {searchQuery ? (
            <button
              id="clear-search-btn"
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#71717A] transition-colors hover:bg-[#1F1F23] hover:text-[#F4F4F5]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-[#1F1F23] bg-[#161619] px-1.5 py-0.5 font-mono text-[11px] text-[#71717A] sm:inline-block">
              /
            </kbd>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="relative flex-1 sm:flex-initial">
            <ArrowUpDown className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
            <select
              id="sort-tools-select"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              aria-label="Sort tools"
              className="w-full appearance-none rounded-lg border border-[#1F1F23] bg-[#0A0A0B] py-2 pl-8 pr-8 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-[#2E2E35] focus:border-[#10B981] focus:outline-none sm:text-sm"
            >
              <option value="popular">Most Popular</option>
              <option value="verified">Recently Verified</option>
              <option value="quota">Most Generous Quota</option>
            </select>
          </div>
        </div>
      </div>

      {/* Category pills */}
      <div className="no-scrollbar -mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5 lg:flex-wrap lg:overflow-visible">
        {(['All', ...ALL_CATEGORIES] as const).map((cat) => {
          const isActive = selectedCategory === cat;
          const slug = cat.toLowerCase().replace(/[^a-z0-9]+/g, '-');
          return (
            <button
              key={cat}
              id={`category-filter-${slug}`}
              type="button"
              onClick={() => onCategoryChange(cat)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-[#34D399]'
                  : 'border-[#1F1F23] bg-[#0A0A0B] text-[#A1A1AA] hover:border-[#2E2E35] hover:text-[#F4F4F5]'
              }`}
            >
              <span>{cat}</span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  isActive ? 'text-[#10B981]' : 'text-[#71717A]'
                }`}
              >
                {categoryCounts[cat]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Constraint toggles + Count + Share View */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1F1F23] pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
            Filters:
          </span>
          {ALL_CONSTRAINTS.map((constraint) => {
            const active = selectedConstraints.includes(constraint);
            const slug = constraint.toLowerCase().replace(/[^a-z0-9]+/g, '-');
            return (
              <button
                key={constraint}
                id={`constraint-filter-${slug}`}
                type="button"
                aria-pressed={active}
                onClick={() => onToggleConstraint(constraint)}
                className={`rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[#10B981] bg-emerald-500/15 text-[#34D399]'
                    : 'border-[#1F1F23] bg-[#161619] text-[#A1A1AA] hover:border-[#2E2E35] hover:text-[#F4F4F5]'
                }`}
              >
                {constraint}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span
            id="directory-result-count"
            className="font-mono tabular-nums text-[#71717A]"
          >
            Showing <strong className="text-[#F4F4F5]">{resultCount}</strong> of{' '}
            {totalCount}
          </span>
          {hasActiveFilters && (
            <>
              <button
                id="share-filter-link-btn"
                type="button"
                onClick={onShareView}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-[#A1A1AA] transition-colors hover:bg-[#1F1F23] hover:text-[#F4F4F5]"
              >
                <Link2 className="h-3 w-3" />
                <span>Share view</span>
              </button>
              <button
                id="reset-filters-btn"
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-[#10B981] transition-colors hover:bg-emerald-500/10"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
