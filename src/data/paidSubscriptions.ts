import type { FreeTool, ToolCategory } from './tools';

export interface PaidSubscription {
  id: string;
  name: string;
  planLabel: string;
  monthlyPrice: number;
  category: ToolCategory;
  summary: string;
  defaultFreeToolId: string;
  freeToolIds: string[];
  tradeOffNote: string;
}

export interface SavingsBundle {
  id: string;
  name: string;
  description: string;
  subscriptionIds: string[];
}

export const DEFAULT_DITCH_IDS = ['chatgpt-plus', 'midjourney', 'cursor-pro'];

export const PAID_SUBSCRIPTIONS: PaidSubscription[] = [
  {
    id: 'chatgpt-plus',
    name: 'ChatGPT Plus',
    planLabel: 'Plus',
    monthlyPrice: 20,
    category: 'Chat & Research',
    summary: 'Everyday chat, reasoning, file analysis, and quick images.',
    defaultFreeToolId: 'chatgpt-free',
    freeToolIds: ['chatgpt-free', 'claude-free', 'google-gemini', 'deepseek-chat'],
    tradeOffNote: 'Free tiers switch to smaller models during peak hours or after rolling message caps.',
  },
  {
    id: 'claude-pro',
    name: 'Claude Pro',
    planLabel: 'Pro',
    monthlyPrice: 20,
    category: 'Chat & Research',
    summary: 'Nuanced writing, PDF synthesis, and interactive Artifacts.',
    defaultFreeToolId: 'claude-free',
    freeToolIds: ['claude-free', 'chatgpt-free', 'google-gemini', 'deepseek-chat'],
    tradeOffNote: '5-hour rolling message cap fills quickly on very long threads.',
  },
  {
    id: 'perplexity-pro',
    name: 'Perplexity Pro',
    planLabel: 'Pro',
    monthlyPrice: 20,
    category: 'Chat & Research',
    summary: 'Web-grounded cited search and academic deep lookups.',
    defaultFreeToolId: 'perplexity-free',
    freeToolIds: ['perplexity-free', 'notebooklm', 'google-gemini', 'chatgpt-free'],
    tradeOffNote: 'Pro Search runs are capped at 5 per 4 hours; Quick Search stays unlimited.',
  },
  {
    id: 'midjourney',
    name: 'Midjourney',
    planLabel: 'Basic',
    monthlyPrice: 10,
    category: 'Image & Art',
    summary: 'High-aesthetic illustration, concept art, and poster graphics.',
    defaultFreeToolId: 'ideogram-free',
    freeToolIds: ['ideogram-free', 'leonardo-ai', 'krea-ai', 'comfyui-local', 'recraft-free'],
    tradeOffNote: 'Web free tiers are credit-capped & public; ComfyUI Local is unlimited on your GPU.',
  },
  {
    id: 'adobe-cc',
    name: 'Adobe Creative Cloud',
    planLabel: 'All Apps',
    monthlyPrice: 60,
    category: 'Video & Motion',
    summary: 'Premiere, Photoshop, Illustrator, and Audition creative suite.',
    defaultFreeToolId: 'davinci-resolve',
    freeToolIds: [
      'davinci-resolve',
      'canva-free',
      'figma-starter',
      'penpot',
      'audacity-openvino',
      'comfyui-local',
    ],
    tradeOffNote: 'Best replaced by combining 2–3 focused free tools rather than one monolith.',
  },
  {
    id: 'canva-pro',
    name: 'Canva Pro',
    planLabel: 'Pro',
    monthlyPrice: 15,
    category: 'UI & Design',
    summary: 'Social posts, pitch decks, thumbnails, and quick resizing.',
    defaultFreeToolId: 'canva-free',
    freeToolIds: ['canva-free', 'figma-starter', 'playground-ai', 'microsoft-designer', 'recraft-free'],
    tradeOffNote: 'Filter out Pro stock icons/photos and resize manually to stay watermark-free.',
  },
  {
    id: 'figma-pro',
    name: 'Figma Professional',
    planLabel: 'Full Seat',
    monthlyPrice: 15,
    category: 'UI & Design',
    summary: 'UI/UX design, design systems, and clickable prototypes.',
    defaultFreeToolId: 'figma-starter',
    freeToolIds: ['figma-starter', 'penpot', 'framer-free', 'uizard-free'],
    tradeOffNote: 'Starter allows 3 team files (unlimited personal drafts); Penpot has zero file caps.',
  },
  {
    id: 'runway-standard',
    name: 'Runway',
    planLabel: 'Standard',
    monthlyPrice: 15,
    category: 'Video & Motion',
    summary: 'AI text-to-video, image-to-video B-roll, and motion tools.',
    defaultFreeToolId: 'kling-ai',
    freeToolIds: ['kling-ai', 'runway-free', 'pika-free', 'capcut-free', 'davinci-resolve'],
    tradeOffNote: 'Free AI video generators add corner watermarks and render at 720p.',
  },
  {
    id: 'suno-pro',
    name: 'Suno Pro',
    planLabel: 'Pro',
    monthlyPrice: 10,
    category: 'Audio & Music',
    summary: 'Original AI songs, jingles, instrumentals, and background tracks.',
    defaultFreeToolId: 'suno-free',
    freeToolIds: ['suno-free', 'udio-free', 'audacity-openvino'],
    tradeOffNote: 'Free AI songs are non-commercial; use Audacity/open stems for commercial audio.',
  },
  {
    id: 'elevenlabs-creator',
    name: 'ElevenLabs',
    planLabel: 'Creator',
    monthlyPrice: 22,
    category: 'Audio & Music',
    summary: 'Lifelike voiceovers, narration, dubbing, and mic cleanup.',
    defaultFreeToolId: 'elevenlabs-free',
    freeToolIds: ['elevenlabs-free', 'adobe-podcast', 'audacity-openvino'],
    tradeOffNote: 'Free voices require attribution & non-commercial terms; ~10 min/month cap.',
  },
  {
    id: 'gamma-plus',
    name: 'Gamma Plus',
    planLabel: 'Plus',
    monthlyPrice: 10,
    category: 'Writing & Slides',
    summary: 'AI-generated pitch decks, visual docs, and presentation slides.',
    defaultFreeToolId: 'gamma-free',
    freeToolIds: ['gamma-free', 'napkin-ai', 'canva-free', 'excalidraw'],
    tradeOffNote: 'Free decks show a small corner badge; export to .pptx to polish freely.',
  },
  {
    id: 'notion-ai',
    name: 'Notion + AI',
    planLabel: 'Plus + AI',
    monthlyPrice: 20,
    category: 'Writing & Slides',
    summary: 'Docs, wikis, study vaults, and AI Q&A over your personal notes.',
    defaultFreeToolId: 'obsidian-free',
    freeToolIds: ['obsidian-free', 'notebooklm', 'google-gemini', 'excalidraw'],
    tradeOffNote: 'Obsidian keeps notes offline forever; NotebookLM excels at cited PDF Q&A.',
  },
  {
    id: 'grammarly-pro',
    name: 'Grammarly Pro',
    planLabel: 'Pro',
    monthlyPrice: 12,
    category: 'Writing & Slides',
    summary: 'Grammar checks, tone rewrites, and clear email drafting.',
    defaultFreeToolId: 'grammarly-free',
    freeToolIds: ['grammarly-free', 'claude-free', 'chatgpt-free'],
    tradeOffNote: 'Core grammar is unlimited on free; pair with Claude/ChatGPT for full rewrites.',
  },
  {
    id: 'cursor-pro',
    name: 'Cursor Pro',
    planLabel: 'Pro',
    monthlyPrice: 20,
    category: 'Coding & App Builders',
    summary: 'AI coding editor, multi-file agent edits, and inline autocomplete.',
    defaultFreeToolId: 'google-antigravity',
    freeToolIds: ['google-antigravity', 'gemini-cli', 'roo-code', 'bolt-new', 'v0-free'],
    tradeOffNote: 'Antigravity & Gemini CLI offer generous free quotas; Roo Code stays 100% BYOK.',
  },
  {
    id: 'github-copilot',
    name: 'GitHub Copilot',
    planLabel: 'Individual',
    monthlyPrice: 10,
    category: 'Coding & App Builders',
    summary: 'In-editor AI completions, chat explanations, and PR helpers.',
    defaultFreeToolId: 'gemini-cli',
    freeToolIds: ['google-antigravity', 'gemini-cli', 'roo-code', 'lovable-free'],
    tradeOffNote: 'Switch between free CLI agents and IDE tiers when hitting rolling windows.',
  },
  {
    id: 'openai-api-hobby',
    name: 'OpenAI API',
    planLabel: 'Hobby Spend',
    monthlyPrice: 25,
    category: 'APIs & Infra',
    summary: 'Pay-as-you-go LLM API calls for prototypes and personal agents.',
    defaultFreeToolId: 'google-ai-studio',
    freeToolIds: ['google-ai-studio', 'groq-cloud', 'openrouter-free', 'ollama'],
    tradeOffNote: 'Free APIs have daily/RPM limits; Ollama removes limits completely on local hardware.',
  },
];

