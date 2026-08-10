#!/usr/bin/env node
/**
 * Generate edge/src/catalog.json from the shared Python catalog, and copy the
 * static web assets into edge/public/.
 *
 * Single source of truth: server/freewai/catalog/*.json. Run `npm run sync`
 * (or let `npm run dev` / `npm run deploy` do it) after editing the catalog.
 */
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const catalogDir = resolve(repo, 'server/freewai/catalog');
const webDir = resolve(repo, 'server/freewai/web');

const read = (p) => JSON.parse(readFileSync(p, 'utf8'));

const providersRaw = read(resolve(catalogDir, 'providers.json'));
const modelsRaw = read(resolve(catalogDir, 'models.json'));

const providers = {};
for (const [name, p] of Object.entries(providersRaw.providers)) {
  providers[name] = {
    label: p.label,
    adapter: p.adapter,
    base_url: p.base_url,
    openai_base_url: p.openai_base_url ?? null,
    models_url: p.models_url ?? null,
    auth: p.auth ?? 'bearer',
    signup_url: p.signup_url ?? '',
    free_tier: p.free_tier ?? '',
    tos_note: p.tos_note ?? '',
    shared_ok: !!p.shared_ok,
    speed_score: p.speed_score ?? 0.7,
    requires: p.requires ?? [],
    extra_headers: p.extra_headers ?? {},
  };
}

const bundle = {
  generated_at: new Date().toISOString(),
  source: 'server/freewai/catalog (do not edit edge/src/catalog.json by hand)',
  providers,
  models: modelsRaw.models,
  aliases: modelsRaw.aliases,
};

// Emitted as a JS module rather than raw .json: Workers and Node disagree on
// JSON import attributes, and a plain ES module is unambiguous in both.
const outFile = resolve(here, '../src/catalog.data.js');
writeFileSync(
  outFile,
  '// GENERATED FILE — do not edit. Run `npm run sync` after changing\n' +
    '// server/freewai/catalog/*.json, which is the single source of truth.\n' +
    `export default ${JSON.stringify(bundle, null, 2)};\n`
);

const publicDir = resolve(here, '../public');
mkdirSync(publicDir, { recursive: true });
for (const file of ['index.html', 'dashboard.html', 'docs.html', 'models.html', 'app.css', 'app.js']) {
  cpSync(resolve(webDir, file), resolve(publicDir, file));
}

console.log(
  `synced ${Object.keys(providers).length} providers, ${bundle.models.length} models, ` +
    `${Object.keys(bundle.aliases).length} aliases -> src/catalog.data.js`
);
console.log('copied 6 static assets -> public/');
