import { compareWeeks, datesBetween, totals } from './metrics.js';

const byId = id => document.getElementById(id);
const setText = (id, value) => { byId(id).textContent = value; };
const params = new URLSearchParams(location.search);
const controls = {
  service: byId('service'), from: byId('from'), to: byId('to'), search: byId('search'),
};
const integer = new Intl.NumberFormat('en-US');
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const percent = new Intl.NumberFormat('en-US', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const dayLabel = day => shortDate.format(Date.parse(day));
const formatRate = rate => rate === null ? '—' : percent.format(rate);
const formatChange = delta => (delta >= 0.00005 ? '+' : '') + (100 * delta).toFixed(2).replace('-0.00', '0.00') + ' pp';
const titleCase = name => name.charAt(0).toUpperCase() + name.slice(1);

function medianLatency(rows) {
  const values = rows.map(row => row.p95_ms).filter(value => value !== null).sort((a, b) => a - b);
  if (!values.length) return '—';
  const middle = Math.floor(values.length / 2);
  const median = values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
  return integer.format(median) + ' ms' + (values.length < rows.length ? ' *' : '');
}

function dailySeries(rows, dates) {
  const groups = Map.groupBy(rows, row => row.date);
  return dates.map(date => ({ date, ...totals(groups.get(date) ?? []) }));
}

function renderChart(points) {
  const chart = byId('chart');
  const width = Math.max(250, chart.clientWidth - 30);
  const height = 192;
  const left = 47;
  const right = width - 14;
  const top = 12;
  const bottom = height - 31;
  const observed = points.filter(point => point.rate !== null);
  const peak = observed.reduce((max, point) => !max || point.rate > max.rate ? point : max, null);
  const step = Math.max(0.001, Math.ceil((peak?.rate ?? 0) * 1000 / 4) / 1000);
  const x = index => points.length === 1 ? (left + right) / 2 : left + index / (points.length - 1) * (right - left);
  const y = rate => bottom - rate / (step * 4) * (bottom - top);

  const grid = Array.from({ length: 5 }, (_, i) => {
    const lineY = y(i * step);
    return '<line x1="' + left + '" x2="' + right + '" y1="' + lineY + '" y2="' + lineY +
      '" stroke="#dce6e9"/><text x="' + (left - 7) + '" y="' + (lineY + 4) +
      '" text-anchor="end">' + (i * step * 100).toFixed(1) + '%</text>';
  }).join('');

  const tickCount = Math.min(points.length, width < 450 ? 3 : 6);
  const ticks = Array.from({ length: tickCount }, (_, i) => {
    const index = tickCount === 1 ? 0 : Math.round(i * (points.length - 1) / (tickCount - 1));
    const anchor = tickCount === 1 ? 'middle' : i === 0 ? 'start' : i === tickCount - 1 ? 'end' : 'middle';
    return '<text x="' + x(index) + '" y="' + (bottom + 22) + '" text-anchor="' + anchor + '">' +
      dayLabel(points[index].date) + '</text>';
  }).join('');

  let previous = null;
  const stroke = points.map((point, index) => {
    const start = previous === null;
    previous = point.rate;
    return point.rate === null ? '' : (start ? 'M' : 'L') + x(index) + ' ' + y(point.rate);
  }).join(' ');
  const dots = points.map((point, index) => {
    if (point.rate === null) return '';
    return '<circle cx="' + x(index) + '" cy="' + y(point.rate) + '" r="3" fill="#087970">' +
      '<title>' + dayLabel(point.date) + ': ' + formatRate(point.rate) + '</title></circle>';
  }).join('');

  chart.innerHTML = '<svg viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="Daily error rate. ' +
    (peak ? 'Peak ' + formatRate(peak.rate) + ' on ' + dayLabel(peak.date) + '.' : 'No recorded requests.') +
    '">' + grid + ticks + '<path d="' + stroke + '" fill="none" stroke="#087970" stroke-width="2.6"' +
    ' stroke-linecap="round" stroke-linejoin="round"/>' + dots + '</svg>';

  const missing = points.length - observed.length;
  setText('chart-note', peak
    ? 'Peak ' + formatRate(peak.rate) + ' on ' + dayLabel(peak.date) + (missing ? ' · ' + missing + ' day(s) without a rate' : '')
    : 'No recorded requests in this view.');
}

function showService(service) {
  controls.service.value = service;
  controls.search.value = '';
  render();
  controls.service.focus();
}

function renderServices(services) {
  const body = byId('service-rows');
  body.replaceChildren();
  for (const service of services) {
    const row = body.insertRow();
    const name = document.createElement('th');
    name.scope = 'row';
    const button = document.createElement('button');
    button.className = 'service-link';
    button.type = 'button';
    button.textContent = service.name;
    button.addEventListener('click', () => showService(service.name));
    const region = document.createElement('span');
    region.className = 'service-region';
    region.textContent = service.regions.join(', ');
    name.append(button, region);
    row.append(name);
    row.insertCell().textContent = integer.format(service.summary.requests);
    row.insertCell().textContent = formatRate(service.summary.rate);
    const delta = row.insertCell();
    delta.textContent = service.change ? formatChange(service.change.delta) : '—';
    if (service.change?.delta >= 0.00005) delta.className = 'up';
    if (service.change?.delta <= -0.00005) delta.className = 'down';
    row.insertCell().textContent = medianLatency(service.rows);
    row.insertCell().textContent = service.summary.missingCosts === service.rows.length ? '—'
      : usd.format(service.summary.cost) + (service.summary.missingCosts ? ' *' : '');
  }
}

let dataset;
let plotted = [];
let snapshotServices;

function render() {
  const { service, from, to, search } = Object.fromEntries(
    Object.entries(controls).map(([key, input]) => [key, input.value]),
  );
  const rangeValid = controls.from.validity.valid && controls.to.validity.valid && from <= to;
  byId('range-error').hidden = rangeValid;
  byId('results').hidden = !rangeValid;
  if (!rangeValid) {
    plotted = [];
    setText('range-error', 'Choose a start and end date within the snapshot, with the start on or before the end.');
    return;
  }

  const query = search.trim().toLowerCase();
  const matching = [...snapshotServices].filter(([name, rows]) =>
    (!service || service === name) &&
    (!query || name.includes(query) || rows.some(row => row.region.includes(query))),
  );
  const dates = datesBetween(from, to);
  const services = matching.map(([name, records]) => {
    const rows = records.filter(row => row.date >= from && row.date <= to);
    return {
      name, rows, regions: [...new Set(records.map(row => row.region))],
      summary: totals(rows), change: compareWeeks(rows, dates),
    };
  }).filter(entry => entry.rows.length).sort((a, b) => (b.summary.rate ?? -1) - (a.summary.rate ?? -1));
  const rows = services.flatMap(entry => entry.rows);
  const summary = totals(rows);
  const missingDays = matching.reduce((count, [, records]) =>
    count + dates.length - new Set(records.filter(row => row.date >= from && row.date <= to).map(row => row.date)).size, 0);
  setText('requests', rows.length ? integer.format(summary.requests) : '—');
  setText('request-note', services.length
    ? services.length + (services.length === 1 ? ' service in view' : ' services in view') +
      (missingDays ? ' · ' + missingDays + ' missing service-day(s)' : '')
    : 'No records match these filters');
  setText('rate', formatRate(summary.rate));
  setText('rate-note', summary.rate === null ? 'Needs recorded traffic' : integer.format(summary.errors) + ' failed requests');
  setText('cost', rows.length > summary.missingCosts ? usd.format(summary.cost) : '—');
  setText('cost-note', summary.missingCosts || missingDays ? 'Partial coverage · ' +
    (summary.missingCosts + missingDays) + ' unavailable' : rows.length ? 'USD across recorded service-days' : 'No spend data');

  const issue = services.filter(entry => (entry.change?.delta ?? 0) >= 0.005)
    .sort((a, b) => b.change.delta - a.change.delta)[0];
  document.querySelector('.attention').hidden = !issue;
  if (issue) {
    setText('attention-title', titleCase(issue.name) + ' error rate increased ' + formatChange(issue.change.delta));
    setText('attention-note', formatRate(issue.change.before) + ' to ' + formatRate(issue.change.after) +
      ' across the last two weeks in view.');
    const focusButton = byId('focus-service');
    focusButton.hidden = Boolean(service);
    focusButton.onclick = () => showService(issue.name);
  }

  plotted = dailySeries(rows, dates);
  renderChart(plotted);
  renderServices(services);
  const partial = summary.missingCosts || rows.some(row => row.p95_ms === null);
  setText('table-note', services.length
    ? 'Highest error rate first' + (partial ? ' · * Some daily values are unavailable' : '')
    : 'No services match the current filters');
}

async function init() {
  const response = await fetch('./api/usage.json');
  if (!response.ok) throw new Error('Usage API returned ' + response.status);
  const snapshot = await response.json();
  dataset = snapshot.rows;
  const dates = dataset.map(row => row.date).sort();
  if (!dates.length) throw new Error('Dataset is empty');
  const min = dates[0];
  const max = dates.at(-1);
  snapshotServices = Map.groupBy(dataset, row => row.service);
  for (const service of [...snapshotServices.keys()].sort()) {
    controls.service.add(new Option(service, service));
  }

  for (const [key, fallback] of [['from', min], ['to', max]]) {
    controls[key].min = min;
    controls[key].max = max;
    controls[key].defaultValue = fallback;
    if (params.has(key)) controls[key].value = params.get(key);
  }
  if (snapshotServices.has(params.get('service'))) controls.service.value = params.get('service');
  controls.search.value = params.get('q') ?? '';

  const range = dayLabel(min) + ' – ' + fullDate.format(Date.parse(max));
  setText('snapshot', range);
  setText('footer-range', '· ' + range);
  const q = snapshot.quality;
  setText('quality-summary', q.duplicates + ' exact duplicate removed. ' + q.normalizedNames +
    ' mixed-case label normalized. ' + q.conflicts + ' conflicting row set aside. ' + q.missingLatency +
    ' missing latency values and ' + q.invalidCost + ' invalid cost kept as unknown.');
  byId('status').hidden = true;
  byId('dashboard').hidden = false;
  byId('filters').addEventListener('input', render);
  byId('filters').addEventListener('submit', event => event.preventDefault());
  byId('filters').addEventListener('reset', () => requestAnimationFrame(render));
  new ResizeObserver(() => { if (plotted.length) renderChart(plotted); }).observe(byId('chart'), { box: 'border-box' });
  render();
}

init().catch(error => {
  console.error(error);
  setText('status', 'Usage data could not be loaded. Reload the page to retry.');
  byId('status').hidden = false;
});
