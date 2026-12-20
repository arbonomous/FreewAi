import { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Gamepad2,
  Globe,
  ImageDown,
  Link2,
  Palette,
  Shield,
  Video,
} from 'lucide-react';
import {
  formatToolkitExport,
  TOOLKIT_PRESETS,
  type FreeTool,
  type PresetIconKey,
} from '../data/tools';
import { downloadToolkitCardPng } from '../utils/shareCard';
import { copyToClipboard } from '../utils/storage';
import { CatchIcon, getCatchBadgeClasses } from './ToolCard';

interface StackBuilderProps {
  tools: FreeTool[];
  activePresetId: string;
  overridesForPreset: Record<string, string>;
  shareUrl: string;
  onSelectPreset: (presetId: string) => void;
  onChangeStepTool: (stepId: string, toolId: string) => void;
  onInspectTool: (tool: FreeTool) => void;
  onNotify: (message: string) => void;
}

function PresetIcon({ iconKey }: { iconKey: PresetIconKey }) {
  switch (iconKey) {
    case 'palette':
      return <Palette className="h-4 w-4" />;
    case 'video':
      return <Video className="h-4 w-4" />;
    case 'book':
      return <BookOpen className="h-4 w-4" />;
    case 'gamepad':
      return <Gamepad2 className="h-4 w-4" />;
    case 'globe':
      return <Globe className="h-4 w-4" />;
    case 'shield':
      return <Shield className="h-4 w-4" />;
  }
}

