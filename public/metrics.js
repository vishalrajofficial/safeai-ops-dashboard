const dayMs = 86_400_000;
const isoDay = time => new Date(time).toISOString().slice(0, 10);

export function datesBetween(from, to) {
  const dates = [];
  for (let time = Date.parse(from); time <= Date.parse(to); time += dayMs) {
    dates.push(isoDay(time));
  }
  return dates;
}

export function totals(rows) {
  const sum = rows.reduce((out, row) => {
    out.requests += row.requests;
    out.errors += row.errors;
    if (row.cost_usd === null) out.missingCosts++;
    else out.costCents += Math.round(row.cost_usd * 100);
    return out;
  }, { requests: 0, errors: 0, costCents: 0, missingCosts: 0 });
  return {
    ...sum, cost: sum.costCents / 100,
    rate: sum.requests > 0 ? sum.errors / sum.requests : null,
  };
}

export function compareWeeks(rows, dates) {
  if (dates.length < 14) return null;
  const start = dates.at(-14);
  const middle = dates.at(-7);
  const previous = rows.filter(row => row.date >= start && row.date < middle);
  const recent = rows.filter(row => row.date >= middle && row.date <= dates.at(-1));
  if (new Set(previous.map(row => row.date)).size !== 7 ||
      new Set(recent.map(row => row.date)).size !== 7) return null;
  const before = totals(previous).rate;
  const after = totals(recent).rate;
  if (before === null || after === null) return null;
  return { before, after, delta: after - before, start, middle };
}
