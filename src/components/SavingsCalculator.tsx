import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  formatSavingsMarkdown,
  PAID_SUBSCRIPTIONS,
  SAVINGS_BUNDLES,
  type PaidSubscription,
  type ResolvedSwap,
} from '../data/paidSubscriptions';
import type { FreeTool } from '../data/tools';
import { downloadSavingsCardPng } from '../utils/shareCard';
import { copyToClipboard } from '../utils/storage';
import type { SavingsSelectionEntry } from '../utils/urlState';
import { CatchIcon, getCatchBadgeClasses } from './ToolCard';

interface SavingsCalculatorProps {
  tools: FreeTool[];
  selections: Record<string, SavingsSelectionEntry>;
  onToggleSubscription: (sub: PaidSubscription) => void;
  onChangeSwapTool: (subId: string, freeToolId: string) => void;
  onChangePrice: (subId: string, price: number | undefined) => void;
  onApplyBundle: (subIds: string[], bundleName: string) => void;
  onClearAll: () => void;
  onInspectTool: (tool: FreeTool) => void;
  shareUrl: string;
  onNotify: (message: string) => void;
}

export function SavingsCalculator({
  tools,
  selections,
  onToggleSubscription,
  onChangeSwapTool,
  onChangePrice,
  onApplyBundle,
  onClearAll,
  onInspectTool,
  shareUrl,
  onNotify,
}: SavingsCalculatorProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const toolsById = useMemo(() => {
    const map = new Map<string, FreeTool>();
    for (const tool of tools) map.set(tool.id, tool);
    return map;
  }, [tools]);

  const activeSwaps = useMemo<ResolvedSwap[]>(() => {
    const list: ResolvedSwap[] = [];
    for (const sub of PAID_SUBSCRIPTIONS) {
      const entry = selections[sub.id];
      if (!entry) continue;
      const freeTool =
        toolsById.get(entry.freeToolId) ||
        toolsById.get(sub.defaultFreeToolId) ||
        tools[0];
      if (!freeTool) continue;
      const price =
        entry.customPrice !== undefined && Number.isFinite(entry.customPrice)
          ? Math.max(0, entry.customPrice)
          : sub.monthlyPrice;
      list.push({
        subscription: sub,
        monthlyPrice: price,
        freeTool,
      });
    }
    return list;
  }, [selections, tools, toolsById]);

  const monthlySaved = useMemo(
    () => activeSwaps.reduce((sum, s) => sum + s.monthlyPrice, 0),
    [activeSwaps]
  );
  const annualSaved = monthlySaved * 12;

  const readiness = useMemo(() => {
    const cardRequired = activeSwaps.filter(
      (s) => s.freeTool.catchType === 'Card Required'
    );
    const watermarked = activeSwaps.filter(
      (s) => !s.freeTool.constraints.includes('No Watermark')
    );
    const nonCommercial = activeSwaps.filter(
      (s) => !s.freeTool.constraints.includes('Commercial Use OK')
    );
    return {
      cardRequired,
      watermarked,
      nonCommercial,
      noCcCount: activeSwaps.length - cardRequired.length,
      noWatermarkCount: activeSwaps.length - watermarked.length,
      commercialCount: activeSwaps.length - nonCommercial.length,
    };
  }, [activeSwaps]);

  const handleCopy = async (key: string, text: string, msg: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      onNotify(msg);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 2200);
    } else {
      onNotify('Copy failed — please copy manually.');
    }
  };

  const handleDownloadPng = () => {
    if (activeSwaps.length === 0) {
      onNotify('Select at least one subscription first.');
      return;
    }
    downloadSavingsCardPng(activeSwaps, monthlySaved, readiness);
    onNotify('Downloaded freewai-savings-receipt.png');
  };

  const activeBundleId = useMemo(() => {
    const selectedIds = Object.keys(selections);
    const match = SAVINGS_BUNDLES.find(
      (b) =>
        b.subscriptionIds.length === selectedIds.length &&
        b.subscriptionIds.every((id) => Boolean(selections[id]))
    );
    return match?.id || null;
  }, [selections]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-[#F4F4F5] sm:text-3xl">
            Ditch Paid AI Subscriptions
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-[#A1A1AA]">
            Toggle the subscriptions you pay for today, pick your preferred $0
            replacement with honest trade-offs, and export your savings receipt
            or shareable link.
          </p>
        </div>

        <button
          id="savings-clear-all-btn"
          type="button"
          onClick={onClearAll}
          disabled={activeSwaps.length === 0}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#1F1F23] bg-[#111113] px-3 py-2 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-[#2E2E35] hover:text-[#F4F4F5] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Clear all</span>
        </button>
      </div>

      {/* Quick-Select Bundles */}
      <div
        role="group"
        aria-label="Quick-select subscription bundles"
        className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
      >
        {SAVINGS_BUNDLES.map((bundle) => {
          const bundleMonthly = bundle.subscriptionIds.reduce((sum, id) => {
            const sub = PAID_SUBSCRIPTIONS.find((s) => s.id === id);
            return sum + (sub?.monthlyPrice || 0);
          }, 0);
          const isActive = activeBundleId === bundle.id;

          return (
            <button
              key={bundle.id}
              id={`savings-bundle-${bundle.id}`}
              type="button"
              onClick={() => onApplyBundle(bundle.subscriptionIds, bundle.name)}
              className={`flex flex-col items-start gap-1.5 rounded-xl border p-3.5 text-left transition-colors ${
                isActive
                  ? 'border-[#10B981] bg-emerald-500/8'
                  : 'border-[#1F1F23] bg-[#111113] hover:border-[#2E2E35] hover:bg-[#141417]'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#F4F4F5]">
                  {bundle.name}
                </span>
                <span className="font-mono text-xs font-medium tabular-nums text-[#34D399]">
                  ${bundleMonthly}/mo
                </span>
              </div>
              <p className="text-xs leading-snug text-[#71717A]">
                {bundle.description}
              </p>
            </button>
          );
        })}
      </div>

      {/* Main 12-Col Workbench */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: 16 Subscriptions */}
        <div className="min-w-0 lg:col-span-7">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {PAID_SUBSCRIPTIONS.map((sub) => {
              const entry = selections[sub.id];
              const isSelected = Boolean(entry);
              const currentPrice =
                entry?.customPrice !== undefined
                  ? entry.customPrice
                  : sub.monthlyPrice;
              const selectedFreeId = entry?.freeToolId || sub.defaultFreeToolId;
              const selectedFreeTool =
                toolsById.get(selectedFreeId) ||
                toolsById.get(sub.defaultFreeToolId);
              const swapOptions = sub.freeToolIds
                .map((id) => toolsById.get(id))
                .filter((t): t is FreeTool => Boolean(t));

              return (
                <div
                  key={sub.id}
                  id={`sub-card-${sub.id}`}
                  className={`flex min-w-0 flex-col rounded-xl border p-3.5 transition-colors ${
                    isSelected
                      ? 'border-emerald-500/45 bg-[#111113]'
                      : 'border-[#1F1F23] bg-[#111113]/70 hover:border-[#2E2E35]'
                  }`}
                >
                  {/* Toggle row */}
                  <button
                    id={`sub-toggle-${sub.id}`}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onToggleSubscription(sub)}
                    className="flex w-full items-start justify-between gap-2 text-left"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span
                        className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors ${
                          isSelected
                            ? 'border-[#10B981] bg-[#10B981] text-[#052E16]'
                            : 'border-[#3F3F46] bg-[#0A0A0B]'
                        }`}
                      >
                        {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[#F4F4F5]">
                          {sub.name}
                        </div>
                        <div className="text-[11px] text-[#71717A]">
                          {sub.planLabel} · {sub.category}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 font-mono text-xs font-medium tabular-nums ${
                        isSelected ? 'text-[#FBBF24] line-through' : 'text-[#A1A1AA]'
                      }`}
                    >
                      ${currentPrice}/mo
                    </span>
                  </button>

                  <p className="mt-2 text-xs leading-relaxed text-[#A1A1AA]">
                    {sub.summary}
                  </p>

                  {/* Active swap controls */}
                  {isSelected && (
                    <div className="mt-3 space-y-2.5 border-t border-[#1F1F23] pt-3">
                      <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                        <div className="flex shrink-0 items-center gap-1 rounded-lg border border-[#1F1F23] bg-[#0A0A0B] px-2 py-1.5 sm:w-24">
                          <span className="font-mono text-xs text-[#71717A]">$</span>
                          <input
                            id={`sub-price-${sub.id}`}
                            type="number"
                            min={0}
                            max={9999}
                            step={1}
                            aria-label={`${sub.name} monthly price`}
                            value={currentPrice}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw === '') {
                                onChangePrice(sub.id, 0);
                                return;
                              }
                              const n = Number(raw);
                              if (Number.isFinite(n) && n >= 0 && n <= 9999) {
                                onChangePrice(sub.id, Math.round(n));
                              }
                            }}
                            className="w-full min-w-0 bg-transparent font-mono text-xs font-medium tabular-nums text-[#F4F4F5] focus:outline-none"
                          />
                          <span className="font-mono text-[10px] text-[#71717A]">
                            /mo
                          </span>
                        </div>

                        <select
                          id={`sub-swap-${sub.id}`}
                          aria-label={`Free replacement for ${sub.name}`}
                          value={selectedFreeTool?.id || selectedFreeId}
                          onChange={(e) =>
                            onChangeSwapTool(sub.id, e.target.value)
                          }
                          className="w-full min-w-0 max-w-full flex-1 rounded-lg border border-[#1F1F23] bg-[#0A0A0B] px-2.5 py-1.5 text-xs font-medium text-[#34D399] transition-colors hover:border-[#2E2E35] focus:border-[#10B981] focus:outline-none"
                        >
                          {swapOptions.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              → {opt.name} ($0)
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-start justify-between gap-2 rounded-md border border-[#1F1F23] bg-[#0A0A0B] px-2.5 py-1.5">
                        <p className="text-[11px] leading-snug text-[#A1A1AA]">
                          <span className="font-medium text-[#FBBF24]">
                            Trade-off:{' '}
                          </span>
                          {sub.tradeOffNote}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Sticky Annual Savings Receipt */}
        <aside className="min-w-0 lg:col-span-5">
          <div className="space-y-4 rounded-xl border border-[#1F1F23] bg-[#111113] p-5 lg:sticky lg:top-24">
            {/* Hero Numbers */}
            <div className="border-b border-[#1F1F23] pb-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                  Annual Savings Receipt
                </span>
                <span className="rounded border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums text-[#34D399]">
                  {activeSwaps.length}{' '}
                  {activeSwaps.length === 1 ? 'swap' : 'swaps'}
                </span>
              </div>

              <div
                id="savings-annual-total"
                className="mt-1.5 font-mono text-4xl font-semibold tabular-nums tracking-tight text-[#10B981]"
              >
                ${annualSaved.toLocaleString('en-US')}
                <span className="ml-1.5 text-sm font-normal text-[#71717A]">
                  / yr saved
                </span>
              </div>
              <div
                id="savings-monthly-total"
                className="mt-0.5 font-mono text-xs tabular-nums text-[#A1A1AA]"
              >
                ${monthlySaved.toFixed(0)}/mo reclaimed · drops bill to $0.00/mo
              </div>

              {/* Before -> After bar */}
              <div className="mt-3 space-y-1.5">
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#1F1F23]">
                  <div
                    className="h-full rounded-full bg-[#10B981] transition-all duration-300"
                    style={{ width: monthlySaved > 0 ? '100%' : '0%' }}
                  />
                </div>
                <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                  <span className="text-[#FBBF24]">
                    Before: ${monthlySaved.toFixed(0)}/mo
                  </span>
                  <span className="text-[#34D399]">After: $0.00/mo</span>
                </div>
              </div>
            </div>

            {/* Itemized Swaps */}
            {activeSwaps.length > 0 ? (
              <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                {activeSwaps.map((swap) => (
                  <div
                    key={swap.subscription.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-[#1F1F23] bg-[#0A0A0B] p-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[#71717A] line-through">
                          {swap.subscription.name}
                        </span>
                        <span className="font-mono text-[#71717A]">→</span>
                        <span className="font-medium text-[#F4F4F5]">
                          {swap.freeTool.name}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate font-mono text-[11px] text-[#10B981]">
                          {swap.freeTool.freeTierSpec}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] ${getCatchBadgeClasses(swap.freeTool.catchType)}`}
                        >
                          <CatchIcon catchType={swap.freeTool.catchType} />
                          {swap.freeTool.catchType}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className="font-mono text-[11px] font-medium tabular-nums text-[#34D399]">
                        -${swap.monthlyPrice}/mo
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onInspectTool(swap.freeTool)}
                          className="rounded border border-[#1F1F23] bg-[#161619] px-1.5 py-0.5 text-[10px] font-medium text-[#D4D4D8] transition-colors hover:border-[#2E2E35]"
                        >
                          Inspect
                        </button>
                        <a
                          href={swap.freeTool.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${swap.freeTool.name}`}
                          className="rounded border border-[#1F1F23] bg-[#161619] p-0.5 text-[#A1A1AA] transition-colors hover:text-white"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-[#27272A] bg-[#0A0A0B] px-4 py-8 text-center">
                <p className="text-xs text-[#A1A1AA]">
                  Pick a bundle above or check subscriptions on the left to
                  calculate your savings.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onApplyBundle(
                      SAVINGS_BUNDLES[1].subscriptionIds,
                      SAVINGS_BUNDLES[1].name
                    )
                  }
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#1F1F23] bg-[#161619] px-3 py-1.5 text-xs font-medium text-[#34D399] transition-colors hover:border-emerald-500/40"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Try Solo Builder bundle</span>
                </button>
              </div>
            )}

            {/* Readiness check */}
            {activeSwaps.length > 0 && (
              <div className="space-y-1.5 rounded-lg border border-[#1F1F23] bg-[#0A0A0B] p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#A1A1AA]">No credit card</span>
                  <span
                    className={`font-mono font-medium tabular-nums ${
                      readiness.cardRequired.length === 0
                        ? 'text-[#34D399]'
                        : 'text-[#FBBF24]'
                    }`}
                  >
                    {readiness.noCcCount}/{activeSwaps.length} Clear
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#A1A1AA]">No watermark</span>
                  <span
                    className={`font-mono font-medium tabular-nums ${
                      readiness.watermarked.length === 0
                        ? 'text-[#34D399]'
                        : 'text-[#FBBF24]'
                    }`}
                  >
                    {readiness.noWatermarkCount}/{activeSwaps.length} Clean
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#A1A1AA]">Commercial use</span>
                  <span
                    className={`font-mono font-medium tabular-nums ${
                      readiness.nonCommercial.length === 0
                        ? 'text-[#34D399]'
                        : 'text-[#FBBF24]'
                    }`}
                  >
                    {readiness.commercialCount}/{activeSwaps.length} OK
                  </span>
                </div>
                {(readiness.watermarked.length > 0 ||
                  readiness.nonCommercial.length > 0 ||
                  readiness.cardRequired.length > 0) && (
                  <p className="border-t border-[#1F1F23] pt-2 font-mono text-[11px] text-[#FBBF24]">
                    {readiness.watermarked.length > 0 &&
                      `${readiness.watermarked.length} ${readiness.watermarked.length === 1 ? 'tool' : 'tools'} with watermark/badge. `}
                    {readiness.nonCommercial.length > 0 &&
                      `${readiness.nonCommercial.length} ${readiness.nonCommercial.length === 1 ? 'tool' : 'tools'} non-commercial. `}
                    {readiness.cardRequired.length > 0 &&
                      `${readiness.cardRequired.length} ${readiness.cardRequired.length === 1 ? 'tool' : 'tools'} need a card.`}
                  </p>
                )}
              </div>
            )}

            {/* Share & Export buttons */}
            <div className="space-y-2">
              <button
                id="download-savings-png-btn"
                type="button"
                onClick={handleDownloadPng}
                disabled={activeSwaps.length === 0}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#10B981] px-4 py-2.5 text-sm font-semibold text-[#052E16] transition-colors hover:bg-[#34D399] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Download className="h-4 w-4" />
                <span>Download Receipt PNG</span>
              </button>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  id="copy-savings-link-btn"
                  type="button"
                  onClick={() =>
                    handleCopy(
                      'link',
                      shareUrl,
                      'Copied shareable savings URL!'
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#1F1F23] bg-[#161619] px-3 py-2 text-xs font-medium text-[#D4D4D8] transition-colors hover:border-[#2E2E35] hover:text-white"
                >
                  {copiedKey === 'link' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#10B981]" />
                      <span className="text-[#34D399]">Link Copied!</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="h-3.5 w-3.5" />
                      <span>Copy Shareable Link</span>
                    </>
                  )}
                </button>

                <button
                  id="copy-savings-md-btn"
                  type="button"
                  disabled={activeSwaps.length === 0}
                  onClick={() =>
                    handleCopy(
                      'md',
                      formatSavingsMarkdown(activeSwaps, monthlySaved, shareUrl),
                      'Copied savings breakdown (Markdown)!'
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#1F1F23] bg-[#161619] px-3 py-2 text-xs font-medium text-[#D4D4D8] transition-colors hover:border-[#2E2E35] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {copiedKey === 'md' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#10B981]" />
                      <span className="text-[#34D399]">Copied .md!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Breakdown (.md)</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
