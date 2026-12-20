import type { ResolvedSwap } from '../data/paidSubscriptions';
import type { FreeTool, ToolkitPreset } from '../data/tools';

const CARD_W = 1200;
const CARD_H = 675;
const SCALE = 2;

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 0 && ctx.measureText(`${out}...`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}...`;
}

function drawCardShell(ctx: CanvasRenderingContext2D, badgeLabel: string) {
  ctx.fillStyle = '#0A0A0B';
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Subtle outer panel
  roundRect(ctx, 28, 28, CARD_W - 56, CARD_H - 56, 20);
  ctx.fillStyle = '#111113';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#1F1F23';
  ctx.stroke();

  // Brand emblem (highway mark)
  roundRect(ctx, 64, 60, 42, 42, 10);
  ctx.fillStyle = '#0A0A0B';
  ctx.fill();
  ctx.strokeStyle = '#1F1F23';
  ctx.stroke();

  ctx.strokeStyle = '#F4F4F5';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(76, 92);
  ctx.lineTo(81.5, 70);
  ctx.moveTo(94, 92);
  ctx.lineTo(88.5, 70);
  ctx.stroke();

  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(85, 73);
  ctx.lineTo(85, 77);
  ctx.moveTo(85, 81);
  ctx.lineTo(85, 85);
  ctx.moveTo(85, 89);
  ctx.lineTo(85, 92);
  ctx.stroke();

  // Wordmark
  ctx.font = '600 28px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#F4F4F5';
  ctx.fillText('Freew', 120, 90);
  const wFreew = ctx.measureText('Freew').width;
  ctx.fillStyle = '#10B981';
  ctx.fillText('Ai', 120 + wFreew, 90);

  // Right pill badge
  ctx.font = '500 16px "JetBrains Mono", ui-monospace, monospace';
  const pillW = ctx.measureText(badgeLabel).width + 32;
  roundRect(ctx, CARD_W - 64 - pillW, 64, pillW, 34, 8);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#34D399';
  ctx.fillText(badgeLabel, CARD_W - 64 - pillW + 16, 87);

  // Divider below header
  ctx.beginPath();
  ctx.moveTo(64, 122);
  ctx.lineTo(CARD_W - 64, 122);
  ctx.strokeStyle = '#1F1F23';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Footer
  ctx.beginPath();
  ctx.moveTo(64, CARD_H - 84);
  ctx.lineTo(CARD_W - 64, CARD_H - 84);
  ctx.strokeStyle = '#1F1F23';
  ctx.stroke();

  ctx.font = '500 17px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#71717A';
  ctx.fillText(window.location.host, 64, CARD_H - 50);

  ctx.font = '500 16px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#A1A1AA';
  const tagline = 'Every $0/mo AI tool worth using';
  const tw = ctx.measureText(tagline).width;
  ctx.fillText(tagline, CARD_W - 64 - tw, CARD_H - 50);
}

function triggerDownload(canvas: HTMLCanvasElement, filename: string): void {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function downloadSavingsCardPng(
  swaps: ResolvedSwap[],
  monthlySaved: number,
  readiness: { noCcCount: number; noWatermarkCount: number; commercialCount: number }
): void {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W * SCALE;
  canvas.height = CARD_H * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(SCALE, SCALE);

  drawCardShell(ctx, 'SAVINGS RECEIPT');

  const annualSaved = monthlySaved * 12;

  // Hero numbers
  ctx.font = '500 15px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#71717A';
  ctx.fillText('TOTAL ANNUAL SAVINGS', 64, 168);

  ctx.font = '600 64px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#10B981';
  ctx.fillText(`$${annualSaved.toLocaleString('en-US')}`, 64, 234);
  const numW = ctx.measureText(`$${annualSaved.toLocaleString('en-US')}`).width;
  ctx.font = '500 28px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#71717A';
  ctx.fillText(`/yr  ($${monthlySaved.toFixed(0)}/mo)`, 76 + numW, 230);

  // Before -> After bar
  roundRect(ctx, 64, 260, CARD_W - 128, 18, 9);
  ctx.fillStyle = '#1F1F23';
  ctx.fill();
  roundRect(ctx, 64, 260, Math.max(18, CARD_W - 128), 18, 9);
  ctx.fillStyle = '#10B981';
  ctx.fill();

  ctx.font = '500 15px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#FBBF24';
  ctx.fillText(`BEFORE: $${monthlySaved.toFixed(0)}/mo`, 64, 302);
  ctx.fillStyle = '#34D399';
  const afterTxt = 'AFTER: $0.00/mo  (100% SAVED)';
  ctx.fillText(afterTxt, CARD_W - 64 - ctx.measureText(afterTxt).width, 302);

  // Swap list (up to 5 visible rows)
  const visible = swaps.slice(0, 5);
  let y = 338;
  visible.forEach((swap) => {
    roundRect(ctx, 64, y, CARD_W - 128, 42, 8);
    ctx.fillStyle = '#0A0A0B';
    ctx.fill();
    ctx.strokeStyle = '#1F1F23';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = '500 17px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#A1A1AA';
    const leftText = truncateText(
      ctx,
      `${swap.subscription.name} ($${swap.monthlyPrice}/mo)`,
      390
    );
    ctx.fillText(leftText, 82, y + 27);

    ctx.font = '500 17px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = '#71717A';
    ctx.fillText('→', 490, y + 27);

    ctx.font = '600 17px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#F4F4F5';
    const rightName = truncateText(ctx, swap.freeTool.name, 280);
    ctx.fillText(rightName, 524, y + 27);

    ctx.font = '500 15px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = '#10B981';
    const specTxt = truncateText(ctx, `$0 · ${swap.freeTool.catchType}`, 280);
    ctx.fillText(specTxt, CARD_W - 82 - ctx.measureText(specTxt).width, y + 27);

    y += 48;
  });

  if (swaps.length > 5) {
    ctx.font = '500 14px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = '#71717A';
    ctx.fillText(`+ ${swaps.length - 5} more swapped subscriptions`, 64, y + 12);
  }

  // Readiness strip at bottom right of body
  ctx.font = '500 14px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#A1A1AA';
  const rText = `No CC: ${readiness.noCcCount}/${swaps.length}  ·  No Watermark: ${readiness.noWatermarkCount}/${swaps.length}  ·  Commercial OK: ${readiness.commercialCount}/${swaps.length}`;
  ctx.fillText(rText, CARD_W - 64 - ctx.measureText(rText).width, CARD_H - 102);

  triggerDownload(canvas, 'freewai-savings-receipt.png');
}

export function downloadToolkitCardPng(
  preset: ToolkitPreset,
  selection: Record<string, FreeTool>
): void {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W * SCALE;
  canvas.height = CARD_H * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(SCALE, SCALE);

  drawCardShell(ctx, '$0.00 / MO TOOLKIT');

  // Header
  ctx.font = '500 15px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#34D399';
  ctx.fillText(`${preset.audienceTag.toUpperCase()} · ${preset.steps.length} STEPS`, 64, 168);

  ctx.font = '600 44px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#F4F4F5';
  ctx.fillText(truncateText(ctx, preset.name, CARD_W - 128), 64, 218);

  ctx.font = '400 19px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#A1A1AA';
  ctx.fillText(truncateText(ctx, preset.summary, CARD_W - 128), 64, 252);

  // Numbered steps
  const count = preset.steps.length;
  const rowGap = count >= 5 ? 58 : 70;
  let y = 286;

  preset.steps.forEach((step, idx) => {
    const tool = selection[step.id];
    const rowH = count >= 5 ? 48 : 58;

    // Index badge
    roundRect(ctx, 64, y, 42, rowH, 8);
    ctx.fillStyle = '#0A0A0B';
    ctx.fill();
    ctx.strokeStyle = '#1F1F23';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = '600 16px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = '#10B981';
    ctx.fillText(`0${idx + 1}`, 75, y + rowH / 2 + 6);

    // Row box
    roundRect(ctx, 118, y, CARD_W - 182, rowH, 8);
    ctx.fillStyle = '#0A0A0B';
    ctx.fill();
    ctx.strokeStyle = '#1F1F23';
    ctx.stroke();

    ctx.font = '500 13px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = '#71717A';
    ctx.fillText(step.label.toUpperCase(), 138, y + rowH / 2 + 5);

    ctx.font = '600 19px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#F4F4F5';
    ctx.fillText(truncateText(ctx, tool.name, 330), 380, y + rowH / 2 + 6);

    ctx.font = '500 15px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = '#10B981';
    const specTxt = truncateText(ctx, tool.freeTierSpec, 340);
    ctx.fillText(specTxt, CARD_W - 84 - ctx.measureText(specTxt).width, y + rowH / 2 + 5);

    y += rowGap;
  });

  triggerDownload(canvas, `freewai-${preset.id}-card.png`);
}
