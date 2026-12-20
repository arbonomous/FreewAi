export type ToolCategory =
  | 'Chat & Research'
  | 'UI & Design'
  | 'Image & Art'
  | 'Video & Motion'
  | 'Audio & Music'
  | '3D & Assets'
  | 'Writing & Slides'
  | 'Coding & App Builders'
  | 'APIs & Infra';

export type ConstraintBadge =
  | 'No Credit Card'
  | 'No Watermark'
  | 'Commercial Use OK'
  | 'Works in Browser'
  | 'Daily Free Credits'
  | 'Open Source / Local';

export type CatchType =
  | 'No CC'
  | 'Credit Cap'
  | 'Watermark'
  | 'Non-Commercial'
  | 'Card Required';

export type AudienceMode = 'general' | 'creator' | 'developer';

export type PlatformType =
  | 'Web'
  | 'Desktop'
  | 'Web & Mobile'
  | 'CLI / IDE'
  | 'API / Cloud'
  | 'Local';

export type SortOption = 'popular' | 'verified' | 'quota';

export type PresetIconKey =
  | 'palette'
  | 'video'
  | 'book'
  | 'gamepad'
  | 'globe'
  | 'shield';

export interface ExportAndRights {
  outputQuality: string;
  watermark: string;
  commercialUse: string;
  bestTip: string;
}

export interface FreeTool {
  id: string;
  name: string;
  tagline: string;
  description: string;
  url: string;
  docsUrl?: string;
  category: ToolCategory;
  audienceMode: AudienceMode;
  platform: PlatformType;
  freeTierSpec: string;
  freeTierDetails: string[];
  catchType: CatchType;
  catchDetail: string;
  constraints: ConstraintBadge[];
  freeAlternativeTo: string[];
  exportAndRights?: ExportAndRights;
  freeModels?: string[];
  quickStartLabel?: string;
  quickStartSnippet?: string;
  apiEndpoint?: string;
  tags: string[];
  lastVerified: string; // ISO YYYY-MM-DD
  popularityScore: number; // 1–100
  quotaScore: number; // 1–100
  stillFreeVotes: number;
  toolkitRoles: string[];
  isUserSubmitted?: boolean;
}

export interface ToolkitStep {
  id: string;
  label: string;
  description: string;
  roleKey: string;
  fallbackCategory: ToolCategory;
  defaultToolId: string;
}

export interface ToolkitPreset {
  id: string;
  name: string;
  audienceTag: string;
  summary: string;
  iconKey: PresetIconKey;
  exportMode: 'checklist' | 'cursorrules';
  steps: ToolkitStep[];
}

export const ALL_CATEGORIES: ToolCategory[] = [
  'Chat & Research',
  'UI & Design',
  'Image & Art',
  'Video & Motion',
  'Audio & Music',
  '3D & Assets',
  'Writing & Slides',
  'Coding & App Builders',
  'APIs & Infra',
];

export const ALL_CONSTRAINTS: ConstraintBadge[] = [
  'No Credit Card',
  'No Watermark',
  'Commercial Use OK',
  'Works in Browser',
  'Daily Free Credits',
  'Open Source / Local',
];

