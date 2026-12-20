import { useEffect, useState, type FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import {
  ALL_CATEGORIES,
  inferAudienceMode,
  inferToolkitRoles,
  type CatchType,
  type ConstraintBadge,
  type FreeTool,
  type ToolCategory,
} from '../data/tools';

interface SubmitModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (tool: FreeTool) => void;
}

interface ToggleRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  warn?: boolean;
}

function ToggleRow({
  id,
  label,
  description,
  checked,
  onChange,
  warn,
}: ToggleRowProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
        checked
          ? warn
            ? 'border-amber-500/40 bg-amber-500/10'
            : 'border-emerald-500/40 bg-emerald-500/10'
          : 'border-[#1F1F23] bg-[#0A0A0B] hover:border-[#2E2E35]'
      }`}
    >
      <div>
        <div className="text-xs font-medium text-[#F4F4F5]">{label}</div>
        <div className="text-[11px] text-[#71717A]">{description}</div>
      </div>
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
          checked
            ? warn
              ? 'bg-[#F59E0B]'
              : 'bg-[#10B981]'
            : 'bg-[#27272A]'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full bg-[#0A0A0B] transition-transform ${
            checked ? 'translate-x-4.5' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  );
}

export function SubmitModal({ isOpen, onClose, onSubmit }: SubmitModalProps) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState<ToolCategory>('UI & Design');
  const [freeTierSpec, setFreeTierSpec] = useState('');
  const [freeAlternativeTo, setFreeAlternativeTo] = useState('');
  const [tagline, setTagline] = useState('');
  const [cardRequired, setCardRequired] = useState(false);
  const [addsWatermark, setAddsWatermark] = useState(false);
  const [commercialOk, setCommercialOk] = useState(true);
  const [worksInBrowser, setWorksInBrowser] = useState(true);
  const [dailyCredits, setDailyCredits] = useState(false);
  const [openSourceLocal, setOpenSourceLocal] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  if (!isOpen) return null;

  const resetForm = () => {
    setName('');
    setUrl('');
    setCategory('UI & Design');
    setFreeTierSpec('');
    setFreeAlternativeTo('');
    setTagline('');
    setCardRequired(false);
    setAddsWatermark(false);
    setCommercialOk(true);
    setWorksInBrowser(true);
    setDailyCredits(false);
    setOpenSourceLocal(false);
    setError(null);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedLimits = freeTierSpec.trim();
    let trimmedUrl = url.trim();

    if (!trimmedName) {
      setError('Enter the tool name.');
      return;
    }
    if (!trimmedUrl) {
      setError('Enter the official tool URL.');
      return;
    }
    if (!/^https?:\/\//i.test(trimmedUrl)) {
      trimmedUrl = `https://${trimmedUrl}`;
    }
    try {
      const parsed = new URL(trimmedUrl);
      if (!parsed.hostname.includes('.')) {
        setError('Enter a valid URL (e.g. https://example.com).');
        return;
      }
    } catch {
      setError('Enter a valid URL (e.g. https://example.com).');
      return;
    }
    if (!trimmedLimits) {
      setError('Specify what you get for free (e.g. 50 credits/day, 3 files).');
      return;
    }

    const constraints: ConstraintBadge[] = [];
    if (!cardRequired) constraints.push('No Credit Card');
    if (!addsWatermark) constraints.push('No Watermark');
    if (commercialOk) constraints.push('Commercial Use OK');
    if (worksInBrowser) constraints.push('Works in Browser');
    if (dailyCredits) constraints.push('Daily Free Credits');
    if (openSourceLocal) constraints.push('Open Source / Local');

    let catchType: CatchType = 'No CC';
    if (cardRequired) catchType = 'Card Required';
    else if (addsWatermark) catchType = 'Watermark';
    else if (!commercialOk) catchType = 'Non-Commercial';
    else if (dailyCredits) catchType = 'Credit Cap';

    const alternatives = freeAlternativeTo
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const todayIso = new Date().toISOString().slice(0, 10);
    const slugBase = trimmedName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const id = `community-${slugBase || 'tool'}-${Date.now().toString(36)}`;

    const descriptionText =
      tagline.trim() ||
      `Community-submitted $0/mo tool in ${category}. Free allowance: ${trimmedLimits}.`;

    const audienceMode = inferAudienceMode(category);
    const platform = openSourceLocal
      ? 'Local'
      : worksInBrowser
        ? 'Web'
        : audienceMode === 'developer'
          ? 'CLI / IDE'
          : 'Desktop';

    const newTool: FreeTool = {
      id,
      name: trimmedName,
      tagline: descriptionText,
      description: descriptionText,
      url: trimmedUrl,
      category,
      audienceMode,
      platform,
      freeTierSpec: trimmedLimits,
      freeTierDetails: [
        `Submitted free allowance: ${trimmedLimits}`,
        cardRequired
          ? 'Card required on signup for verification'
          : 'No credit card required to start',
        addsWatermark
          ? 'Free exports may include a watermark or badge'
          : 'Clean watermark-free exports',
        commercialOk
          ? 'Commercial use marked OK by submitter'
          : 'Personal / non-commercial use only',
      ],
      catchType,
      catchDetail: cardRequired
        ? 'Requires a payment card on file before activating the free tier.'
        : addsWatermark
          ? 'Free exports include a watermark or brand badge.'
          : !commercialOk
            ? 'Free outputs are limited to personal / non-commercial use.'
            : 'Community submission saved locally — verify current limits on the vendor site.',
      constraints,
      freeAlternativeTo: alternatives,
      exportAndRights:
        audienceMode === 'developer'
          ? undefined
          : {
              outputQuality: 'See vendor export settings',
              watermark: addsWatermark ? 'Watermark / badge on free exports' : 'None',
              commercialUse: commercialOk ? 'Allowed' : 'Non-commercial only',
              bestTip: 'Saved locally in your browser — double-check current free limits before big projects.',
            },
      quickStartLabel: audienceMode === 'developer' ? 'Official URL' : undefined,
      quickStartSnippet: audienceMode === 'developer' ? trimmedUrl : undefined,
      tags: [
        'community',
        category.toLowerCase(),
        ...trimmedName.toLowerCase().split(/\s+/),
        ...alternatives.map((a) => a.toLowerCase()),
        ...(openSourceLocal ? ['open-source', 'local'] : []),
      ],
      lastVerified: todayIso,
      popularityScore: 72,
      quotaScore: 76,
      stillFreeVotes: 1,
      toolkitRoles: inferToolkitRoles(category),
      isUserSubmitted: true,
    };

    onSubmit(newTool);
    resetForm();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="submit-modal-title"
    >
      <div
        className="absolute inset-0 bg-black/75 backdrop-blur-xs"
        onClick={onClose}
      />

      <div className="relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#1F1F23] bg-[#0E0E10] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#1F1F23] px-5 py-4">
          <div>
            <h2
              id="submit-modal-title"
              className="text-lg font-semibold tracking-tight text-[#F4F4F5]"
            >
              Submit a Free AI Tool
            </h2>
            <p className="mt-0.5 text-xs text-[#71717A]">
              Share any $0/mo AI tool for design, video, audio, writing, or
              building. Added to your live directory immediately.
            </p>
          </div>
          <button
            id="close-submit-modal-btn"
            type="button"
            onClick={onClose}
            aria-label="Close submission modal"
            className="rounded-lg border border-[#1F1F23] bg-[#161619] p-1.5 text-[#A1A1AA] transition-colors hover:border-[#2E2E35] hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto px-5 py-4">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="submit-name"
                className="text-xs font-medium text-[#D4D4D8]"
              >
                Tool Name <span className="text-[#10B981]">*</span>
              </label>
              <input
                id="submit-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Photopea"
                className="w-full rounded-lg border border-[#1F1F23] bg-[#0A0A0B] px-3 py-2 text-sm text-[#F4F4F5] placeholder-[#71717A] focus:border-[#10B981] focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="submit-category"
                className="text-xs font-medium text-[#D4D4D8]"
              >
                Category
              </label>
              <select
                id="submit-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ToolCategory)}
                className="w-full rounded-lg border border-[#1F1F23] bg-[#0A0A0B] px-3 py-2 text-sm text-[#F4F4F5] focus:border-[#10B981] focus:outline-none"
              >
                {ALL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="submit-url"
              className="text-xs font-medium text-[#D4D4D8]"
            >
              URL <span className="text-[#10B981]">*</span>
            </label>
            <input
              id="submit-url"
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border border-[#1F1F23] bg-[#0A0A0B] px-3 py-2 font-mono text-xs text-[#F4F4F5] placeholder-[#71717A] focus:border-[#10B981] focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="submit-limits"
              className="text-xs font-medium text-[#D4D4D8]"
            >
              What&apos;s Free (exact limits) <span className="text-[#10B981]">*</span>
            </label>
            <input
              id="submit-limits"
              type="text"
              value={freeTierSpec}
              onChange={(e) => setFreeTierSpec(e.target.value)}
              placeholder="e.g. 50 credits/day · unlimited edits"
              className="w-full rounded-lg border border-[#1F1F23] bg-[#0A0A0B] px-3 py-2 font-mono text-xs text-[#10B981] placeholder-[#71717A] focus:border-[#10B981] focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="submit-replaces"
              className="text-xs font-medium text-[#D4D4D8]"
            >
              Free alternative to <span className="text-[#71717A]">(optional, comma-separated)</span>
            </label>
            <input
              id="submit-replaces"
              type="text"
              value={freeAlternativeTo}
              onChange={(e) => setFreeAlternativeTo(e.target.value)}
              placeholder="e.g. Photoshop, Midjourney, Premiere Pro"
              className="w-full rounded-lg border border-[#1F1F23] bg-[#0A0A0B] px-3 py-2 text-sm text-[#F4F4F5] placeholder-[#71717A] focus:border-[#10B981] focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="submit-tagline"
              className="text-xs font-medium text-[#D4D4D8]"
            >
              Short description <span className="text-[#71717A]">(optional)</span>
            </label>
            <input
              id="submit-tagline"
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="What does it do best in one sentence?"
              className="w-full rounded-lg border border-[#1F1F23] bg-[#0A0A0B] px-3 py-2 text-sm text-[#F4F4F5] placeholder-[#71717A] focus:border-[#10B981] focus:outline-none"
            />
          </div>

          {/* 6 Universal Toggles */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <ToggleRow
              id="toggle-credit-card"
              label="Credit Card Required"
              description="Needs card on signup"
              checked={cardRequired}
              onChange={setCardRequired}
              warn
            />
            <ToggleRow
              id="toggle-watermark"
              label="Adds Watermark"
              description="Logo or badge on exports"
              checked={addsWatermark}
              onChange={setAddsWatermark}
              warn
            />
            <ToggleRow
              id="toggle-commercial-ok"
              label="Commercial Use OK"
              description="Safe for client/paid work"
              checked={commercialOk}
              onChange={setCommercialOk}
            />
            <ToggleRow
              id="toggle-works-browser"
              label="Works in Browser"
              description="No install needed"
              checked={worksInBrowser}
              onChange={setWorksInBrowser}
            />
            <ToggleRow
              id="toggle-daily-credits"
              label="Daily Free Credits"
              description="Allowance refills daily"
              checked={dailyCredits}
              onChange={setDailyCredits}
            />
            <ToggleRow
              id="toggle-open-source"
              label="Open Source / Local"
              description="Free offline or open code"
              checked={openSourceLocal}
              onChange={setOpenSourceLocal}
            />
          </div>

          {/* Submit Footer */}
          <div className="flex items-center justify-end gap-2 border-t border-[#1F1F23] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#1F1F23] bg-[#161619] px-4 py-2 text-xs font-medium text-[#A1A1AA] transition-colors hover:text-[#F4F4F5]"
            >
              Cancel
            </button>
            <button
              id="submit-tool-confirm-btn"
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 text-xs font-semibold text-[#052E16] transition-colors hover:bg-[#34D399]"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Add to Directory</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
