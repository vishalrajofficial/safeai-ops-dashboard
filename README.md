# SafeAI operations dashboard

A morning review of service traffic, failures, and spend for the October 2026 usage snapshot.

## Run locally

With Node.js 22 or later, run this from the repository root:

```sh
npm start
```

Open [the dashboard](http://127.0.0.1:3000). There are no dependencies to install. The Node server also exposes the cleaned rows and quality counts at [GET /api/usage.json](http://127.0.0.1:3000/api/usage.json).

Run `npm test` for the data handling and metric tests. Run `npm run build` to generate the static site in `dist/`. GitHub Actions runs the tests and publishes that directory to GitHub Pages. The Pages demo fetches a static JSON snapshot produced by the same loader as the local API.

## What to look at

- **Total requests** shows recorded traffic and flags missing service-days.
- **Error rate** divides total failed requests by total requests, so a small service does not have the same weight as the gateway.
- **Reported spend** sums valid costs in USD and marks incomplete coverage.
- **Review prompt** highlights the largest worsening among visible services when the request-weighted error rate rises at least 0.50 percentage points across the last two complete seven-day windows in view. This is a triage threshold. In the supplied snapshot, Search rises from 0.84% to 2.70%.

## Data decisions

The [supplied dataset](https://hiring.safeai.global/datasets/service-usage.json) is kept unchanged in `data/`. The loader retains 239 of 241 input rows.

- **Oct 12, payments-api.** Drop one exact duplicate.
- **Oct 19, Payments-API.** Lowercase the name, then set aside the conflicting row in favor of the single originally lowercase record for that date, service, and region. The excluded row resembles gateway traffic, but its origin is unverified. The missing web-gateway day stays missing.
- **Oct 5, media-resize, and Oct 15, auth-api.** Keep the records and leave latency unknown. The table uses the median of available daily p95 readings. An aggregate p95 would require request-level data or compatible histograms.
- **Oct 9, search.** Treat negative spend as unknown pending confirmation that it is a credit. Keep its traffic, errors, and latency.

## One thing I would change

With the source owner, I would define a stable service identifier and a coverage contract so duplicate or missing records can be reconciled before the dashboard calculates metrics. The Oct 19 conflict is the first record I would investigate.