export const SEED_TOOLS: FreeTool[] = [
  // =========================================================================
  // 1. Chat & Research (6)
  // =========================================================================
  {
    id: 'chatgpt-free',
    name: 'ChatGPT Free',
    tagline: 'Everyday AI assistant with web search, file uploads, voice chat, and starter image creation.',
    description:
      'OpenAI’s zero-cost tier covers fast daily writing, brainstorming, document Q&A, web lookups, and custom GPTs right in the browser or mobile app.',
    url: 'https://chatgpt.com/',
    category: 'Chat & Research',
    audienceMode: 'general',
    platform: 'Web & Mobile',
    freeTierSpec: 'Unlimited base chat · capped top model',
    freeTierDetails: [
      'Unlimited fast replies on lightweight models with rolling flagship caps',
      'Built-in web search, PDF/spreadsheet uploads, and voice conversations',
      'Create a small number of AI images daily inside chat',
      'Access to public custom GPTs in the GPT Store at $0',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'Top reasoning models, image gen, and file uploads switch to smaller models once your rolling 5-hour window fills.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Works in Browser', 'Daily Free Credits'],
    freeAlternativeTo: ['ChatGPT Plus', 'Claude Pro', 'Jasper'],
    exportAndRights: {
      outputQuality: 'Markdown, tables, PNG downloads',
      watermark: 'None on text or downloads',
      commercialUse: 'Allowed under OpenAI terms',
      bestTip: 'Keep chats concise and start new threads per topic so smaller fallback models stay accurate.',
    },
    tags: ['chat', 'assistant', 'writing', 'brainstorming', 'search', 'voice', 'pdf', 'openai'],
    lastVerified: '2026-12-18',
    popularityScore: 99,
    quotaScore: 86,
    stillFreeVotes: 912,
    toolkitRoles: ['writing-chat', 'research-chat'],
  },
  {
    id: 'claude-free',
    name: 'Claude Free',
    tagline: 'Clear, natural writing, long-document synthesis, and live interactive Artifacts in the browser.',
    description:
      'Anthropic’s free tier shines at nuanced copywriting, summarizing dense reports, editing drafts without robotic tone, and previewing interactive HTML/SVG layouts.',
    url: 'https://claude.ai/',
    category: 'Chat & Research',
    audienceMode: 'general',
    platform: 'Web & Mobile',
    freeTierSpec: 'Rolling 5-hr quota · Artifacts included',
    freeTierDetails: [
      'Free access to Claude Sonnet-class models with generous context window',
      'Upload PDFs, CSVs, screenshots, and long docs for structured analysis',
      'Interactive Artifacts pane renders charts, diagrams, mockups, and mini-apps',
      'Clean tone prized by writers, designers, and editors',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'Long conversations drain the 5-hour message pool quickly; busy periods can temporarily shorten message caps.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Works in Browser', 'Daily Free Credits'],
    freeAlternativeTo: ['ChatGPT Plus', 'Copy.ai', 'Jasper'],
    exportAndRights: {
      outputQuality: 'Text, SVG, HTML Artifacts',
      watermark: 'None',
      commercialUse: 'Allowed under Anthropic terms',
      bestTip: 'Paste everything into one clean prompt instead of many back-and-forth turns to stretch your 5-hour limit.',
    },
    tags: ['writing', 'copywriting', 'editing', 'artifacts', 'pdf', 'research', 'claude', 'anthropic'],
    lastVerified: '2026-12-18',
    popularityScore: 96,
    quotaScore: 76,
    stillFreeVotes: 784,
    toolkitRoles: ['writing-chat', 'research-chat', 'writing-polish', 'study-rag'],
  },
  {
    id: 'google-gemini',
    name: 'Google Gemini',
    tagline: 'Multimodal assistant with Google Workspace tie-ins, huge document limits, and Deep Research trials.',
    description:
      'Chat across text, photos, audio, and Docs/Drive files with a massive reading window and quick image creation inside a personal Google account.',
    url: 'https://gemini.google.com/',
    category: 'Chat & Research',
    audienceMode: 'general',
    platform: 'Web & Mobile',
    freeTierSpec: 'Generous daily chat · huge context',
    freeTierDetails: [
      'Fast unlimited Flash chats with generous daily Pro reasoning allowance',
      'Connects directly to Gmail, Docs, Drive, YouTube summaries, and Maps',
      'Upload large PDFs, photos, and slides for instant Q&A',
      'Built-in Canvas side-by-side editor for drafts and web previews',
    ],
    catchType: 'No CC',
    catchDetail: 'Free chats may be reviewed to improve products unless you turn off Gemini Apps Activity in settings.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Works in Browser', 'Daily Free Credits'],
    freeAlternativeTo: ['ChatGPT Plus', 'Notion AI', 'Microsoft Copilot Pro'],
    exportAndRights: {
      outputQuality: 'Text, Docs export, PNG images',
      watermark: 'SynthID metadata on AI images',
      commercialUse: 'Allowed (review third-party IP)',
      bestTip: 'Use Canvas mode for editing long essays or landing page copy so you only revise the highlighted paragraph.',
    },
    tags: ['gemini', 'google', 'chat', 'research', 'docs', 'youtube', 'multimodal', 'canvas'],
    lastVerified: '2026-12-19',
    popularityScore: 95,
    quotaScore: 91,
    stillFreeVotes: 743,
    toolkitRoles: ['writing-chat', 'research-chat', 'study-rag'],
  },
  {
    id: 'perplexity-free',
    name: 'Perplexity Free',
    tagline: 'Answer engine that searches the live web and cites every claim with clickable sources.',
    description:
      'Skip SEO-cluttered search results. Perplexity synthesizes current news, specs, and academic references into clean briefs with inline source footnotes.',
    url: 'https://www.perplexity.ai/',
    category: 'Chat & Research',
    audienceMode: 'general',
    platform: 'Web & Mobile',
    freeTierSpec: 'Unlimited Quick · 5 Pro/day',
    freeTierDetails: [
      'Unlimited fast web-grounded answers with clickable citations',
      'Up to 5 multi-step Pro Searches every 4 hours for deeper synthesis',
      'Switch between Web, Academic, Social, and Video source filters',
      'Upload up to 3 files per day for cited Q&A',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'Deep Research and Pro Search runs are tightly capped per rolling window on the free plan.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Works in Browser', 'Daily Free Credits'],
    freeAlternativeTo: ['ChatGPT Plus', 'Elicit', 'Kagi Search'],
    exportAndRights: {
      outputQuality: 'Cited Markdown & shareable links',
      watermark: 'None',
      commercialUse: 'Allowed (always verify linked sources)',
      bestTip: 'Toggle the Academic focus before asking literature-review questions to restrict results to peer-reviewed papers.',
    },
    tags: ['search', 'research', 'citations', 'student', 'fact-check', 'sources', 'web'],
    lastVerified: '2026-12-17',
    popularityScore: 93,
    quotaScore: 84,
    stillFreeVotes: 618,
    toolkitRoles: ['research-chat', 'study-rag', 'writing-chat'],
  },
  {
    id: 'notebooklm',
    name: 'NotebookLM',
    tagline: 'Source-locked study notebook turning PDFs, lectures, and links into cited guides and audio podcasts.',
    description:
      'Upload up to 50 documents per notebook and ask questions answered strictly from your own sources—great for exams, briefs, and long-form research.',
    url: 'https://notebooklm.google/',
    docsUrl: 'https://support.google.com/notebooklm/',
    category: 'Chat & Research',
    audienceMode: 'general',
    platform: 'Web & Mobile',
    freeTierSpec: '100 Notebooks · 50 Sources ea',
    freeTierDetails: [
      '100 notebooks holding up to 50 sources each (500K words per source)',
      '50 grounded chat queries/day plus 3 Audio Overviews/day included',
      'Accepts PDFs, Google Docs/Slides, YouTube links, MP3s, and web pages',
      'One-click study guides, FAQs, mind maps, and inline citations',
    ],
    catchType: 'No CC',
    catchDetail: 'Interactive web/mobile workspace only — no bulk automation or public API on the free tier.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Works in Browser', 'Daily Free Credits'],
    freeAlternativeTo: ['ChatPDF', 'Speechify', 'Notion AI'],
    exportAndRights: {
      outputQuality: 'Cited notes, MP3/WAV Audio Overview',
      watermark: 'None',
      commercialUse: 'Allowed for your own source material',
      bestTip: 'Drop in 5 competing PDFs and ask for a comparison table with exact page references before writing a draft.',
    },
    tags: ['study', 'student', 'pdf', 'podcast', 'audio-overview', 'citations', 'notes', 'google'],
    lastVerified: '2026-12-17',
    popularityScore: 92,
    quotaScore: 89,
    stillFreeVotes: 651,
    toolkitRoles: ['study-rag', 'research-chat'],
  },
  {
    id: 'deepseek-chat',
    name: 'DeepSeek Chat',
    tagline: 'Strong free reasoning and everyday assistant with visible step-by-step thinking mode.',
    description:
      'Completely free web and mobile chat supporting both fast everyday drafting and deep chain-of-thought reasoning for math, planning, and technical Q&A.',
    url: 'https://chat.deepseek.com/',
    category: 'Chat & Research',
    audienceMode: 'general',
    platform: 'Web & Mobile',
    freeTierSpec: 'Unlimited free web chat · R1 mode',
    freeTierDetails: [
      'Zero monthly fee for both standard chat and DeepThink reasoning mode',
      'Optional live web search toggle for recent facts',
      'Accepts text files, PDFs, and screenshots for extraction',
      'Open-weight models available to self-host privately if preferred',
    ],
    catchType: 'No CC',
    catchDetail: 'Hosted servers can show busy warnings at peak hours; avoid pasting sensitive company or personal data.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Works in Browser'],
    freeAlternativeTo: ['ChatGPT Plus', 'o1 Pro', 'Claude Pro'],
    exportAndRights: {
      outputQuality: 'Markdown & code blocks',
      watermark: 'None',
      commercialUse: 'Allowed for generated outputs',
      bestTip: 'Use DeepThink mode for spreadsheets, logic puzzles, and project schedules, then switch back for faster edits.',
    },
    tags: ['reasoning', 'math', 'chat', 'free', 'open-weights', 'research', 'deepseek'],
    lastVerified: '2026-12-16',
    popularityScore: 89,
    quotaScore: 94,
    stillFreeVotes: 502,
    toolkitRoles: ['writing-chat', 'research-chat'],
  },

  // =========================================================================
  // 2. UI & Design (6)
  // =========================================================================
  {
    id: 'figma-starter',
    name: 'Figma Starter',
    tagline: 'Industry-standard UI/UX design, prototyping, and component canvas with AI-assisted starter tools.',
    description:
      'Design websites, mobile apps, pitch decks, and social graphics collaboratively in the browser with vector precision and auto-layout.',
    url: 'https://www.figma.com/pricing/',
    category: 'UI & Design',
    audienceMode: 'creator',
    platform: 'Web',
    freeTierSpec: '3 design files · unlimited drafts',
    freeTierDetails: [
      'Unlimited personal draft files and unlimited viewers/commenters',
      '3 collaborative files inside your free Starter team',
      'Full vector tools, Auto Layout, variables, and interactive prototypes',
      'Thousands of free community UI kits, icon sets, and mockup templates',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'Shared team libraries and full Figma AI/Dev Mode features require moving to a paid seat.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Works in Browser'],
    freeAlternativeTo: ['Sketch', 'Adobe XD', 'Framer Pro'],
    exportAndRights: {
      outputQuality: 'SVG, PNG, JPG, PDF (up to 4x)',
      watermark: 'None',
      commercialUse: 'Allowed for client & commercial work',
      bestTip: 'Organize multi-page projects inside your unlimited Personal Drafts to avoid hitting the 3-team-file limit.',
    },
    tags: ['ui', 'ux', 'design', 'wireframe', 'prototype', 'figma', 'vectors', 'mockups'],
    lastVerified: '2026-12-18',
    popularityScore: 97,
    quotaScore: 88,
    stillFreeVotes: 829,
    toolkitRoles: ['ui-design', 'slides-diagrams'],
  },
  {
    id: 'canva-free',
    name: 'Canva Free',
    tagline: 'Drag-and-drop social posts, pitch decks, resumes, and flyers with starter Magic Studio AI tools.',
    description:
      'Fastest browser editor for non-designers who need crisp posters, YouTube thumbnails, Instagram carousels, and slide decks without a learning curve.',
    url: 'https://www.canva.com/free/',
    category: 'UI & Design',
    audienceMode: 'creator',
    platform: 'Web & Mobile',
    freeTierSpec: '250K+ templates · starter AI credits',
    freeTierDetails: [
      'Over 250,000 free templates and 1M+ free photos/icons',
      '5GB cloud storage for brand assets and finished designs',
      'Includes capped lifetime trials of Magic Write, Magic Eraser, and Magic Design',
      'Clean watermark-free exports when using non-Pro assets',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'Pro stock elements add watermarks unless filtered out, and Magic Resize/Background Remover require Pro.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Works in Browser'],
    freeAlternativeTo: ['Adobe Express', 'Photoshop', 'PowerPoint'],
    exportAndRights: {
      outputQuality: 'PNG, JPG, PDF, MP4 (1080p)',
      watermark: 'None if using Free assets only',
      commercialUse: 'Allowed (do not resell raw templates)',
      bestTip: 'Filter every search to "Free" before adding elements so your final export never hits a paid lock.',
    },
    tags: ['canva', 'design', 'social-media', 'thumbnails', 'posters', 'flyers', 'presentations', 'marketing'],
    lastVerified: '2026-12-18',
    popularityScore: 98,
    quotaScore: 87,
    stillFreeVotes: 865,
    toolkitRoles: ['ui-design', 'visual-assets', 'slides-diagrams'],
  },
  {
    id: 'recraft-free',
    name: 'Recraft Free',
    tagline: 'AI generator built specifically for designers — clean flat logos, icons, and crisp vector SVGs.',
    description:
      'Unlike generic photo generators, Recraft creates cohesive brand illustration sets, minimalist icons, mockups, and editable vector artwork with exact color palettes.',
    url: 'https://www.recraft.ai/',
    category: 'UI & Design',
    audienceMode: 'creator',
    platform: 'Web',
    freeTierSpec: '50 credits/day · SVG vectors',
    freeTierDetails: [
      '50 daily renewing credits (~25–50 graphics depending on mode)',
      'Generates true editable vector SVG files alongside raster PNGs',
      'Consistent style sets and custom brand-color palette locking',
      'Built-in product mockup placer and crisp typography presets',
    ],
    catchType: 'Non-Commercial',
    catchDetail: 'Free-tier generations are publicly visible in the gallery and restricted to personal/non-commercial use.',
    constraints: ['No Credit Card', 'No Watermark', 'Works in Browser', 'Daily Free Credits'],
    freeAlternativeTo: ['Adobe Illustrator', 'Midjourney', 'Envato Elements'],
    exportAndRights: {
      outputQuality: 'True SVG, PNG, JPG',
      watermark: 'None',
      commercialUse: 'Personal/non-commercial on free plan',
      bestTip: 'Switch to the "Vector" style before prompting to get clean, scalable icon paths you can edit in Figma or Penpot.',
    },
    tags: ['logo', 'icons', 'svg', 'vector', 'branding', 'illustration', 'design', 'mockup'],
    lastVerified: '2026-12-17',
    popularityScore: 91,
    quotaScore: 85,
    stillFreeVotes: 564,
    toolkitRoles: ['ui-design', 'visual-assets'],
  },
  {
    id: 'framer-free',
    name: 'Framer Free',
    tagline: 'Visual website designer that publishes smooth, animated, responsive landing pages live for $0.',
    description:
      'Works like Figma on the canvas and ships real fast websites with animations, CMS collections, and mobile breakpoints—no hand-coding required.',
    url: 'https://www.framer.com/pricing/',
    category: 'UI & Design',
    audienceMode: 'creator',
    platform: 'Web',
    freeTierSpec: 'Unlimited draft sites · .framer.website',
    freeTierDetails: [
      'Free published site hosted on a free .framer.website subdomain',
      'Includes responsive breakpoints, smooth scroll animations, and starter CMS',
      'Starter AI localization and section layout helpers',
      'Zero coding or separate hosting account needed to publish',
    ],
    catchType: 'Watermark',
    catchDetail: 'Published free sites display a small "Made in Framer" badge and require a paid plan for custom domains.',
    constraints: ['No Credit Card', 'Commercial Use OK', 'Works in Browser'],
    freeAlternativeTo: ['Webflow', 'Squarespace', 'Wix'],
    exportAndRights: {
      outputQuality: 'Live responsive web hosting',
      watermark: 'Small "Made in Framer" corner badge',
      commercialUse: 'Allowed for portfolios & launches',
      bestTip: 'Duplicate a free community landing-page remix and swap copy/colors to launch in under 30 minutes.',
    },
    tags: ['website', 'landing-page', 'no-code', 'portfolio', 'web-design', 'animations', 'framer'],
    lastVerified: '2026-12-16',
    popularityScore: 90,
    quotaScore: 82,
    stillFreeVotes: 511,
    toolkitRoles: ['ui-design', 'site-hosting', 'app-hosting'],
  },
  {
    id: 'penpot',
    name: 'Penpot',
    tagline: '100% free, open-source UI design and prototyping alternative to Figma using native SVG/CSS.',
    description:
      'Zero seat caps, zero paywalled design libraries, and self-hostable with Docker. Outputs real CSS Grid/Flexbox semantics for effortless designer-to-dev handoff.',
    url: 'https://penpot.app/',
    category: 'UI & Design',
    audienceMode: 'creator',
    platform: 'Web',
    freeTierSpec: 'Unlimited files · Open Source',
    freeTierDetails: [
      'Unlimited design files, pages, components, and team collaborators at $0',
      'Built directly on open web standards (SVG, CSS Flex & Grid)',
      'Zero vendor lock-in — use the free hosted cloud or self-host locally',
      'Growing plugin library including AI color, icon, and copy helpers',
    ],
    catchType: 'No CC',
    catchDetail: 'Smaller plugin ecosystem and fewer native AI generators than Figma or Canva.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Works in Browser', 'Open Source / Local'],
    freeAlternativeTo: ['Figma', 'Sketch', 'Adobe XD'],
    exportAndRights: {
      outputQuality: 'SVG, PNG, PDF, CSS tokens',
      watermark: 'None',
      commercialUse: 'Allowed (MPL-2.0 open source)',
      bestTip: 'Turn on CSS Grid layout early so exporting responsive specs takes seconds instead of manual spacing.',
    },
    tags: ['open-source', 'ui', 'ux', 'design', 'svg', 'wireframe', 'figma-alternative', 'self-hosted'],
    lastVerified: '2026-12-15',
    popularityScore: 84,
    quotaScore: 98,
    stillFreeVotes: 412,
    toolkitRoles: ['ui-design', 'local-creative'],
  },
  {
    id: 'uizard-free',
    name: 'Uizard Free',
    tagline: 'Turn rough napkin sketches, screenshots, or text prompts into editable app wireframes fast.',
    description:
      'Built for product managers and founders who want to visualize clickable mobile or web mockups before hiring a designer or writing code.',
    url: 'https://uizard.io/pricing/',
    category: 'UI & Design',
    audienceMode: 'creator',
    platform: 'Web',
    freeTierSpec: '2 active projects · 10 templates',
    freeTierDetails: [
      '2 active free projects with unlimited viewers and clickable flows',
      'Screenshot scanner converts existing UIs into editable layers',
      'Starter access to Autodesigner prompt-to-wireframe screens',
      'Fast drag-and-drop components for low- and mid-fidelity mockups',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'Free tier caps active projects at 2 and reserves full code/PNG export packs for paid plans.',
    constraints: ['No Credit Card', 'No Watermark', 'Works in Browser'],
    freeAlternativeTo: ['Balsamiq', 'Figma Pro', 'Whimsical'],
    exportAndRights: {
      outputQuality: 'Interactive share links & basic exports',
      watermark: 'None on canvas preview',
      commercialUse: 'Check plan for commercial handoff',
      bestTip: 'Sketch your screens on paper, snap a phone photo, and import via Wireframe Scanner to skip blank-canvas work.',
    },
    tags: ['wireframe', 'mockup', 'sketch', 'prototype', 'app-design', 'product', 'ui'],
    lastVerified: '2026-12-13',
    popularityScore: 76,
    quotaScore: 66,
    stillFreeVotes: 248,
    toolkitRoles: ['ui-design'],
  },

  // =========================================================================
  // 3. Image & Art (6)
  // =========================================================================
  {
    id: 'ideogram-free',
    name: 'Ideogram Free',
    tagline: 'Best-in-class AI text rendering inside posters, T-shirt graphics, book covers, and thumbnails.',
    description:
      'Where most image models garble spelling, Ideogram nails clean headlines, badges, flyers, and typography-led visual compositions right in the browser.',
    url: 'https://ideogram.ai/',
    category: 'Image & Art',
    audienceMode: 'creator',
    platform: 'Web',
    freeTierSpec: '10 slow credits/wk · crisp text',
    freeTierDetails: [
      'Free weekly allotment of slow-queue generations (4 images per prompt)',
      'Industry-leading spelling accuracy for posters, logos, and thumbnails',
      'Color palette matching and Magic Prompt auto-enhancement',
      'Download clean full-res JPG/PNG results directly in browser',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'Slow queue wait times apply and free creations are public; weekly credits reset rather than daily.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Works in Browser'],
    freeAlternativeTo: ['Midjourney', 'Photoshop', 'Adobe Firefly'],
    exportAndRights: {
      outputQuality: 'PNG / JPG (1024px+)',
      watermark: 'None',
      commercialUse: 'Allowed under Ideogram terms',
      bestTip: 'Put exact words in quotes inside your prompt and pick "Typography" or "Design" style tags for crisp lettering.',
    },
    tags: ['image', 'typography', 'poster', 'thumbnail', 'logo', 't-shirt', 'art', 'midjourney-alternative'],
    lastVerified: '2026-12-18',
    popularityScore: 93,
    quotaScore: 74,
    stillFreeVotes: 604,
    toolkitRoles: ['visual-assets'],
  },
  {
    id: 'leonardo-ai',
    name: 'Leonardo AI Free',
    tagline: 'All-in-one creative studio for game art, concept visuals, product shots, and style consistency.',
    description:
      'Generous daily renewing tokens let illustrators, marketers, and indie game creators render polished art using fine-tuned styles and prompt guidance.',
    url: 'https://leonardo.ai/pricing',
    category: 'Image & Art',
    audienceMode: 'creator',
    platform: 'Web & Mobile',
    freeTierSpec: '150 fast tokens/day · ~30 images',
    freeTierDetails: [
      '150 renewing tokens every 24 hours (unused daily tokens reset)',
      'Access to fine-tuned styles for game sprites, portraits, and product scenes',
      'Built-in prompt enhancer and basic image-to-image reference tools',
      'Zero watermark on exported images',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'Free generations are public on the community feed and advanced video/upscaler modes cost more tokens.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Works in Browser', 'Daily Free Credits'],
    freeAlternativeTo: ['Midjourney', 'Adobe Firefly', 'Runway'],
    exportAndRights: {
      outputQuality: 'PNG / JPG up to ~1K–1.5K',
      watermark: 'None',
      commercialUse: 'Allowed (public visibility on free)',
      bestTip: 'Use Lightning/Fast presets during exploration to get 4x more concepts from your 150 daily tokens.',
    },
    tags: ['image', 'art', 'game-art', 'concept-art', 'textures', 'illustration', 'midjourney-alternative'],
    lastVerified: '2026-12-18',
    popularityScore: 92,
    quotaScore: 88,
    stillFreeVotes: 579,
    toolkitRoles: ['visual-assets'],
  },
  {
    id: 'krea-ai',
    name: 'Krea AI Free',
    tagline: 'Real-time canvas sketching, image upscaling, and style-guided visual generation in your browser.',
    description:
      'Move shapes on a live canvas and watch AI render realistic imagery instantly—plus a beloved free enhancer that sharpens blurry photos and AI renders.',
    url: 'https://www.krea.ai/',
    category: 'Image & Art',
    audienceMode: 'creator',
    platform: 'Web',
    freeTierSpec: 'Daily compute reset · Upscaler',
    freeTierDetails: [
      'Free daily compute budget for Flux/real-time generation and upscaling',
      'Draw simple colored boxes/scribbles to control exact composition',
      'Built-in photo enhancer restores faces, textures, and lighting',
      'Logo illusion and pattern generator tools included',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'Free queue limits high-resolution 4K exports and short video runs during peak traffic.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Works in Browser', 'Daily Free Credits'],
    freeAlternativeTo: ['Magnific AI', 'Topaz Gigapixel', 'Midjourney'],
    exportAndRights: {
      outputQuality: 'PNG up to 2K (plan-capped)',
      watermark: 'None',
      commercialUse: 'Allowed under Krea terms',
      bestTip: 'Rough out placement in Figma or Excalidraw first, paste into Krea Realtime, and steer the final lighting live.',
    },
    tags: ['upscale', 'enhance', 'realtime', 'canvas', 'image', 'photo', 'art', 'magnific-alternative'],
    lastVerified: '2026-12-16',
    popularityScore: 87,
    quotaScore: 79,
    stillFreeVotes: 423,
    toolkitRoles: ['visual-assets'],
  },
  {
    id: 'playground-ai',
    name: 'Playground AI Free',
    tagline: 'Template-first design studio for stickers, t-shirts, social ads, logos, and quick edits.',
    description:
      'Combines AI image generation with ready-made layouts so anyone can swap text, restyle graphics, and export clean stickers or promo graphics fast.',
    url: 'https://playground.com/',
    category: 'Image & Art',
    audienceMode: 'creator',
    platform: 'Web & Mobile',
    freeTierSpec: '10 designs / 3-hr window',
    freeTierDetails: [
      'Renewing free allowance of template-based generations every 3 hours',
      'Curated templates for stickers, t-shirt prints, posters, and wallpapers',
      'Point-and-click color, mood, and element remixing',
      'Direct transparent-ready style workflows for merch and print',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'Rate-limited to small rolling batches; unlimited commercial downloads require a paid tier.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Works in Browser', 'Daily Free Credits'],
    freeAlternativeTo: ['Canva Pro', 'Midjourney', 'Kittl'],
    exportAndRights: {
      outputQuality: 'PNG / JPG standard web resolution',
      watermark: 'None',
      commercialUse: 'Allowed (review license for templates)',
      bestTip: 'Start from a sticker or social template instead of a blank prompt to get balanced spacing instantly.',
    },
    tags: ['stickers', 'merch', 't-shirt', 'posters', 'social', 'image', 'templates'],
    lastVerified: '2026-12-14',
    popularityScore: 80,
    quotaScore: 75,
    stillFreeVotes: 306,
    toolkitRoles: ['visual-assets'],
  },
  {
    id: 'microsoft-designer',
    name: 'Microsoft Designer',
    tagline: 'Fast zero-cost creator for invitations, social banners, background removal, and AI art.',
    description:
      'Simple browser app powered by a free Microsoft account featuring prompt-to-image, greeting cards, object erasing, and clean social templates.',
    url: 'https://designer.microsoft.com/',
    category: 'Image & Art',
    audienceMode: 'creator',
    platform: 'Web & Mobile',
    freeTierSpec: '15 boosts/day · free edits',
    freeTierDetails: [
      '15 daily fast image-generation boosts with a free Microsoft account',
      'Includes free background removal, generative erase, and restyle',
      'One-click resize presets for Instagram, YouTube, LinkedIn, and flyers',
      'No watermark added to downloaded PNGs',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'After 15 daily boosts run out, generation slows down noticeably; requires a Microsoft account.',
    constraints: ['No Credit Card', 'No Watermark', 'Works in Browser', 'Daily Free Credits'],
    freeAlternativeTo: ['Canva Pro', 'Adobe Firefly', 'Photoshop'],
    exportAndRights: {
      outputQuality: 'PNG / JPG up to 1024px+',
      watermark: 'None',
      commercialUse: 'Personal use / review Microsoft terms',
      bestTip: 'Pair its free background remover with Canva Free or Figma Starter for fast composite product graphics.',
    },
    tags: ['background-remover', 'social', 'invitations', 'image', 'editing', 'microsoft', 'photoshop-alternative'],
    lastVerified: '2026-12-15',
    popularityScore: 83,
    quotaScore: 81,
    stillFreeVotes: 348,
    toolkitRoles: ['visual-assets'],
  },
  {
    id: 'comfyui-local',
    name: 'ComfyUI Local',
    tagline: 'Unlimited offline node-based studio for Flux, SDXL, upscaling, and custom AI video workflows.',
    description:
      'Run open-weights image and video models straight on your own GPU with total privacy, zero credits, zero censorship filters, and repeatable node graphs.',
    url: 'https://www.comfy.org/',
    category: 'Image & Art',
    audienceMode: 'creator',
    platform: 'Local',
    freeTierSpec: 'Unlimited Local · Open Source',
    freeTierDetails: [
      '100% free GPL-3.0 desktop app and portable local web interface',
      'Zero credit limits, zero queues, and complete privacy on your own machine',
      'Supports FLUX, SDXL, ControlNet, inpainting, LoRAs, and open video models',
      'Drag-and-drop workflow PNGs reproduce exact lighting and styles every time',
    ],
    catchType: 'No CC',
    catchDetail: 'Requires a modern GPU (8GB+ VRAM recommended, or Apple Silicon 16GB+) and initial model downloads.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Open Source / Local'],
    freeAlternativeTo: ['Midjourney', 'Photoshop', 'Adobe Firefly'],
    exportAndRights: {
      outputQuality: 'Uncompressed PNG / EXR (any size)',
      watermark: 'None',
      commercialUse: 'Allowed (check chosen model license)',
      bestTip: 'Download the standalone ComfyUI Desktop installer to skip manual Python environment setup completely.',
    },
    tags: ['local', 'offline', 'flux', 'sdxl', 'controlnet', 'open-source', 'image', 'inpainting', 'midjourney-alternative'],
    lastVerified: '2026-12-19',
    popularityScore: 90,
    quotaScore: 100,
    stillFreeVotes: 592,
    toolkitRoles: ['visual-assets', 'local-creative'],
  },

  // =========================================================================
  // 4. Video & Motion (5)
  // =========================================================================
  {
    id: 'kling-ai',
    name: 'Kling AI Free',
    tagline: 'Lifelike text-to-video and image-to-video clips with smooth human motion and renewing credits.',
    description:
      'One of the highest-quality free motion generators available in the browser—great for B-roll, storyboard animatics, and animating still product photos.',
    url: 'https://klingai.com/',
    category: 'Video & Motion',
    audienceMode: 'creator',
    platform: 'Web',
    freeTierSpec: '66 credits/day · ~6 clips',
    freeTierDetails: [
      '66 free credits refreshed daily (enough for ~6 short standard clips)',
      'Supports both text-to-video and animating your own PNG/JPG frames',
      'Smooth camera pans and realistic physics on 5-second clips',
      'Works completely inside the browser with no GPU needed',
    ],
    catchType: 'Watermark',
    catchDetail: 'Free exports include a corner watermark and slower standard-mode rendering queues during peak hours.',
    constraints: ['No Credit Card', 'Works in Browser', 'Daily Free Credits'],
    freeAlternativeTo: ['Sora', 'Runway Standard', 'Pika Pro'],
    exportAndRights: {
      outputQuality: '720p MP4 (5s clips)',
      watermark: 'Corner Kling watermark on free',
      commercialUse: 'Personal / upgrade for clean rights',
      bestTip: 'Generate your hero frame in Ideogram or Leonardo first, then use Image-to-Video for 10x better consistency.',
    },
    tags: ['video', 'text-to-video', 'image-to-video', 'motion', 'b-roll', 'sora-alternative', 'clips'],
    lastVerified: '2026-12-17',
    popularityScore: 91,
    quotaScore: 83,
    stillFreeVotes: 518,
    toolkitRoles: ['video-gen'],
  },
  {
    id: 'runway-free',
    name: 'Runway Free',
    tagline: 'Cinematic AI video clips, camera motion brush, and creative timeline tools to test ideas free.',
    description:
      'Try Gen-series video generation, background removal, and stylized editing with a starter pack of free credits before committing to any video budget.',
    url: 'https://runwayml.com/pricing',
    category: 'Video & Motion',
    audienceMode: 'creator',
    platform: 'Web',
    freeTierSpec: '125 starter credits · one-time',
    freeTierDetails: [
      '125 one-time starter credits upon free signup (no card needed)',
      'Access to cinematic image-to-video and text-to-video models',
      'Includes starter editing utilities like green screen and slow-mo',
      '5GB free asset storage inside your browser workspace',
    ],
    catchType: 'Watermark',
    catchDetail: 'One-time credits do not refill monthly, and exported videos carry a Runway watermark at 720p.',
    constraints: ['No Credit Card', 'Works in Browser'],
    freeAlternativeTo: ['Premiere Pro', 'After Effects', 'Sora'],
    exportAndRights: {
      outputQuality: '720p MP4',
      watermark: 'Runway watermark on free exports',
      commercialUse: 'Personal evaluation on free tier',
      bestTip: 'Save your 125 credits strictly for hero shots and do all trimming/captions inside DaVinci Resolve or CapCut.',
    },
    tags: ['video', 'cinematic', 'filmmaking', 'motion', 'gen-3', 'green-screen', 'sora-alternative'],
    lastVerified: '2026-12-15',
    popularityScore: 88,
    quotaScore: 54,
    stillFreeVotes: 403,
    toolkitRoles: ['video-gen'],
  },
  {
    id: 'capcut-free',
    name: 'CapCut Free',
    tagline: 'Fast short-form video editor for Reels, TikToks, and YouTube Shorts with captions & templates.',
    description:
      'Cross-device editor combining timeline cutting, beat-synced templates, auto-captions (limited free runs), and social aspect ratios with zero learning curve.',
    url: 'https://www.capcut.com/',
    category: 'Video & Motion',
    audienceMode: 'creator',
    platform: 'Web & Mobile',
    freeTierSpec: 'Free timeline · capped AI fx',
    freeTierDetails: [
      'Free multi-track editing for desktop, mobile, and browser',
      'Clean 1080p vertical/horizontal exports without watermark when avoiding Pro assets',
      'Built-in voiceovers, keyframes, speed ramps, and beat markers',
      'Starter monthly allowance of auto-captions and noise cleanup',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'Many popular transitions, effects, and unlimited auto-captions have shifted behind the Pro diamond tag.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Works in Browser'],
    freeAlternativeTo: ['Premiere Pro', 'Final Cut Pro', 'Descript'],
    exportAndRights: {
      outputQuality: '1080p MP4 (no watermark on free assets)',
      watermark: 'None (unless using Pro effects/outro)',
      commercialUse: 'Allowed (watch music copyright)',
      bestTip: 'Toggle off the default trailing CapCut end card and check every effect icon for the Pro diamond before exporting.',
    },
    tags: ['video-editing', 'tiktok', 'reels', 'shorts', 'captions', 'subtitles', 'youtube', 'premiere-alternative'],
    lastVerified: '2026-12-16',
    popularityScore: 95,
    quotaScore: 80,
    stillFreeVotes: 678,
    toolkitRoles: ['video-edit', 'video-gen'],
  },
  {
    id: 'pika-free',
    name: 'Pika Free',
    tagline: 'Playful AI video effects, lip-sync clips, and stylized animations with monthly renewing credits.',
    description:
      'Quick browser tool for eye-catching social loops, animated product reveals, creative transitions, and fun visual effects without pro editing software.',
    url: 'https://pika.art/pricing',
    category: 'Video & Motion',
    audienceMode: 'creator',
    platform: 'Web',
    freeTierSpec: '80 credits/mo · Pikaffects',
    freeTierDetails: [
      '80 renewing credits every month for short clips and experiments',
      'Signature Pikaffects presets for stylized motion and transitions',
      'Supports animating uploaded portraits, logos, and product shots',
      'Simple web interface with zero downloads needed',
    ],
    catchType: 'Watermark',
    catchDetail: 'Exports include a Pika watermark on the free Basic tier and commercial rights require upgrading.',
    constraints: ['No Credit Card', 'Works in Browser'],
    freeAlternativeTo: ['After Effects', 'Runway', 'Sora'],
    exportAndRights: {
      outputQuality: '720p MP4',
      watermark: 'Pika watermark on free exports',
      commercialUse: 'Non-commercial on Basic free plan',
      bestTip: 'Test prompts at the shortest clip duration first so 80 monthly credits stretch across more social concepts.',
    },
    tags: ['video', 'effects', 'animation', 'social', 'loops', 'motion', 'pika'],
    lastVerified: '2026-12-13',
    popularityScore: 81,
    quotaScore: 62,
    stillFreeVotes: 287,
    toolkitRoles: ['video-gen'],
  },
  {
    id: 'davinci-resolve',
    name: 'DaVinci Resolve Free',
    tagline: 'Hollywood-grade video editing, color grading, VFX, and audio mixing — 100% free, no watermark.',
    description:
      'The single most generous desktop video suite ever released for free. Cuts 4K timelines at 60fps with Fairlight audio cleanup and Fusion motion graphics.',
    url: 'https://www.blackmagicdesign.com/products/davinciresolve',
    category: 'Video & Motion',
    audienceMode: 'creator',
    platform: 'Desktop',
    freeTierSpec: '4K 60fps · Zero Watermark',
    freeTierDetails: [
      'Full non-linear editor, color wheels, Fusion VFX, and Fairlight audio studio',
      'Exports up to Ultra HD 4K at 60fps with zero watermark or time limit',
      'Works 100% offline with zero accounts, subscriptions, or cloud credits',
      'Commercial YouTube, client, and film projects fully permitted',
    ],
    catchType: 'No CC',
    catchDetail: 'Heavier desktop install; neural-engine features like Magic Mask and Voice Isolation require Studio ($295 once).',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Open Source / Local'],
    freeAlternativeTo: ['Premiere Pro', 'Final Cut Pro', 'After Effects'],
    exportAndRights: {
      outputQuality: 'Up to 4K 60fps MP4 / MOV',
      watermark: 'None',
      commercialUse: 'Fully allowed',
      bestTip: 'Pair Resolve with free Adobe Podcast Enhance for clean dialog — you get studio-quality edits for $0.',
    },
    tags: ['video-editing', 'color-grading', '4k', 'youtube', 'offline', 'vfx', 'premiere-alternative', 'final-cut-alternative'],
    lastVerified: '2026-12-19',
    popularityScore: 96,
    quotaScore: 100,
    stillFreeVotes: 842,
    toolkitRoles: ['video-edit', 'local-media'],
  },

  // =========================================================================
  // 5. Audio & Music (5)
  // =========================================================================
  {
    id: 'suno-free',
    name: 'Suno Free',
    tagline: 'Generate full original songs with realistic vocals, lyrics, and instruments from a sentence.',
    description:
      'Turn any mood, joke, jingle, or lyric sheet into polished 2–4 minute songs across pop, lo-fi, rock, cinematic, or acoustic genres right in your browser.',
    url: 'https://suno.com/pricing',
    category: 'Audio & Music',
    audienceMode: 'creator',
    platform: 'Web & Mobile',
    freeTierSpec: '50 credits/day · ~10 songs',
    freeTierDetails: [
      '50 renewing credits every day (2 songs generated per 10-credit prompt)',
      'Full vocals, harmonies, chord progressions, and custom lyrics mode',
      'Download MP3 or shareable video card instantly',
      'Ideal for personal soundtracks, prototypes, and songwriting demos',
    ],
    catchType: 'Non-Commercial',
    catchDetail: 'Free songs belong to Suno and cannot be monetized or used commercially; upgrade to Pro for commercial rights.',
    constraints: ['No Credit Card', 'No Watermark', 'Works in Browser', 'Daily Free Credits'],
    freeAlternativeTo: ['Epidemic Sound', 'Artlist', 'Udio Pro'],
    exportAndRights: {
      outputQuality: 'MP3 stereo audio',
      watermark: 'No audible watermark',
      commercialUse: 'Non-commercial only on free tier',
      bestTip: 'Use Custom Mode with [Verse], [Chorus], and [Bridge] tags to get tight radio-ready song structure.',
    },
    tags: ['music', 'songs', 'vocals', 'audio', 'jingle', 'soundtrack', 'lo-fi', 'beat'],
    lastVerified: '2026-12-18',
    popularityScore: 94,
    quotaScore: 86,
    stillFreeVotes: 694,
    toolkitRoles: ['audio-music'],
  },
  {
    id: 'elevenlabs-free',
    name: 'ElevenLabs Free',
    tagline: 'Ultra-realistic AI voiceovers, dubbing, and sound effects across dozens of natural accents.',
    description:
      'Industry benchmark for lifelike narration, character voices, and crisp foley sound effects generated right inside the browser.',
    url: 'https://elevenlabs.io/pricing',
    category: 'Audio & Music',
    audienceMode: 'creator',
    platform: 'Web',
    freeTierSpec: '10K credits/mo · ~10 min voice',
    freeTierDetails: [
      '10,000 renewing monthly credits (~10 minutes of standard narration)',
      'Natural pacing, emotion, and multilingual speech synthesis',
      'Includes starter access to sound effect generation',
      'Instant MP3 downloads directly from the web studio',
    ],
    catchType: 'Non-Commercial',
    catchDetail: 'Free audio requires attributing ElevenLabs and is strictly for non-commercial use without a paid tier.',
    constraints: ['No Credit Card', 'No Watermark', 'Works in Browser'],
    freeAlternativeTo: ['Murf AI', 'Descript', 'WellSaid Labs'],
    exportAndRights: {
      outputQuality: 'MP3 speech / SFX',
      watermark: 'Attribution required on free',
      commercialUse: 'Non-commercial on free plan',
      bestTip: 'Edit your script tight before clicking Generate — punctuation and ellipses control breathing pauses for free.',
    },
    tags: ['voiceover', 'tts', 'narration', 'speech', 'audio', 'sfx', 'podcast', 'dubbing'],
    lastVerified: '2026-12-17',
    popularityScore: 93,
    quotaScore: 72,
    stillFreeVotes: 611,
    toolkitRoles: ['audio-music'],
  },
  {
    id: 'udio-free',
    name: 'Udio Free',
    tagline: 'High-fidelity AI music composer known for rich studio instrumentation and stem experimentation.',
    description:
      'Strong alternative to Suno with particularly crisp rock, jazz, electronic, and acoustic production plus section-by-section song extending.',
    url: 'https://www.udio.com/pricing',
    category: 'Audio & Music',
    audienceMode: 'creator',
    platform: 'Web',
    freeTierSpec: '10 credits/day · 100/mo cap',
    freeTierDetails: [
      '10 daily credits (plus monthly cap) for testing studio-grade tracks',
      'Strong prompt adherence for niche genres and instrumental beds',
      'Extend clips forward or add intros/outros smoothly',
      'Zero installation required — browser-native generation',
    ],
    catchType: 'Non-Commercial',
    catchDetail: 'Requires attribution and forbids commercial monetization on the free plan; downloads have platform limits.',
    constraints: ['No Credit Card', 'No Watermark', 'Works in Browser', 'Daily Free Credits'],
    freeAlternativeTo: ['Suno Pro', 'Epidemic Sound', 'Artlist'],
    exportAndRights: {
      outputQuality: 'MP3 stereo',
      watermark: 'Attribution required',
      commercialUse: 'Non-commercial on free plan',
      bestTip: 'Check "Instrumental" when making background music for videos so vocals never clash with your voiceover.',
    },
    tags: ['music', 'instrumental', 'songs', 'audio', 'composer', 'soundtrack', 'suno-alternative'],
    lastVerified: '2026-12-14',
    popularityScore: 84,
    quotaScore: 68,
    stillFreeVotes: 356,
    toolkitRoles: ['audio-music'],
  },
  {
    id: 'adobe-podcast',
    name: 'Adobe Podcast Enhance',
    tagline: 'One-click AI speech cleanup that makes laptop or phone audio sound like a studio mic.',
    description:
      'Removes room echo, AC hum, street traffic, and muffled tone automatically—essential for podcasters, YouTubers, students, and remote presenters.',
    url: 'https://podcast.adobe.com/enhance',
    category: 'Audio & Music',
    audienceMode: 'creator',
    platform: 'Web',
    freeTierSpec: '1 hr audio/day · 30 min max',
    freeTierDetails: [
      'Up to 1 full hour of enhanced speech processed daily for free',
      'Handles WAV/MP3 files up to 30 minutes and 500MB per upload',
      'Dramatically strips echo, fan noise, and room reverb in one pass',
      'No watermark added to cleaned audio downloads',
    ],
    catchType: 'No CC',
    catchDetail: 'Strength slider adjustment and bulk/video file uploads require Adobe Express Premium.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Works in Browser', 'Daily Free Credits'],
    freeAlternativeTo: ['Krisp', 'iZotope RX', 'Descript Studio Sound'],
    exportAndRights: {
      outputQuality: 'Clean WAV download',
      watermark: 'None',
      commercialUse: 'Allowed for your own recordings',
      bestTip: 'Extract just the audio track as WAV from your video editor, enhance it here, and drop it back onto the timeline.',
    },
    tags: ['podcast', 'noise-removal', 'audio', 'voice', 'mic', 'cleanup', 'youtube', 'studio'],
    lastVerified: '2026-12-16',
    popularityScore: 89,
    quotaScore: 87,
    stillFreeVotes: 503,
    toolkitRoles: ['audio-music', 'video-edit'],
  },
  {
    id: 'audacity-openvino',
    name: 'Audacity + OpenVINO AI',
    tagline: 'Open-source audio editor with free offline AI stem splitting, noise suppression, and Whisper.',
    description:
      'Classic multi-track audio editor supercharged with local AI plugins for vocal isolation, music generation, and accurate offline transcription.',
    url: 'https://www.audacityteam.org/',
    category: 'Audio & Music',
    audienceMode: 'creator',
    platform: 'Local',
    freeTierSpec: 'Unlimited Local · Open Source',
    freeTierDetails: [
      '100% free GPL audio editor with zero subscriptions or cloud caps',
      'Free OpenVINO plugin pack adds offline vocal/stem separation and noise removal',
      'Offline Whisper transcription generates subtitles right on your PC',
      'Commercial podcasts, music, and game sound effects fully allowed',
    ],
    catchType: 'No CC',
    catchDetail: 'Classic desktop UI; AI plugin pack is easiest on Windows/Linux (macOS users can use native effects + external Whisper).',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Open Source / Local'],
    freeAlternativeTo: ['Adobe Audition', 'iZotope RX', 'Lalal.ai'],
    exportAndRights: {
      outputQuality: 'Uncompressed WAV, FLAC, MP3',
      watermark: 'None',
      commercialUse: 'Fully allowed',
      bestTip: 'Use the Stem Separation effect to pull clean background instrumentals or isolate dialog without online upload limits.',
    },
    tags: ['audio', 'podcast', 'stems', 'transcription', 'offline', 'open-source', 'sound-fx', 'audition-alternative'],
    lastVerified: '2026-12-15',
    popularityScore: 85,
    quotaScore: 100,
    stillFreeVotes: 419,
    toolkitRoles: ['audio-music', 'video-edit', 'local-media'],
  },

  // =========================================================================
  // 6. 3D & Assets (5)
  // =========================================================================
  {
    id: 'meshy-free',
    name: 'Meshy Free',
    tagline: 'Generate textured 3D models from text or a single reference photo in under a minute.',
    description:
      'Rapid browser-based 3D creation for indie game props, product mockups, AR previews, and concept prototyping without sculpting everything from scratch.',
    url: 'https://www.meshy.ai/pricing',
    category: '3D & Assets',
    audienceMode: 'creator',
    platform: 'Web',
    freeTierSpec: '100 credits/mo · 10 downloads',
    freeTierDetails: [
      '100 renewing credits/month with 10 free model downloads',
      'Supports text-to-3D, image-to-3D, and AI PBR texture painting',
      'Exports GLB, OBJ, and FBX ready for Blender, Unity, Godot, or Three.js',
      'Preview lighting and topology directly in your browser',
    ],
    catchType: 'Non-Commercial',
    catchDetail: 'Free exports use CC BY 4.0 attribution and public gallery visibility; private/full IP requires Pro.',
    constraints: ['No Credit Card', 'No Watermark', 'Works in Browser'],
    freeAlternativeTo: ['Cinema 4D', 'Substance 3D', 'TurboSquid'],
    exportAndRights: {
      outputQuality: 'GLB / OBJ / FBX textured mesh',
      watermark: 'CC BY 4.0 attribution on free',
      commercialUse: 'CC BY 4.0 (credit Meshy)',
      bestTip: 'Upload a clean front-view reference rendered on a white background in Recraft or Ideogram for crisp geometry.',
    },
    tags: ['3d', 'glb', 'game-dev', 'assets', 'text-to-3d', 'textures', 'unity', 'blender'],
    lastVerified: '2026-12-16',
    popularityScore: 86,
    quotaScore: 71,
    stillFreeVotes: 378,
    toolkitRoles: ['3d-assets'],
  },
  {
    id: 'tripo-3d',
    name: 'Tripo 3D Free',
    tagline: 'Fast image-to-3D mesh generator turning sketches and concept art into game-ready GLBs.',
    description:
      'Known for fast turnaround and surprisingly clean silhouettes on characters, props, and stylized low-poly assets straight from a prompt or photo.',
    url: 'https://www.tripo3d.ai/',
    category: '3D & Assets',
    audienceMode: 'creator',
    platform: 'Web',
    freeTierSpec: '200 credits/mo · ~10 meshes',
    freeTierDetails: [
      'Free monthly credits for text-to-3D and single-image-to-3D meshes',
      'Includes quick preview rigging and stylized texture presets',
      'Clean GLB export imports smoothly into Blender, Godot, and web games',
      'Zero GPU needed — renders in seconds in the cloud',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'Free plan limits private downloads and high-resolution quad retopology.',
    constraints: ['No Credit Card', 'No Watermark', 'Works in Browser'],
    freeAlternativeTo: ['ZBrush', 'TurboSquid', 'Meshy Pro'],
    exportAndRights: {
      outputQuality: 'GLB / OBJ mesh',
      watermark: 'None on mesh file',
      commercialUse: 'Review free attribution terms',
      bestTip: 'Use Blender’s Decimate modifier after importing to trim triangle count cleanly for 60fps browser games.',
    },
    tags: ['3d', 'image-to-3d', 'glb', 'low-poly', 'game-assets', 'character', 'threejs'],
    lastVerified: '2026-12-15',
    popularityScore: 81,
    quotaScore: 74,
    stillFreeVotes: 294,
    toolkitRoles: ['3d-assets'],
  },
  {
    id: 'spline-free',
    name: 'Spline Free',
    tagline: 'Browser-first 3D design tool to build interactive web scenes, icons, and physics embeds.',
    description:
      'Think Figma meets 3D — build glossy hero graphics, interactive landing-page globes, and mouse-reactive scenes with starter AI style/texture helpers.',
    url: 'https://spline.design/pricing',
    category: '3D & Assets',
    audienceMode: 'creator',
    platform: 'Web',
    freeTierSpec: 'Unlimited personal 3D files',
    freeTierDetails: [
      'Unlimited personal 3D scenes with browser-based real-time editor',
      'Publish interactive public URLs or embed directly into Framer/React sites',
      'Includes starter materials, lighting presets, and basic animation states',
      'Free community library of remixable 3D icons and scenes',
    ],
    catchType: 'Watermark',
    catchDetail: 'Embedded web exports show a "Built with Spline" corner logo unless upgraded to a paid plan.',
    constraints: ['No Credit Card', 'Commercial Use OK', 'Works in Browser'],
    freeAlternativeTo: ['Cinema 4D', 'Three.js Studio', 'KeyShot'],
    exportAndRights: {
      outputQuality: 'WebGL embed, PNG/JPG renders',
      watermark: 'Spline logo badge on free web embeds',
      commercialUse: 'Allowed for portfolios & sites',
      bestTip: 'Export static hero PNG renders for landing pages to avoid the web embed badge and keep page loads instant.',
    },
    tags: ['3d', 'webgl', 'interactive', 'landing-page', 'icons', 'design', 'spline'],
    lastVerified: '2026-12-15',
    popularityScore: 87,
    quotaScore: 84,
    stillFreeVotes: 441,
    toolkitRoles: ['3d-assets', 'ui-design'],
  },
  {
    id: 'blender',
    name: 'Blender',
    tagline: 'Pro-level open-source 3D modeling, sculpting, animation, and rendering suite — free forever.',
    description:
      'Used by indie studios and Oscar-winning films alike. Zero paywalls, zero cloud limits, and a massive ecosystem of free add-ons and tutorials.',
    url: 'https://www.blender.org/',
    category: '3D & Assets',
    audienceMode: 'creator',
    platform: 'Local',
    freeTierSpec: 'Unlimited Local · GPL Free',
    freeTierDetails: [
      'Full modeling, sculpting, UV unwrapping, rigging, simulation, and Cycles rendering',
      '100% free and open source forever with zero account or watermark',
      'Ideal companion to clean up and re-texture meshes from Meshy or Tripo',
      'Exports GLTF/GLB, FBX, OBJ, USD, and 4K MP4 animations',
    ],
    catchType: 'No CC',
    catchDetail: 'Steeper learning curve than browser generators and runs on your own CPU/GPU.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Open Source / Local'],
    freeAlternativeTo: ['Cinema 4D', 'Maya', '3ds Max', 'ZBrush'],
    exportAndRights: {
      outputQuality: 'GLB, FBX, USD, 4K+ EXR/MP4',
      watermark: 'None',
      commercialUse: 'Fully allowed (you own 100%)',
      bestTip: 'Use AI 3D generators for rough blockouts, then fix UVs, lighting, and shading inside Blender for pro results.',
    },
    tags: ['3d', 'modeling', 'animation', 'rendering', 'open-source', 'game-dev', 'offline', 'cinema4d-alternative'],
    lastVerified: '2026-12-19',
    popularityScore: 95,
    quotaScore: 100,
    stillFreeVotes: 798,
    toolkitRoles: ['3d-assets', 'local-creative', 'local-media'],
  },
  {
    id: 'polycam-free',
    name: 'Polycam Free',
    tagline: 'Turn phone photos and videos into 3D scans of real-world rooms, furniture, and products.',
    description:
      'Photogrammetry and Gaussian Splatting on web and mobile—capture real objects cleanly instead of modeling complex textures by hand.',
    url: 'https://poly.cam/pricing',
    category: '3D & Assets',
    audienceMode: 'creator',
    platform: 'Web & Mobile',
    freeTierSpec: 'Unlimited view · GLTF scans',
    freeTierDetails: [
      'Free photogrammetry and LiDAR scanning on iOS, Android, and Web',
      'Export basic GLTF/GLB meshes and shareable 3D web links',
      'Explore and inspect thousands of community 3D captures',
      'Great for indie game props, interior mockups, and e-commerce demos',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'High-detail raw OBJ/FBX/USDZ export formats and large cloud capture batches require a paid subscription.',
    constraints: ['No Credit Card', 'No Watermark', 'Works in Browser'],
    freeAlternativeTo: ['RealityCapture', 'Matterport', 'Sketchfab Pro'],
    exportAndRights: {
      outputQuality: 'GLTF/GLB & web viewer embed',
      watermark: 'None on GLB export',
      commercialUse: 'Allowed for your own scans',
      bestTip: 'Shoot in bright, overcast outdoor light with steady overlapping loops for clean scans on your first try.',
    },
    tags: ['3d-scan', 'lidar', 'photogrammetry', 'ar', 'mobile', 'splats', 'assets'],
    lastVerified: '2026-12-12',
    popularityScore: 77,
    quotaScore: 69,
    stillFreeVotes: 239,
    toolkitRoles: ['3d-assets'],
  },

  // =========================================================================
  // 7. Writing & Slides (5)
  // =========================================================================
  {
    id: 'gamma-free',
    name: 'Gamma Free',
    tagline: 'Generate polished presentation decks, one-pagers, and visual docs from a simple outline.',
    description:
      'Turns rough notes or pasted documents into clean, modern slide decks with consistent layouts, charts, and visuals in under 60 seconds.',
    url: 'https://gamma.app/pricing',
    category: 'Writing & Slides',
    audienceMode: 'general',
    platform: 'Web',
    freeTierSpec: '400 starter credits · up to 10 slides',
    freeTierDetails: [
      '400 free credits on signup (generates ~10 full decks or docs)',
      'Up to 10 cards/slides per AI-generated presentation',
      'Export directly to PDF or editable PowerPoint (.pptx)',
      'Dozens of tasteful dark and light typography themes included',
    ],
    catchType: 'Watermark',
    catchDetail: 'Free exports display a small "Made with Gamma" badge and credits do not automatically refill monthly.',
    constraints: ['No Credit Card', 'Commercial Use OK', 'Works in Browser'],
    freeAlternativeTo: ['PowerPoint', 'Pitch', 'Beautiful.ai'],
    exportAndRights: {
      outputQuality: 'PDF, PPTX, shareable web deck',
      watermark: '"Made with Gamma" corner badge',
      commercialUse: 'Allowed for pitches & class decks',
      bestTip: 'Export as .pptx and open in Google Slides or Keynote if you want to remove the corner badge or tweak charts.',
    },
    tags: ['slides', 'presentations', 'pitch-deck', 'powerpoint-alternative', 'docs', 'student', 'marketing'],
    lastVerified: '2026-12-17',
    popularityScore: 91,
    quotaScore: 73,
    stillFreeVotes: 547,
    toolkitRoles: ['slides-diagrams'],
  },
  {
    id: 'napkin-ai',
    name: 'Napkin AI Free',
    tagline: 'Paste any paragraph and automatically turn key ideas into clean infographics and diagrams.',
    description:
      'Built for bloggers, teachers, founders, and slide makers who hate manually lining up boxes and arrows for visual explainers.',
    url: 'https://www.napkin.ai/',
    category: 'Writing & Slides',
    audienceMode: 'general',
    platform: 'Web',
    freeTierSpec: '500 AI credits/wk · SVG/PNG',
    freeTierDetails: [
      '500 renewing AI visual credits every week on the free plan',
      'Converts pasted notes into flowcharts, timelines, mind maps, and quadrants',
      'Customizable fonts, icons, and color palettes inside the browser',
      'Clean PNG and SVG downloads for slides, articles, and LinkedIn posts',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'Weekly credit cap limits heavy bulk generation; custom brand-kit locking requires a paid tier.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Works in Browser', 'Daily Free Credits'],
    freeAlternativeTo: ['Lucidchart', 'Whimsical', 'Canva Pro'],
    exportAndRights: {
      outputQuality: 'SVG, PNG, PDF',
      watermark: 'None on free exports',
      commercialUse: 'Allowed for blogs, decks & docs',
      bestTip: 'Write bullet points summarizing a process first — Napkin picks sharper icons and flows from concise bullets.',
    },
    tags: ['infographics', 'diagrams', 'charts', 'slides', 'linkedin', 'blogging', 'visuals'],
    lastVerified: '2026-12-16',
    popularityScore: 86,
    quotaScore: 82,
    stillFreeVotes: 429,
    toolkitRoles: ['slides-diagrams', 'writing-polish'],
  },
  {
    id: 'grammarly-free',
    name: 'Grammarly Free',
    tagline: 'Instant spelling, punctuation, clarity, and tone checks everywhere you write online.',
    description:
      'Lightweight browser and desktop writing assistant offering core grammar correction and 100 monthly generative AI rewrites for emails and essays.',
    url: 'https://www.grammarly.com/plans',
    category: 'Writing & Slides',
    audienceMode: 'general',
    platform: 'Web & Mobile',
    freeTierSpec: 'Unlimited grammar · 100 AI prompts/mo',
    freeTierDetails: [
      'Unlimited real-time spelling, grammar, and punctuation checks',
      '100 monthly AI rewrite/drafting prompts included at $0',
      'Works inline across Gmail, Google Docs, Slack, Notion, and browsers',
      'Built-in tone detector flags overly blunt or wordy messages',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'Full-sentence clarity rewrites, plagiarism checking, and extra AI prompts require a Pro plan.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Works in Browser'],
    freeAlternativeTo: ['ProWritingAid', 'QuillBot', 'Jasper'],
    exportAndRights: {
      outputQuality: 'Inline editing across web apps',
      watermark: 'None',
      commercialUse: 'Allowed',
      bestTip: 'Save the 100 monthly AI prompts for tightening tough email intros rather than routine typo fixes.',
    },
    tags: ['writing', 'grammar', 'emails', 'essays', 'proofreading', 'student', 'editing'],
    lastVerified: '2026-12-15',
    popularityScore: 90,
    quotaScore: 84,
    stillFreeVotes: 486,
    toolkitRoles: ['writing-polish', 'writing-chat'],
  },
  {
    id: 'excalidraw',
    name: 'Excalidraw',
    tagline: 'Fast open-source hand-drawn whiteboard for diagrams, wireframes, mind maps, and study flows.',
    description:
      'Open instantly with zero signup. Sketch product architectures, presentation diagrams, and rough layouts that look effortlessly clear and human.',
    url: 'https://excalidraw.com/',
    category: 'Writing & Slides',
    audienceMode: 'general',
    platform: 'Web',
    freeTierSpec: 'Unlimited boards · Open Source',
    freeTierDetails: [
      'Free MIT-licensed whiteboard with zero account or credit card required',
      'Live multiplayer collaboration rooms and end-to-end encrypted share links',
      'Huge free community icon libraries (AWS, UI shapes, stick figures, UML)',
      'Clean SVG, PNG, and clipboard exports with optional transparent background',
    ],
    catchType: 'No CC',
    catchDetail: 'Cloud-saved folder organization and persistent workspace history require Excalidraw+ (local files are free forever).',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Works in Browser', 'Open Source / Local'],
    freeAlternativeTo: ['Miro', 'Lucidchart', 'FigJam'],
    exportAndRights: {
      outputQuality: 'SVG, PNG, .excalidraw JSON',
      watermark: 'None',
      commercialUse: 'Fully allowed',
      bestTip: 'Export with "Embed scene" enabled so any PNG diagram stays 100% editable when dragged back into Excalidraw.',
    },
    tags: ['whiteboard', 'diagrams', 'wireframe', 'mind-map', 'open-source', 'miro-alternative', 'notes'],
    lastVerified: '2026-12-18',
    popularityScore: 92,
    quotaScore: 100,
    stillFreeVotes: 632,
    toolkitRoles: ['slides-diagrams', 'local-notes'],
  },
  {
    id: 'obsidian-free',
    name: 'Obsidian Personal',
    tagline: 'Private offline Markdown knowledge base and note graph — free for personal and commercial use.',
    description:
      'Your notes stay as plain local files on your own device forever. Connects thousands of free community plugins including local Ollama & AI summarizers.',
    url: 'https://obsidian.md/',
    category: 'Writing & Slides',
    audienceMode: 'general',
    platform: 'Desktop',
    freeTierSpec: 'Unlimited local vaults · $0 forever',
    freeTierDetails: [
      'Free for both personal AND commercial work with zero seat fees',
      '100% offline plain-text Markdown files you own permanently',
      'Canvas whiteboard, backlinks, graph view, and 1,500+ free plugins',
      'Optional free AI copilots via BYOK or local Ollama plugins',
    ],
    catchType: 'No CC',
    catchDetail: 'Built-in encrypted cross-device Sync is paid, though iCloud, Syncthing, or Git sync works free.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Open Source / Local'],
    freeAlternativeTo: ['Notion Plus', 'Roam Research', 'Evernote'],
    exportAndRights: {
      outputQuality: 'Plain Markdown, PDF, Canvas JSON',
      watermark: 'None',
      commercialUse: 'Fully allowed',
      bestTip: 'Install the Smart Connections or Copilot plugin and point it at local Ollama for private Q&A over all your notes.',
    },
    tags: ['notes', 'knowledge-base', 'markdown', 'student', 'offline', 'privacy', 'notion-alternative', 'writing'],
    lastVerified: '2026-12-19',
    popularityScore: 93,
    quotaScore: 100,
    stillFreeVotes: 671,
    toolkitRoles: ['writing-polish', 'local-notes'],
  },

  // =========================================================================
  // 8. Coding & App Builders (6)
  // =========================================================================
  {
    id: 'v0-free',
    name: 'v0 Free',
    tagline: 'Prompt-to-UI builder generating crisp Tailwind/React components and live web previews.',
    description:
      'Describe a landing page, pricing table, dashboard, or interactive calculator and watch v0 render responsive, production-ready UI code you can publish in one click.',
    url: 'https://v0.dev/',
    category: 'Coding & App Builders',
    audienceMode: 'developer',
    platform: 'Web',
    freeTierSpec: '$5/mo free credits · 7 msg/day',
    freeTierDetails: [
      'Starter monthly free credit grant for building and previewing React UIs',
      'Clean responsive styling built with modern accessible components',
      'One-click copy code or deploy straight to a free Vercel preview URL',
      'Great bridge for designers turning concepts into real interactive sites',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'Complex multi-file apps burn starter credits quickly; daily message caps apply on the free tier.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Works in Browser', 'Daily Free Credits'],
    freeAlternativeTo: ['Webflow', 'Cursor Pro', 'Bolt Pro'],
    quickStartLabel: 'Paste generated UI',
    quickStartSnippet: `# Click "Add to Codebase" inside v0 to copy the ready-made CLI command:
npx shadcn@latest add "https://v0.dev/chat/b/<your-component>"`,
    tags: ['ui-builder', 'react', 'nextjs', 'frontend', 'tailwind', 'no-code', 'prototype', 'vercel'],
    lastVerified: '2026-12-17',
    popularityScore: 92,
    quotaScore: 71,
    stillFreeVotes: 566,
    toolkitRoles: ['coding-agent', 'site-hosting', 'ui-design'],
  },
  {
    id: 'lovable-free',
    name: 'Lovable Free',
    tagline: 'Plain-English prompt-to-fullstack app builder with live previews, Supabase hookup, and GitHub sync.',
    description:
      'Tell Lovable what app you want to build in everyday English — it designs the UI, wires up state, and publishes a shareable link in minutes.',
    url: 'https://lovable.dev/pricing',
    category: 'Coding & App Builders',
    audienceMode: 'developer',
    platform: 'Web',
    freeTierSpec: '5 credits/day · 30/mo max',
    freeTierDetails: [
      '5 daily renewing build messages (up to 30/month on the free plan)',
      'Direct two-way GitHub sync and one-click Supabase database integration',
      'Instant public preview link to share working prototypes with friends',
      'Full code ownership exported to your own repository',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'Free projects are public and capped at 5 daily credits; custom domains require a paid subscription.',
    constraints: ['No Credit Card', 'No Watermark', 'Works in Browser', 'Daily Free Credits'],
    freeAlternativeTo: ['Bubble', 'Replit Core', 'Webflow'],
    quickStartLabel: 'Export via GitHub',
    quickStartSnippet: `# Connect GitHub inside Lovable to pull the full Vite/React repo locally:
git clone https://github.com/<you>/<project>.git && npm install`,
    tags: ['no-code', 'app-builder', 'vibe-coding', 'prototype', 'saas', 'frontend', 'supabase'],
    lastVerified: '2026-12-16',
    popularityScore: 90,
    quotaScore: 68,
    stillFreeVotes: 492,
    toolkitRoles: ['coding-agent', 'site-hosting'],
  },
  {
    id: 'bolt-new',
    name: 'Bolt.new Free',
    tagline: 'Zero-setup browser IDE that scaffolds, installs packages, runs, and deploys full apps from prompts.',
    description:
      'Runs an entire Node.js runtime inside your browser tab via WebContainers so anyone can prompt, tweak, and preview apps with zero local installation.',
    url: 'https://bolt.new/pricing',
    category: 'Coding & App Builders',
    audienceMode: 'developer',
    platform: 'Web',
    freeTierSpec: '300K tokens/day · 1M/mo',
    freeTierDetails: [
      '300,000 daily free tokens (up to 1,000,000 tokens per month)',
      'Full live terminal, preview browser, and dependency installer inside your tab',
      'One-click deploy to Netlify or download the entire project as a ZIP',
      'Supports React, Vue, Astro, Vite, and lightweight web games',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'Large multi-file rewrites consume daily tokens quickly; avoid regenerating untouched files repeatedly.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Works in Browser', 'Daily Free Credits'],
    freeAlternativeTo: ['Replit Core', 'StackBlitz Pro', 'Cursor Pro'],
    quickStartLabel: 'Run exported project locally',
    quickStartSnippet: `# After downloading ZIP from Bolt.new:
npm install && npm run dev`,
    tags: ['vibe-coding', 'app-builder', 'browser-ide', 'webcontainers', 'prototype', 'no-code'],
    lastVerified: '2026-12-16',
    popularityScore: 89,
    quotaScore: 76,
    stillFreeVotes: 478,
    toolkitRoles: ['coding-agent', 'site-hosting'],
  },
  {
    id: 'google-antigravity',
    name: 'Google Antigravity',
    tagline: 'Agent-first IDE with autonomous planning, multi-file editing, terminal, and live browser testing.',
    description:
      'Free individual tier for shipping real software end-to-end. Dispatches coding agents, visually checks your running app, and integrates cleanly with MCP tools.',
    url: 'https://antigravity.google/',
    docsUrl: 'https://antigravity.google/docs/plans/',
    category: 'Coding & App Builders',
    audienceMode: 'developer',
    platform: 'CLI / IDE',
    freeTierSpec: 'Agentic IDE · Free Individual',
    freeTierDetails: [
      'Free individual plan with access to multi-step autonomous coding agents',
      'Built-in terminal execution, visual browser verification, and artifacts',
      'Supports custom skills, workspace rules, and MCP server tools',
      'High-speed inline tab autocomplete and diff review included',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'The individual plan includes a baseline usage quota that refreshes weekly.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK'],
    freeAlternativeTo: ['Cursor Pro', 'Windsurf Pro', 'GitHub Copilot Pro'],
    freeModels: ['gemini-2.5-pro', 'gemini-2.5-flash'],
    quickStartLabel: 'Open workspace',
    quickStartSnippet: `agy ./my-project
# Sign in with a personal Google account — no billing required`,
    tags: ['ide', 'agent', 'mcp', 'browser', 'autocomplete', 'google', 'editor', 'cursor-alternative'],
    lastVerified: '2026-12-19',
    popularityScore: 96,
    quotaScore: 92,
    stillFreeVotes: 704,
    toolkitRoles: ['coding-agent'],
  },
  {
    id: 'gemini-cli',
    name: 'Gemini CLI',
    tagline: 'Open-source terminal coding agent with MCP support, live web search, and a huge free daily cap.',
    description:
      'Apache-2.0 command-line agent that reads/writes local repositories, runs shell tests, and connects to MCP tools directly inside any terminal.',
    url: 'https://github.com/google-gemini/gemini-cli',
    docsUrl: 'https://github.com/google-gemini/gemini-cli#readme',
    category: 'Coding & App Builders',
    audienceMode: 'developer',
    platform: 'CLI / IDE',
    freeTierSpec: '1,000 req/day · 60 RPM',
    freeTierDetails: [
      '1,000 free model requests/day via personal Google account login',
      '60 requests/minute ceiling with 1M-token repository context window',
      'Apache-2.0 open source with built-in file, shell, and web search tools',
      'Supports GEMINI.md instructions and custom MCP servers',
    ],
    catchType: 'No CC',
    catchDetail: 'Requires Node.js 20+ installed locally and a one-time browser login on first launch.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Daily Free Credits', 'Open Source / Local'],
    freeAlternativeTo: ['Claude Code', 'Cursor Pro', 'GitHub Copilot'],
    freeModels: ['gemini-2.5-pro', 'gemini-2.5-flash'],
    quickStartLabel: 'Install & run',
    quickStartSnippet: `npm install -g @google/gemini-cli
gemini`,
    tags: ['cli', 'terminal', 'agent', 'apache-2', 'mcp', 'gemini', 'coding', 'claude-code-alternative'],
    lastVerified: '2026-12-18',
    popularityScore: 94,
    quotaScore: 95,
    stillFreeVotes: 641,
    toolkitRoles: ['coding-agent'],
  },
  {
    id: 'roo-code',
    name: 'Roo Code',
    tagline: 'Open-source VS Code autonomous agent with custom Architect/Code modes and 100% BYOK.',
    description:
      'Extension built for builders who want transparent diffs, file/shell approvals, MCP support, and the freedom to plug in free Gemini, Groq, OpenRouter, or local Ollama models.',
    url: 'https://roocode.com/',
    docsUrl: 'https://docs.roocode.com/',
    category: 'Coding & App Builders',
    audienceMode: 'developer',
    platform: 'CLI / IDE',
    freeTierSpec: '100% Free OSS · Unlimited BYOK',
    freeTierDetails: [
      'No subscription, telemetry lock-in, or per-seat licensing fees',
      'Custom agent modes (Architect, Code, Debug, Orchestrator) + MCP client',
      'Works seamlessly with free endpoints: Ollama, Gemini API, Groq, OpenRouter',
      'Granular approval toggles for edits, shell commands, and browser actions',
    ],
    catchType: 'No CC',
    catchDetail: 'Extension is completely free; bring your own free API key or run models locally with Ollama.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Open Source / Local'],
    freeAlternativeTo: ['Cursor Pro', 'GitHub Copilot Pro', 'Devin'],
    quickStartLabel: 'Install VS Code extension',
    quickStartSnippet: `code --install-extension RooVeterinaryInc.roo-cline`,
    tags: ['vscode', 'extension', 'byok', 'agent', 'mcp', 'open-source', 'cline', 'cursor-alternative'],
    lastVerified: '2026-12-16',
    popularityScore: 90,
    quotaScore: 98,
    stillFreeVotes: 512,
    toolkitRoles: ['coding-agent'],
  },

  // =========================================================================
  // 9. APIs & Infra (10)
  // =========================================================================
  {
    id: 'google-ai-studio',
    name: 'Google AI Studio (Gemini API)',
    tagline: 'Generous daily REST & OpenAI-compatible API keys for Gemini Flash and Pro with 1M+ context.',
    description:
      'Direct API keys with no billing account required—great for prototypes, structured JSON extraction, tool calling, and multimodal app backends at $0.',
    url: 'https://aistudio.google.com/',
    docsUrl: 'https://ai.google.dev/gemini-api/docs/rate-limits',
    category: 'APIs & Infra',
    audienceMode: 'developer',
    platform: 'API / Cloud',
    freeTierSpec: '1,000 req/day · 250K TPM',
    freeTierDetails: [
      'Up to 1,000 requests/day on Flash-tier models (15 RPM typical baseline)',
      '250,000 input tokens/minute with 1M-token context window support',
      'OpenAI-compatible endpoint, JSON mode, and function calling included',
      'Free tier keys never accrue charges without enabling billing',
    ],
    catchType: 'No CC',
    catchDetail: 'Prompts on the free tier may be used to improve Google products; enable paid billing for zero-training privacy.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Daily Free Credits'],
    freeAlternativeTo: ['OpenAI API', 'Anthropic API'],
    freeModels: ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-pro'],
    quickStartLabel: 'cURL quick test',
    quickStartSnippet: `curl "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=$GEMINI_API_KEY" \\
  -H 'Content-Type: application/json' \\
  -d '{"contents":[{"parts":[{"text":"Return hello in JSON"}]}]}'`,
    apiEndpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    tags: ['gemini', 'llm', 'api', 'rest', 'multimodal', 'json-mode', 'function-calling', 'google'],
    lastVerified: '2026-12-18',
    popularityScore: 98,
    quotaScore: 92,
    stillFreeVotes: 742,
    toolkitRoles: ['inference-api'],
  },
  {
    id: 'openrouter-free',
    name: 'OpenRouter (:free)',
    tagline: 'Single OpenAI-compatible router giving free access to dozens of open-weights LLMs.',
    description:
      'Swap between DeepSeek, Llama, Qwen, and Mistral :free models with one API key and zero code rewrites.',
    url: 'https://openrouter.ai/models?max_price=0',
    docsUrl: 'https://openrouter.ai/docs/limits',
    category: 'APIs & Infra',
    audienceMode: 'developer',
    platform: 'API / Cloud',
    freeTierSpec: '50 req/day · 20 RPM',
    freeTierDetails: [
      '50 free requests/day across :free model routes with zero balance',
      '20 requests/minute ceiling on community-served zero-price models',
      'Drop-in OpenAI SDK compatibility with automatic failover',
      'Optional one-time $10 deposit lifts the free cap to 1,000 req/day',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'Shared upstream pools hit 429 rate limits during peak hours and available :free models rotate.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Daily Free Credits'],
    freeAlternativeTo: ['OpenAI API', 'Anthropic API'],
    freeModels: ['deepseek/deepseek-r1:free', 'meta-llama/llama-3.3-70b-instruct:free', 'qwen/qwen3-coder:free'],
    quickStartLabel: 'OpenAI SDK call',
    quickStartSnippet: `curl https://openrouter.ai/api/v1/chat/completions \\
  -H "Authorization: Bearer $OPENROUTER_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"deepseek/deepseek-r1:free","messages":[{"role":"user","content":"Ping"}]}'`,
    apiEndpoint: 'https://openrouter.ai/api/v1',
    tags: ['router', 'openai-compatible', 'deepseek', 'llama', 'qwen', 'fallback', 'api'],
    lastVerified: '2026-12-17',
    popularityScore: 95,
    quotaScore: 68,
    stillFreeVotes: 568,
    toolkitRoles: ['inference-api'],
  },
  {
    id: 'groq-cloud',
    name: 'GroqCloud',
    tagline: 'Ultra-fast LPU inference API for Llama, Qwen, and Whisper audio transcription.',
    description:
      'Custom LPU hardware serving hundreds of tokens/second with zero cold starts—ideal for real-time voice bots and snappy app experiences.',
    url: 'https://console.groq.com/',
    docsUrl: 'https://console.groq.com/docs/rate-limits',
    category: 'APIs & Infra',
    audienceMode: 'developer',
    platform: 'API / Cloud',
    freeTierSpec: '1,000 req/day · 30 RPM · LPU',
    freeTierDetails: [
      'Up to 1,000–14,400 req/day depending on model size',
      '30 RPM baseline with strict per-minute token caps',
      'Includes fast Whisper Large v3 Turbo speech-to-text quota',
      'Drop-in OpenAI-compatible SDK endpoint',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'Tight per-minute token caps on 70B models reject oversized RAG prompts unless chunked.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Daily Free Credits'],
    freeAlternativeTo: ['OpenAI API', 'Deepgram', 'AssemblyAI'],
    freeModels: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'whisper-large-v3-turbo'],
    quickStartLabel: 'Quick API test',
    quickStartSnippet: `curl https://api.groq.com/openai/v1/chat/completions \\
  -H "Authorization: Bearer $GROQ_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"llama-3.3-70b-versatile","messages":[{"role":"user","content":"Hello"}]}'`,
    apiEndpoint: 'https://api.groq.com/openai/v1',
    tags: ['groq', 'lpu', 'fast', 'whisper', 'llama', 'api', 'realtime'],
    lastVerified: '2026-12-16',
    popularityScore: 93,
    quotaScore: 86,
    stillFreeVotes: 527,
    toolkitRoles: ['inference-api'],
  },
  {
    id: 'ollama',
    name: 'Ollama',
    tagline: 'One-command local model runner serving Llama, Qwen, DeepSeek, and embeddings offline.',
    description:
      'Run open AI models completely privately on macOS, Linux, or Windows with zero quotas, zero cloud bills, and an OpenAI-compatible localhost server.',
    url: 'https://ollama.com/',
    docsUrl: 'https://github.com/ollama/ollama/blob/main/docs/api.md',
    category: 'APIs & Infra',
    audienceMode: 'developer',
    platform: 'Local',
    freeTierSpec: 'Unlimited Local · OpenAI API',
    freeTierDetails: [
      'Zero token limits, zero cloud rate caps, 100% offline privacy',
      'Native OpenAI-compatible REST endpoint at localhost:11434/v1',
      'Automatic Apple Metal, CUDA, and ROCm GPU acceleration',
      'Simple desktop app plus CLI for instant model switching',
    ],
    catchType: 'No CC',
    catchDetail: 'Speed and max model size are bounded by your computer’s RAM/VRAM (8GB for 7B–8B, 24GB+ for 32B).',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Open Source / Local'],
    freeAlternativeTo: ['OpenAI API', 'ChatGPT Plus', 'Claude Pro'],
    freeModels: ['qwen3:8b', 'llama3.2:latest', 'deepseek-r1:8b', 'nomic-embed-text'],
    quickStartLabel: 'Install & pull model',
    quickStartSnippet: `curl -fsSL https://ollama.com/install.sh | sh
ollama run qwen3:8b`,
    apiEndpoint: 'http://localhost:11434/v1',
    tags: ['local', 'offline', 'gpu', 'privacy', 'embeddings', 'open-source', 'self-hosted'],
    lastVerified: '2026-12-19',
    popularityScore: 97,
    quotaScore: 100,
    stillFreeVotes: 752,
    toolkitRoles: ['inference-api', 'local-inference'],
  },
  {
    id: 'supabase',
    name: 'Supabase',
    tagline: 'Managed Postgres with pgvector search, user Auth, file Storage, and Realtime APIs.',
    description:
      'Go-to free backend for full-stack AI apps—includes relational Postgres, vector embeddings for RAG, OAuth login, and row-level security.',
    url: 'https://supabase.com/',
    docsUrl: 'https://supabase.com/docs/guides/platform/billing-on-supabase',
    category: 'APIs & Infra',
    audienceMode: 'developer',
    platform: 'API / Cloud',
    freeTierSpec: '500MB Postgres · 50K MAU',
    freeTierDetails: [
      '2 active free Postgres projects with 500MB storage each',
      'Built-in pgvector extension for AI embeddings and semantic search',
      '50,000 monthly active Auth users + 1GB storage + 5GB egress',
      '500,000 Edge Function invocations/month included',
    ],
    catchType: 'Credit Cap',
    catchDetail: 'Free projects auto-pause after 7 days of inactivity and can be restored with one click.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Open Source / Local'],
    freeAlternativeTo: ['Auth0', 'Pinecone', 'AWS RDS'],
    quickStartLabel: 'Install JS SDK',
    quickStartSnippet: `npm install @supabase/supabase-js
npx supabase init`,
    apiEndpoint: 'https://<project-ref>.supabase.co',
    tags: ['postgres', 'pgvector', 'auth', 'storage', 'database', 'backend', 'rag', 'sql'],
    lastVerified: '2026-12-18',
    popularityScore: 97,
    quotaScore: 88,
    stillFreeVotes: 658,
    toolkitRoles: ['database-auth'],
  },
  {
    id: 'firebase-spark',
    name: 'Firebase Spark',
    tagline: 'Hard-capped free Firestore NoSQL database, Google Auth, and static CDN Hosting.',
    description:
      'Google’s permanently free Spark plan stops requests safely when daily limits hit—meaning zero surprise bills on side projects.',
    url: 'https://firebase.google.com/pricing',
    docsUrl: 'https://firebase.google.com/docs/firestore/quotas',
    category: 'APIs & Infra',
    audienceMode: 'developer',
    platform: 'API / Cloud',
    freeTierSpec: '1GiB Firestore · 50K reads/day',
    freeTierDetails: [
      '1GiB stored Firestore data, 50K reads/day, 20K writes/day, 20K deletes/day',
      '50,000 monthly active Auth users (Google, GitHub, Email)',
      '10GB static Hosting storage with free SSL CDN',
      'Real-time listeners and granular security rules built in',
    ],
    catchType: 'No CC',
    catchDetail: 'Cloud Functions and outbound server network requests require upgrading off Spark to Blaze.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Daily Free Credits'],
    freeAlternativeTo: ['Auth0', 'MongoDB Atlas', 'Netlify Pro'],
    quickStartLabel: 'Install Web SDK',
    quickStartSnippet: `npm install firebase
npx firebase-tools login`,
    tags: ['firestore', 'nosql', 'auth', 'hosting', 'realtime', 'google', 'database'],
    lastVerified: '2026-12-16',
    popularityScore: 91,
    quotaScore: 87,
    stillFreeVotes: 465,
    toolkitRoles: ['database-auth', 'app-hosting'],
  },
  {
    id: 'vercel-hobby',
    name: 'Vercel Hobby',
    tagline: 'Instant Git-push frontend deployments, PR preview URLs, and serverless functions.',
    description:
      'Fast global hosting for React, Next.js, Vite, and lightweight API routes with zero configuration and automatic HTTPS.',
    url: 'https://vercel.com/pricing',
    docsUrl: 'https://vercel.com/docs/limits/overview',
    category: 'APIs & Infra',
    audienceMode: 'developer',
    platform: 'API / Cloud',
    freeTierSpec: '100GB Bandwidth · 1M Invocations',
    freeTierDetails: [
      '100GB fast data transfer/month across global edge PoPs',
      '1,000,000 serverless function invocations/month',
      'Automatic HTTPS, custom domains, and per-branch preview URLs',
      'No credit card required; hard pause protects against surprise invoices',
    ],
    catchType: 'Non-Commercial',
    catchDetail: 'Strictly limited to non-commercial personal/hobby projects under Vercel fair-use terms.',
    constraints: ['No Credit Card', 'No Watermark'],
    freeAlternativeTo: ['Heroku', 'Netlify Pro', 'AWS Amplify'],
    quickStartLabel: 'Deploy current folder',
    quickStartSnippet: `npx vercel@latest --prod`,
    tags: ['hosting', 'deploy', 'nextjs', 'vite', 'serverless', 'edge', 'preview-urls'],
    lastVerified: '2026-12-18',
    popularityScore: 96,
    quotaScore: 90,
    stillFreeVotes: 619,
    toolkitRoles: ['app-hosting', 'site-hosting'],
  },
  {
    id: 'cloudflare-workers',
    name: 'Cloudflare Pages & Workers',
    tagline: 'Unlimited static bandwidth, global edge APIs, D1 SQL, KV, and zero-egress R2 storage.',
    description:
      'Commercial-friendly free hosting and serverless edge platform with instant cold starts and generous daily request limits.',
    url: 'https://workers.cloudflare.com/',
    docsUrl: 'https://developers.cloudflare.com/workers/platform/limits/',
    category: 'APIs & Infra',
    audienceMode: 'developer',
    platform: 'API / Cloud',
    freeTierSpec: '100K req/day · Unlimited BW',
    freeTierDetails: [
      '100,000 Worker requests/day + unlimited Pages static bandwidth',
      'Bundles free D1 SQLite (5GB), KV, and R2 object storage (10GB, $0 egress)',
      'Commercial projects allowed on the free plan with no credit card',
      'Includes 10,000 free Workers AI Neurons/day for edge inference',
    ],
    catchType: 'Credit Cap',
    catchDetail: '10ms CPU time cap per free Worker invocation prevents heavy synchronous processing.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Daily Free Credits'],
    freeAlternativeTo: ['AWS S3', 'Heroku', 'Vercel Pro'],
    quickStartLabel: 'Deploy with Wrangler',
    quickStartSnippet: `npx wrangler@latest login
npx wrangler@latest deploy`,
    tags: ['cloudflare', 'workers', 'pages', 'edge', 'r2', 'd1', 'hosting', 'commercial'],
    lastVerified: '2026-12-19',
    popularityScore: 95,
    quotaScore: 97,
    stillFreeVotes: 642,
    toolkitRoles: ['app-hosting', 'site-hosting', 'database-auth'],
  },
  {
    id: 'langfuse',
    name: 'Langfuse',
    tagline: 'Open-source AI tracing, prompt versioning, latency tracking, and evaluation suites.',
    description:
      'Inspect every prompt, agent step, latency spike, and token total cleanly. Free cloud Hobby tier plus unlimited MIT self-hosting.',
    url: 'https://langfuse.com/',
    docsUrl: 'https://langfuse.com/docs',
    category: 'APIs & Infra',
    audienceMode: 'developer',
    platform: 'API / Cloud',
    freeTierSpec: '50K units/mo · MIT Self-Host',
    freeTierDetails: [
      '50,000 free observation units/month on Langfuse Cloud',
      'Tracing, evals, prompt management, and datasets included',
      'MIT-licensed Docker Compose self-host for unlimited local traces',
      'Native SDKs for TypeScript, Python, and OpenTelemetry',
    ],
    catchType: 'No CC',
    catchDetail: 'Cloud Hobby retains traces for 30 days and caps active team members at 2 users.',
    constraints: ['No Credit Card', 'No Watermark', 'Commercial Use OK', 'Open Source / Local'],
    freeAlternativeTo: ['Datadog', 'LangSmith Plus', 'Braintrust'],
    quickStartLabel: 'Install TS SDK',
    quickStartSnippet: `npm install langfuse
# Self-host: git clone https://github.com/langfuse/langfuse && docker compose up`,
    apiEndpoint: 'https://cloud.langfuse.com',
    tags: ['observability', 'tracing', 'evals', 'prompts', 'otel', 'agents', 'open-source'],
    lastVerified: '2026-12-17',
    popularityScore: 88,
    quotaScore: 89,
    stillFreeVotes: 421,
    toolkitRoles: ['observability'],
  },
  {
    id: 'modal-serverless-gpus',
    name: 'Modal Serverless GPUs',
    tagline: 'Python serverless containers with $30/mo free compute for Whisper, Flux, and custom AI APIs.',
    description:
      'Decorate Python functions to run on T4, L4, or A100 GPUs that scale to zero the instant requests finish—no Kubernetes YAML.',
    url: 'https://modal.com/pricing',
    docsUrl: 'https://modal.com/docs',
    category: 'APIs & Infra',
    audienceMode: 'developer',
    platform: 'API / Cloud',
    freeTierSpec: '$30/mo Free GPU Compute',
    freeTierDetails: [
      '$30/month recurring starter compute credit every cycle',
      'Pay-per-second billing scales completely to zero when idle',
      'Fast cold starts for Whisper, Flux, TTS, OCR, and vLLM endpoints',
      'Includes 10 concurrent GPU containers and scheduled cron jobs',
    ],
    catchType: 'Card Required',
    catchDetail: 'Requires attaching a payment card for anti-abuse verification to unlock the full $30/mo grant.',
    constraints: ['No Watermark', 'Commercial Use OK'],
    freeAlternativeTo: ['Replicate', 'AWS SageMaker', 'RunPod'],
    freeModels: ['Custom Whisper / TTS', 'FLUX / SDXL', 'vLLM Endpoints'],
    quickStartLabel: 'Deploy Python GPU fn',
    quickStartSnippet: `pip install modal
modal setup
modal run app.py`,
    tags: ['gpu', 'serverless', 'python', 'flux', 'whisper', 'tts', 'ocr', 'hosting'],
    lastVerified: '2026-12-14',
    popularityScore: 83,
    quotaScore: 91,
    stillFreeVotes: 298,
    toolkitRoles: ['inference-api', 'app-hosting'],
  },
];