export function StackBuilder({
  tools,
  activePresetId,
  overridesForPreset,
  shareUrl,
  onSelectPreset,
  onChangeStepTool,
  onInspectTool,
  onNotify,
}: StackBuilderProps) {
  const [copiedKey, setCopiedKey] = useState<'spec' | 'link' | null>(null);
  const [showSpecPreview, setShowSpecPreview] = useState(false);

  const activePreset =
    TOOLKIT_PRESETS.find((p) => p.id === activePresetId) || TOOLKIT_PRESETS[0];

  const toolsById = useMemo(() => {
    const map = new Map<string, FreeTool>();
    for (const tool of tools) map.set(tool.id, tool);
    return map;
  }, [tools]);

  const stepOptions = useMemo(() => {
    const map: Record<string, FreeTool[]> = {};
    for (const step of activePreset.steps) {
      const roleMatches = tools.filter((t) =>
        t.toolkitRoles.includes(step.roleKey)
      );
      if (roleMatches.length >= 3) {
        map[step.id] = roleMatches;
      } else {
        const seen = new Set(roleMatches.map((t) => t.id));
        const fallback = tools.filter(
          (t) => t.category === step.fallbackCategory && !seen.has(t.id)
        );
        const combined = [...roleMatches, ...fallback];
        map[step.id] = combined.length > 0 ? combined : tools;
      }
    }
    return map;
  }, [activePreset, tools]);

  const resolvedSelection = useMemo(() => {
    const result: Record<string, FreeTool> = {};
    for (const step of activePreset.steps) {
      const chosenId = overridesForPreset[step.id] || step.defaultToolId;
      result[step.id] =
        toolsById.get(chosenId) ||
        toolsById.get(step.defaultToolId) ||
        stepOptions[step.id][0] ||
        tools[0];
    }
    return result;
  }, [activePreset, overridesForPreset, stepOptions, tools, toolsById]);

  const isCustom = Object.keys(overridesForPreset).length > 0;
  const totalSteps = activePreset.steps.length;

  const exportMarkdown = useMemo(
    () => formatToolkitExport(activePreset, resolvedSelection),
    [activePreset, resolvedSelection]
  );

  const readiness = useMemo(() => {
    const picked = activePreset.steps.map((s) => resolvedSelection[s.id]);
    const cardRequired = picked.filter((t) => t.catchType === 'Card Required');
    const watermarked = picked.filter(
      (t) => !t.constraints.includes('No Watermark')
    );
    const nonCommercial = picked.filter(
      (t) => !t.constraints.includes('Commercial Use OK')
    );
    return { cardRequired, watermarked, nonCommercial };
  }, [activePreset, resolvedSelection]);

  const isCursorRules = activePreset.exportMode === 'cursorrules';

  const handleCopySpec = async () => {
    const ok = await copyToClipboard(exportMarkdown);
    if (ok) {
      setCopiedKey('spec');
      onNotify(
        isCursorRules
          ? 'Copied complete stack spec (.cursorrules)'
          : `Copied ${activePreset.name} $0 checklist`
      );
      window.setTimeout(() => setCopiedKey(null), 2200);
    } else {
      onNotify('Copy failed — open the preview and copy manually.');
    }
  };

  const handleCopyLink = async () => {
    const ok = await copyToClipboard(shareUrl);
    if (ok) {
      setCopiedKey('link');
      onNotify('Copied shareable toolkit link!');
      window.setTimeout(() => setCopiedKey(null), 2200);
    } else {
      onNotify('Copy failed — copy the URL from your address bar.');
    }
  };

  const handleDownloadSpec = () => {
    const filename = isCursorRules
      ? '.cursorrules'
      : `freewai-${activePreset.id}-toolkit.md`;
    const blob = new Blob([exportMarkdown], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify(`Downloaded ${filename}`);
  };

  const handleDownloadCardPng = () => {
    downloadToolkitCardPng(activePreset, resolvedSelection);
    onNotify(`Downloaded freewai-${activePreset.id}-card.png`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-[#F4F4F5] sm:text-3xl">
          Zero-Dollar Toolkit Builder
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[#A1A1AA]">
          Pick a goal—from launching a brand or YouTube channel to building an AI
          app—swap free tools for each step, and export a ready-to-use{' '}
          <span className="text-[#E4E4E7]">$0.00/mo checklist</span> (or{' '}
          <code className="font-mono text-xs text-[#E4E4E7]">.cursorrules</code>{' '}
          for coding workflows).
        </p>
      </div>

      {/* 6 Dynamic Presets */}
      <div
        role="group"
        aria-label="Toolkit presets"
        className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3"
      >
        {TOOLKIT_PRESETS.map((preset) => {
          const isSelected = activePreset.id === preset.id;
          return (
            <button
              key={preset.id}
              id={`stack-preset-${preset.id}`}
              type="button"
              onClick={() => onSelectPreset(preset.id)}
              className={`flex flex-col items-start gap-2 rounded-xl border p-3.5 text-left transition-colors ${
                isSelected
                  ? 'border-[#10B981] bg-emerald-500/8'
                  : 'border-[#1F1F23] bg-[#111113] hover:border-[#2E2E35] hover:bg-[#141417]'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-md border ${
                      isSelected
                        ? 'border-emerald-500/30 bg-emerald-500/15 text-[#34D399]'
                        : 'border-[#1F1F23] bg-[#161619] text-[#A1A1AA]'
                    }`}
                  >
                    <PresetIcon iconKey={preset.iconKey} />
                  </span>
                  <span className="rounded border border-[#1F1F23] bg-[#161619] px-1.5 py-0.5 text-[10px] font-medium text-[#A1A1AA]">
                    {preset.audienceTag}
                  </span>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-[#34D399]">
                  {preset.steps.length} steps · $0
                </span>
              </div>
              <div className="space-y-1">
                <div className="text-sm font-semibold text-[#F4F4F5]">
                  {preset.name}
                </div>
                <p className="line-clamp-2 text-xs leading-relaxed text-[#71717A]">
                  {preset.summary}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main 12-col Workbench */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Dynamic Steps */}
        <div className="relative min-w-0 space-y-3 lg:col-span-7">
          {activePreset.steps.map((step, index) => {
            const tool = resolvedSelection[step.id];
            const options = stepOptions[step.id];
            const selectId = `layer-select-${step.id}`;

            return (
              <div
                key={`${activePreset.id}-${step.id}`}
                className="relative flex min-w-0 gap-3 sm:gap-4"
              >
                {/* Vertical index rail */}
                <div className="flex shrink-0 flex-col items-center">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#1F1F23] bg-[#111113] font-mono text-[11px] font-semibold tabular-nums text-[#10B981]">
                    0{index + 1}
                  </span>
                  {index < totalSteps - 1 && (
                    <span className="mt-1 w-px flex-1 bg-[#1F1F23]" />
                  )}
                </div>

                {/* Step Selector Card */}
                <div className="min-w-0 flex-1 rounded-xl border border-[#1F1F23] bg-[#111113] p-4">
                  <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          htmlFor={selectId}
                          className="text-sm font-semibold text-[#F4F4F5]"
                        >
                          {step.label}
                        </label>
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${getCatchBadgeClasses(tool.catchType)}`}
                        >
                          <CatchIcon catchType={tool.catchType} />
                          {tool.catchType}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#71717A]">
                        {step.description}
                      </p>
                    </div>

                    <select
                      id={selectId}
                      value={tool.id}
                      onChange={(e) => onChangeStepTool(step.id, e.target.value)}
                      className="w-full min-w-0 max-w-full rounded-lg border border-[#1F1F23] bg-[#0A0A0B] px-3 py-2 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-[#2E2E35] focus:border-[#10B981] focus:outline-none sm:w-56 sm:shrink-0"
                    >
                      {options.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.name} ({opt.catchType})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Selected tool spec readout */}
                  <div className="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1F1F23] bg-[#0A0A0B] px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-mono text-xs font-medium tabular-nums text-[#10B981]">
                        {tool.freeTierSpec}
                      </div>
                      <div className="truncate text-[11px] text-[#71717A]">
                        {tool.catchDetail}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onInspectTool(tool)}
                        className="rounded border border-[#1F1F23] bg-[#161619] px-2 py-1 text-[11px] font-medium text-[#D4D4D8] transition-colors hover:border-[#2E2E35] hover:text-white"
                      >
                        Inspect
                      </button>
                      <a
                        href={tool.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${tool.name}`}
                        className="rounded border border-[#1F1F23] bg-[#161619] p-1 text-[#A1A1AA] transition-colors hover:border-[#2E2E35] hover:text-white"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right: Sticky $0.00/mo Cost Ledger & Exports */}
        <aside className="min-w-0 lg:col-span-5">
          <div className="space-y-4 rounded-xl border border-[#1F1F23] bg-[#111113] p-5 lg:sticky lg:top-24">
            <div className="flex items-start justify-between gap-3 border-b border-[#1F1F23] pb-4">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                  Total Monthly Cost
                </div>
                <div
                  id="stack-total-cost"
                  className="mt-1 font-mono text-3xl font-semibold tabular-nums tracking-tight text-[#10B981]"
                >
                  $0.00
                  <span className="ml-1 text-sm font-normal text-[#71717A]">
                    / mo
                  </span>
                </div>
              </div>
              <span className="rounded-md border border-[#1F1F23] bg-[#161619] px-2.5 py-1 text-[11px] font-medium text-[#A1A1AA]">
                {isCustom ? 'Customized' : activePreset.audienceTag}
              </span>
            </div>

            {/* Itemized ledger */}
            <div className="space-y-2.5">
              {activePreset.steps.map((step) => {
                const tool = resolvedSelection[step.id];
                return (
                  <div
                    key={step.id}
                    className="flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
                        {step.label}
                      </span>
                      <div className="truncate font-medium text-[#F4F4F5]">
                        {tool.name}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono tabular-nums text-[#34D399]">
                      $0.00
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Universal Readiness Check */}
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
                  {totalSteps - readiness.cardRequired.length}/{totalSteps} Clear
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
                  {totalSteps - readiness.watermarked.length}/{totalSteps} Clean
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
                  {totalSteps - readiness.nonCommercial.length}/{totalSteps} OK
                </span>
              </div>

              {(readiness.cardRequired.length > 0 ||
                readiness.watermarked.length > 0 ||
                readiness.nonCommercial.length > 0) && (
                <div className="space-y-1 border-t border-[#1F1F23] pt-2 font-mono text-[11px] text-[#FBBF24]">
                  {readiness.cardRequired.length > 0 && (
                    <p>
                      Card check: {readiness.cardRequired.map((t) => t.name).join(', ')} (
                      {readiness.cardRequired.length}{' '}
                      {readiness.cardRequired.length === 1 ? 'tool' : 'tools'})
                    </p>
                  )}
                  {readiness.watermarked.length > 0 && (
                    <p>
                      Watermark/badge: {readiness.watermarked.map((t) => t.name).join(', ')}
                    </p>
                  )}
                  {readiness.nonCommercial.length > 0 && (
                    <p>
                      Non-commercial: {readiness.nonCommercial.map((t) => t.name).join(', ')}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Export & Share buttons */}
            <div className="space-y-2">
              <button
                id="copy-stack-spec-btn"
                type="button"
                onClick={handleCopySpec}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#10B981] px-4 py-2.5 text-sm font-semibold text-[#052E16] transition-colors hover:bg-[#34D399]"
              >
                {copiedKey === 'spec' ? (
                  <>
                    <Check className="h-4 w-4 stroke-[2.5]" />
                    <span>
                      {isCursorRules
                        ? 'Copied .cursorrules Checklist!'
                        : 'Copied Toolkit Checklist!'}
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>
                      {isCursorRules
                        ? 'Copy Complete Stack Spec'
                        : 'Copy Toolkit Checklist'}
                    </span>
                  </>
                )}
              </button>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  id="copy-toolkit-link-btn"
                  type="button"
                  onClick={handleCopyLink}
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
                      <span>Copy Share Link</span>
                    </>
                  )}
                </button>

                <button
                  id="download-toolkit-png-btn"
                  type="button"
                  onClick={handleDownloadCardPng}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#1F1F23] bg-[#161619] px-3 py-2 text-xs font-medium text-[#D4D4D8] transition-colors hover:border-[#2E2E35] hover:text-white"
                >
                  <ImageDown className="h-3.5 w-3.5" />
                  <span>Download Card PNG</span>
                </button>
              </div>

              <button
                id="download-stack-spec-btn"
                type="button"
                onClick={handleDownloadSpec}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#1F1F23] bg-[#161619] px-4 py-2 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-[#2E2E35] hover:text-white"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {isCursorRules
                    ? 'Download .cursorrules'
                    : 'Download Checklist (.md)'}
                </span>
              </button>
            </div>

            {/* Collapsible preview */}
            <div>
              <button
                type="button"
                onClick={() => setShowSpecPreview((prev) => !prev)}
                className="inline-flex items-center gap-1 font-mono text-[11px] text-[#71717A] transition-colors hover:text-[#A1A1AA]"
              >
                {showSpecPreview ? (
                  <>
                    <ChevronUp className="h-3 w-3" />
                    <span>Hide exported preview</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3 w-3" />
                    <span>
                      {isCursorRules
                        ? 'Preview .cursorrules output'
                        : 'Preview checklist Markdown'}
                    </span>
                  </>
                )}
              </button>

              {showSpecPreview && (
                <pre className="mt-2 max-h-64 overflow-auto rounded-lg border border-[#1F1F23] bg-[#0A0A0B] p-3 font-mono text-[11px] leading-relaxed text-[#A1A1AA]">
                  {exportMarkdown}
                </pre>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
