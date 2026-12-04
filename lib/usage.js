import { readFile } from 'node:fs/promises';

export function normalizeUsage(source) {
  const groups = new Map();
  const quality = { normalizedNames: 0, duplicates: 0, conflicts: 0, missingLatency: 0, invalidCost: 0 };
  for (const raw of source) {
    const service = raw.service.trim().toLowerCase();
    if (service !== raw.service) quality.normalizedNames++;
    const row = {
      date: raw.date, service, region: raw.region,
      requests: raw.requests, errors: raw.errors, p95_ms: raw.p95_ms, cost_usd: raw.cost_usd,
    };
    const key = JSON.stringify([row.date, service, row.region]);
    if (!groups.has(key)) groups.set(key, new Map());
    const versions = groups.get(key);
    const signature = JSON.stringify(row);
    const prior = versions.get(signature);
    if (prior) quality.duplicates++;
    versions.set(signature, { row, canonical: prior?.canonical || raw.service === service });
  }

  const rows = [];
  for (const versions of groups.values()) {
    const candidates = [...versions.values()];
    const canonical = candidates.filter(candidate => candidate.canonical);
    const chosen = candidates.length === 1 ? candidates[0] : canonical.length === 1 ? canonical[0] : null;
    quality.conflicts += candidates.length - Number(Boolean(chosen));
    if (!chosen) continue;

    const row = chosen.row;
    if (!Number.isFinite(row.p95_ms) || row.p95_ms < 0) {
      row.p95_ms = null;
      quality.missingLatency++;
    }
    if (!Number.isFinite(row.cost_usd) || row.cost_usd < 0) {
      row.cost_usd = null;
      quality.invalidCost++;
    }
    rows.push(row);
  }

  rows.sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service));
  return { rows, quality };
}

export async function loadUsage() {
  const source = await readFile(new URL('../data/service-usage.json', import.meta.url), 'utf8');
  return normalizeUsage(JSON.parse(source));
}