export const TOOLKIT_PRESETS: ToolkitPreset[] = [
  {
    id: 'brand-landing-page',
    name: 'Brand & Landing Page',
    audienceTag: 'Design',
    summary: 'Design a cohesive brand identity, logo/icons, sharp copy, and live landing page for $0/mo.',
    iconKey: 'palette',
    exportMode: 'checklist',
    steps: [
      {
        id: 'ui-layout',
        label: 'UI & Layout',
        description: 'Wireframes, landing page layout, and reusable visual styles',
        roleKey: 'ui-design',
        fallbackCategory: 'UI & Design',
        defaultToolId: 'figma-starter',
      },
      {
        id: 'logo-graphics',
        label: 'Logo & Graphics',
        description: 'Vector logos, icons, mockups, and matching brand art',
        roleKey: 'visual-assets',
        fallbackCategory: 'Image & Art',
        defaultToolId: 'recraft-free',
      },
      {
        id: 'copy-research',
        label: 'Copy & Research',
        description: 'Headlines, positioning, FAQs, and competitor research',
        roleKey: 'writing-chat',
        fallbackCategory: 'Chat & Research',
        defaultToolId: 'claude-free',
      },
      {
        id: 'live-publishing',
        label: 'Live Site Publishing',
        description: 'Publish a responsive, fast website with zero hosting bills',
        roleKey: 'site-hosting',
        fallbackCategory: 'UI & Design',
        defaultToolId: 'framer-free',
      },
    ],
  },
  {
    id: 'video-content-creator',
    name: 'Video & Content Creator',
    audienceTag: 'Creators',
    summary: 'Script, design thumbnails, generate B-roll/music, and edit 4K videos for YouTube, Reels, or TikTok.',
    iconKey: 'video',
    exportMode: 'checklist',
    steps: [
      {
        id: 'scripts-hooks',
        label: 'Scripts & Hooks',
        description: 'Titles, outlines, retention hooks, and video descriptions',
        roleKey: 'writing-chat',
        fallbackCategory: 'Chat & Research',
        defaultToolId: 'chatgpt-free',
      },
      {
        id: 'thumbnails-art',
        label: 'Thumbnails & Art',
        description: 'High-contrast thumbnails with legible AI text and artwork',
        roleKey: 'visual-assets',
        fallbackCategory: 'Image & Art',
        defaultToolId: 'ideogram-free',
      },
      {
        id: 'ai-video-clips',
        label: 'AI Video Clips',
        description: 'B-roll motion shots, animated scenes, and social loops',
        roleKey: 'video-gen',
        fallbackCategory: 'Video & Motion',
        defaultToolId: 'kling-ai',
      },
      {
        id: 'voice-music',
        label: 'Voiceover & Music',
        description: 'Original background music, jingles, or narration audio',
        roleKey: 'audio-music',
        fallbackCategory: 'Audio & Music',
        defaultToolId: 'suno-free',
      },
      {
        id: 'editing-polish',
        label: 'Editing & Audio Polish',
        description: 'Cut 4K timelines, grade color, and strip mic background noise',
        roleKey: 'video-edit',
        fallbackCategory: 'Video & Motion',
        defaultToolId: 'davinci-resolve',
      },
    ],
  },
  {
    id: 'student-research',
    name: 'Student & Research',
    audienceTag: 'Study',
    summary: 'Search with citations, digest PDFs into study guides/podcasts, build slides, and organize notes.',
    iconKey: 'book',
    exportMode: 'checklist',
    steps: [
      {
        id: 'cited-search',
        label: 'Cited AI Search',
        description: 'Live web and academic answers backed by clickable sources',
        roleKey: 'research-chat',
        fallbackCategory: 'Chat & Research',
        defaultToolId: 'perplexity-free',
      },
      {
        id: 'pdfs-study',
        label: 'PDFs & Study Audio',
        description: 'Ask questions strictly inside textbooks, papers, and lectures',
        roleKey: 'study-rag',
        fallbackCategory: 'Chat & Research',
        defaultToolId: 'notebooklm',
      },
      {
        id: 'slides-visuals',
        label: 'Slides & Visuals',
        description: 'Turn outlines into clean slide decks, charts, and diagrams',
        roleKey: 'slides-diagrams',
        fallbackCategory: 'Writing & Slides',
        defaultToolId: 'gamma-free',
      },
      {
        id: 'writing-notes',
        label: 'Writing & Notes',
        description: 'Long-term study vault, essays, and grammar proofreading',
        roleKey: 'writing-polish',
        fallbackCategory: 'Writing & Slides',
        defaultToolId: 'obsidian-free',
      },
    ],
  },
  {
    id: 'indie-game-3d',
    name: 'Indie Game & 3D',
    audienceTag: '3D / Games',
    summary: 'Generate 3D meshes, textures, sound effects, game code, and host playable web builds at $0/mo.',
    iconKey: 'gamepad',
    exportMode: 'checklist',
    steps: [
      {
        id: 'meshes-sculpting',
        label: '3D Meshes & Sculpting',
        description: 'Props, characters, UV cleanup, and GLB exports',
        roleKey: '3d-assets',
        fallbackCategory: '3D & Assets',
        defaultToolId: 'meshy-free',
      },
      {
        id: 'concept-textures',
        label: 'Concept Art & Textures',
        description: 'Key art, UI icons, sprites, and environment moodboards',
        roleKey: 'visual-assets',
        fallbackCategory: 'Image & Art',
        defaultToolId: 'leonardo-ai',
      },
      {
        id: 'music-sfx',
        label: 'Music & Sound FX',
        description: 'Loopable ambient beds, voice clips, and audio cleanup',
        roleKey: 'audio-music',
        fallbackCategory: 'Audio & Music',
        defaultToolId: 'audacity-openvino',
      },
      {
        id: 'game-code',
        label: 'Game Code & Logic',
        description: 'Build gameplay mechanics, shaders, and UI rapidly',
        roleKey: 'coding-agent',
        fallbackCategory: 'Coding & App Builders',
        defaultToolId: 'google-antigravity',
      },
      {
        id: 'web-publishing',
        label: 'Web Publishing',
        description: 'Deploy playable HTML5/WebGL builds with generous bandwidth',
        roleKey: 'app-hosting',
        fallbackCategory: 'APIs & Infra',
        defaultToolId: 'cloudflare-workers',
      },
    ],
  },
  {
    id: 'fullstack-ai-webapp',
    name: 'Full-Stack AI Web App',
    audienceTag: 'Web Apps',
    summary: 'Ship a real SaaS prototype with Auth, Postgres + pgvector, Gemini API, hosting, and tracing.',
    iconKey: 'globe',
    exportMode: 'cursorrules',
    steps: [
      {
        id: 'builder-ide',
        label: 'App Builder / IDE',
        description: 'Agentic IDE, CLI harness, or prompt-to-app builder',
        roleKey: 'coding-agent',
        fallbackCategory: 'Coding & App Builders',
        defaultToolId: 'google-antigravity',
      },
      {
        id: 'model-api',
        label: 'AI Model API',
        description: 'Free-tier hosted inference or local OpenAI-compatible runtime',
        roleKey: 'inference-api',
        fallbackCategory: 'APIs & Infra',
        defaultToolId: 'google-ai-studio',
      },
      {
        id: 'database-auth',
        label: 'Database & Auth',
        description: 'Persistent storage, embeddings, and user login',
        roleKey: 'database-auth',
        fallbackCategory: 'APIs & Infra',
        defaultToolId: 'supabase',
      },
      {
        id: 'web-hosting',
        label: 'Web Hosting',
        description: 'Global preview links, HTTPS, and serverless endpoints',
        roleKey: 'app-hosting',
        fallbackCategory: 'APIs & Infra',
        defaultToolId: 'vercel-hobby',
      },
      {
        id: 'tracing-logs',
        label: 'Tracing & Logs',
        description: 'Monitor prompts, latencies, token usage, and evals',
        roleKey: 'observability',
        fallbackCategory: 'APIs & Infra',
        defaultToolId: 'langfuse',
      },
    ],
  },
  {
    id: 'private-offline-local',
    name: '100% Private Offline Setup',
    audienceTag: 'Privacy',
    summary: 'Zero accounts, zero cloud limits, zero data leaves your device — local LLMs, images, audio, and code.',
    iconKey: 'shield',
    exportMode: 'cursorrules',
    steps: [
      {
        id: 'local-llms',
        label: 'Local AI Models',
        description: 'Private chat, coding, and embeddings on your own hardware',
        roleKey: 'local-inference',
        fallbackCategory: 'APIs & Infra',
        defaultToolId: 'ollama',
      },
      {
        id: 'local-images',
        label: 'Local Image & Design',
        description: 'Offline generative visuals, 3D modeling, or vector design',
        roleKey: 'local-creative',
        fallbackCategory: 'Image & Art',
        defaultToolId: 'comfyui-local',
      },
      {
        id: 'local-media',
        label: 'Offline Audio & Video',
        description: 'Zero-watermark editing, stems, and Whisper transcription',
        roleKey: 'local-media',
        fallbackCategory: 'Video & Motion',
        defaultToolId: 'davinci-resolve',
      },
      {
        id: 'local-notes',
        label: 'Private Knowledge Base',
        description: 'Plain Markdown vault and offline diagrams you own forever',
        roleKey: 'local-notes',
        fallbackCategory: 'Writing & Slides',
        defaultToolId: 'obsidian-free',
      },
      {
        id: 'local-coding',
        label: 'Local Coding Agent',
        description: 'BYOK editor agent pointed directly at your local runtime',
        roleKey: 'coding-agent',
        fallbackCategory: 'Coding & App Builders',
        defaultToolId: 'roo-code',
      },
    ],
  },
];

