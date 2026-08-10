/**
 * Provider + model catalog for the edge runtime.
 *
 * Generated from ../server/freewai/catalog/*.json by `npm run sync`.
 * Do not edit by hand — edit the shared catalog and re-sync so the Python and
 * edge deployments never drift apart.
 */
import CATALOG from './catalog.data.js';

export const PROVIDERS = CATALOG.providers;
export const SEED_MODELS = CATALOG.models;
export const ALIASES = CATALOG.aliases;

export const endpointId = (provider, modelId) => `${provider}/${modelId}`;

/** Normalize a catalog row into the shape the router works with. */
export function toEndpoint(row) {
  return {
    id: endpointId(row.provider, row.id),
    provider: row.provider,
    modelId: row.id,
    family: row.family || row.id.split('/').pop().replace(':free', ''),
    displayName: row.display_name || row.id,
    ctx: row.ctx || 8192,
    maxOutput: row.max_output || 4096,
    caps: row.caps || ['chat'],
    quality: row.quality ?? 0.6,
    tier: row.tier || 'free',
  };
}

export function allEndpoints() {
  return SEED_MODELS.map(toEndpoint);
}

/** Resolve a user-supplied model string to candidate endpoints. */
export function resolveModel(model, endpoints) {
  const q = (model || '').trim();
  if (!q || ['auto', 'any', 'free'].includes(q.toLowerCase())) return endpoints;

  const exact = endpoints.find((e) => e.id === q);
  if (exact) return [exact];

  const lowered = q.toLowerCase();
  const family = endpoints.filter((e) => e.family.toLowerCase() === lowered);
  if (family.length) return family;

  const byModel = endpoints.filter((e) => e.modelId.toLowerCase() === lowered);
  if (byModel.length) return byModel;

  return endpoints.filter(
    (e) => e.modelId.toLowerCase().includes(lowered) || e.family.toLowerCase().includes(lowered)
  );
}
