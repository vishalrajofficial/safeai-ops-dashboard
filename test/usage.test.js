import assert from 'node:assert/strict';
import test from 'node:test';
import { loadUsage, normalizeUsage } from '../lib/usage.js';
import { compareWeeks, datesBetween, totals } from '../public/metrics.js';

test('keeps the canonical row and preserves valid fields when a measurement is unknown', () => {
  const row = {
    date: '2026-10-01', service: 'payments-api', region: 'ap-south-1',
    requests: 100, errors: 4, p95_ms: null, cost_usd: -2,
  };
  const input = [{ ...row, service: 'Payments-API', requests: 1000 }, row, { ...row }];
  const expected = {
    rows: [{ ...row, cost_usd: null }],
    quality: { normalizedNames: 1, duplicates: 1, conflicts: 1, missingLatency: 1, invalidCost: 1 },
  };
  assert.deepEqual(normalizeUsage(input), expected);
  assert.deepEqual(normalizeUsage([...input].reverse()), expected);
  assert.deepEqual(normalizeUsage([row, { ...row, requests: 500 }]).rows, []);
});

test('uses request-weighted rates and compares two complete seven-day windows', async () => {
  const { rows, quality } = await loadUsage();
  assert.equal(rows.length, 239);
  assert.equal(new Set(rows.map(row => row.service)).size, 8);
  assert.equal(rows.some(row => row.service === 'web-gateway' && row.date === '2026-10-19'), false);
  assert.deepEqual(quality, { normalizedNames: 1, duplicates: 1, conflicts: 1, missingLatency: 2, invalidCost: 1 });
  assert.equal(totals([{ requests: 10, errors: 3, cost_usd: null }, { requests: 90, errors: 2, cost_usd: 1 }]).rate, 0.05);

  const dates = datesBetween('2026-10-01', '2026-10-30');
  const search = rows.filter(row => row.service === 'search');
  const change = compareWeeks(search, dates);
  assert.equal((change.before * 100).toFixed(2), '0.84');
  assert.equal((change.after * 100).toFixed(2), '2.70');
  assert.equal(compareWeeks(search, dates.slice(-13)), null);
  assert.equal(compareWeeks(search.slice(0, -1), dates), null);
});