export function inferToolkitRoles(category: ToolCategory): string[] {
  switch (category) {
    case 'Chat & Research':
      return ['writing-chat', 'research-chat', 'study-rag'];
    case 'UI & Design':
      return ['ui-design', 'visual-assets'];
    case 'Image & Art':
      return ['visual-assets'];
    case 'Video & Motion':
      return ['video-gen', 'video-edit'];
    case 'Audio & Music':
      return ['audio-music'];
    case '3D & Assets':
      return ['3d-assets'];
    case 'Writing & Slides':
      return ['slides-diagrams', 'writing-polish'];
    case 'Coding & App Builders':
      return ['coding-agent'];
    case 'APIs & Infra':
      return ['inference-api', 'database-auth', 'app-hosting'];
  }
}

export function inferAudienceMode(category: ToolCategory): AudienceMode {
  if (category === 'Coding & App Builders' || category === 'APIs & Infra') {
    return 'developer';
  }
  if (category === 'Chat & Research' || category === 'Writing & Slides') {
    return 'general';
  }
  return 'creator';
}

export function formatVerifiedDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatToolSummary(tool: FreeTool): string {
  const replacesLine =
    tool.freeAlternativeTo.length > 0
      ? `\n- **Free Alternative To:** ${tool.freeAlternativeTo.join(', ')}`
      : '';
  const rightsLines = tool.exportAndRights
    ? [
        `- **Output / Quality:** ${tool.exportAndRights.outputQuality}`,
        `- **Watermark:** ${tool.exportAndRights.watermark}`,
        `- **Commercial Use:** ${tool.exportAndRights.commercialUse}`,
        `- **Best Free Tip:** ${tool.exportAndRights.bestTip}`,
      ]
    : [];

  return [
    `## ${tool.name} (\`$0/mo\`)`,
    `- **Category:** ${tool.category} (${tool.platform})`,
    `- **URL:** ${tool.url}`,
    `- **Free Limit:** \`${tool.freeTierSpec}\``,
    `- **Catch:** ${tool.catchType} — ${tool.catchDetail}${replacesLine}`,
    `- **Last Verified:** ${tool.lastVerified}`,
    '',
    '### What Is Included Free',
    ...tool.freeTierDetails.map((d) => `- ${d}`),
    ...(rightsLines.length > 0 ? ['', '### Export, Rights & Tips', ...rightsLines] : []),
  ].join('\n');
}