export const SAVINGS_BUNDLES: SavingsBundle[] = [
  {
    id: 'creative-stack',
    name: 'Creative Stack',
    description: 'Adobe CC, Midjourney, Canva Pro & Figma',
    subscriptionIds: ['adobe-cc', 'midjourney', 'canva-pro', 'figma-pro'],
  },
  {
    id: 'solo-builder',
    name: 'Solo Builder',
    description: 'Cursor, ChatGPT Plus, OpenAI API & Copilot',
    subscriptionIds: ['cursor-pro', 'chatgpt-plus', 'openai-api-hobby', 'github-copilot'],
  },
  {
    id: 'content-creator',
    name: 'Content Creator',
    description: 'Adobe CC, Runway, Suno & ElevenLabs',
    subscriptionIds: ['adobe-cc', 'runway-standard', 'suno-pro', 'elevenlabs-creator'],
  },
  {
    id: 'student-pack',
    name: 'Student Pack',
    description: 'ChatGPT Plus, Perplexity, Notion AI & Grammarly',
    subscriptionIds: ['chatgpt-plus', 'perplexity-pro', 'notion-ai', 'grammarly-pro'],
  },
];

export interface ResolvedSwap {
  subscription: PaidSubscription;
  monthlyPrice: number;
  freeTool: FreeTool;
}

export function formatSavingsMarkdown(
  swaps: ResolvedSwap[],
  monthlySaved: number,
  shareUrl: string
): string {
  const annualSaved = monthlySaved * 12;
  const lines = [
    `# FreewAi Savings Receipt — $${monthlySaved.toFixed(0)}/mo ($${annualSaved.toLocaleString('en-US')}/yr saved)`,
    `Before: $${monthlySaved.toFixed(2)}/mo → After: $0.00/mo`,
    '',
    '## Swapped Subscriptions',
  ];

  for (const swap of swaps) {
    lines.push(
      `- [x] **${swap.subscription.name}** ($${swap.monthlyPrice}/mo) → [${swap.freeTool.name}](${swap.freeTool.url}) (**$0/mo**) — \`${swap.freeTool.freeTierSpec}\``
    );
    lines.push(`  - Catch: ${swap.freeTool.catchType} — ${swap.subscription.tradeOffNote}`);
  }

  lines.push('', `Interactive link: ${shareUrl}`);
  return lines.join('\n');
}