export function formatToolForAgent(tool: FreeTool): string {
  const modelsLine =
    tool.freeModels && tool.freeModels.length > 0
      ? `\n- **Free Models:** ${tool.freeModels.map((m) => `\`${m}\``).join(', ')}`
      : '';
  const endpointLine = tool.apiEndpoint
    ? `\n- **Base Endpoint:** \`${tool.apiEndpoint}\``
    : '';
  const snippetBlock =
    tool.quickStartSnippet && tool.quickStartLabel
      ? ['', `### Quick Start (${tool.quickStartLabel})`, '```sh', tool.quickStartSnippet, '```']
      : [];

  return [
    `## ${tool.name} (\`$0/mo\`)`,
    `- **Category:** ${tool.category}`,
    `- **URL:** ${tool.url}`,
    `- **Free Tier Spec:** \`${tool.freeTierSpec}\``,
    `- **Catch:** ${tool.catchType} — ${tool.catchDetail}`,
    `- **Constraints:** ${tool.constraints.join(', ')}${modelsLine}${endpointLine}`,
    `- **Last Verified:** ${tool.lastVerified}`,
    '',
    '### Included Free Limits',
    ...tool.freeTierDetails.map((d) => `- ${d}`),
    ...snippetBlock,
  ].join('\n');
}

export function formatToolkitExport(
  preset: ToolkitPreset,
  selection: Record<string, FreeTool>
): string {
  if (preset.exportMode === 'cursorrules') {
    const lines: string[] = [
      `# FreewAi $0/mo Stack Spec — ${preset.name}`,
      `# Target Budget: $0.00/mo (hard free-tier constraint)`,
      '',
      '## Architectural Contract',
      'Always stay inside the $0/month free tiers listed below. Never introduce paid SaaS SDKs, billed APIs, or services requiring credit cards without explicit approval.',
      '',
      '## Selected Stack Checklist',
    ];

    for (const step of preset.steps) {
      const tool = selection[step.id];
      lines.push(
        `- [ ] **${step.label}:** ${tool.name} — \`${tool.freeTierSpec}\` (${tool.catchType}) | ${tool.url}`
      );
    }

    lines.push('', '## Integration & Caveat Notes');
    for (const step of preset.steps) {
      const tool = selection[step.id];
      lines.push(`### ${step.label}: ${tool.name}`);
      if (tool.apiEndpoint) lines.push(`- Endpoint: \`${tool.apiEndpoint}\``);
      if (tool.freeModels && tool.freeModels.length > 0) {
        lines.push(`- Free models: ${tool.freeModels.map((m) => `\`${m}\``).join(', ')}`);
      }
      lines.push(`- Catch: ${tool.catchDetail}`);
      if (tool.quickStartSnippet) {
        lines.push('```sh', tool.quickStartSnippet, '```');
      } else if (tool.exportAndRights?.bestTip) {
        lines.push(`- Tip: ${tool.exportAndRights.bestTip}`);
      }
      lines.push('');
    }

    lines.push(
      '## Cost Guardrails',
      '- Respect daily/monthly rate limits with retries and caching.',
      '- Keep local/free fallbacks available when hosted limits hit HTTP 429.',
      '- Confirm projects remain on the $0 plan before enabling any billing account.'
    );

    return lines.join('\n');
  }

  const lines: string[] = [
    `# FreewAi $0/mo Toolkit — ${preset.name}`,
    `Total Monthly Cost: $0.00/mo`,
    '',
    preset.summary,
    '',
    '## Workflow Checklist',
  ];

  for (const step of preset.steps) {
    const tool = selection[step.id];
    const wm = tool.exportAndRights?.watermark ?? (tool.constraints.includes('No Watermark') ? 'None' : 'Check tool');
    const comm = tool.exportAndRights?.commercialUse ?? (tool.constraints.includes('Commercial Use OK') ? 'Allowed' : 'Check terms');
    lines.push(
      `- [ ] **${step.label}:** [${tool.name}](${tool.url}) — \`${tool.freeTierSpec}\``
    );
    lines.push(`  - Catch: ${tool.catchType} (${tool.catchDetail})`);
    lines.push(`  - Watermark: ${wm} | Commercial use: ${comm}`);
    if (tool.exportAndRights?.bestTip) {
      lines.push(`  - Free tip: ${tool.exportAndRights.bestTip}`);
    }
  }

  lines.push('', '_Exported from FreewAi — verify current vendor limits before commercial launches._');
  return lines.join('\n');
}
