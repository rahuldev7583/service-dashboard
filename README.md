# Pulse: service health dashboard

This covers thirty days of usage data for eight services. It shows what needs attention, why and since when, and whether gaps in the data affect the decision.

The full brief is in [requirement.md](./requirement.md).

## Run it

Requires [Bun](https://bun.sh) 1.2 or newer.

```bash
bun run start
```

This installs dependencies for both apps and starts them:

- Dashboard: <http://localhost:5173>
- API: <http://localhost:3000/api/v1>

Once dependencies are installed, `bun run dev` starts both apps on its own. Use `bun run test` to run the tests.

## What's on the screen

| Page | Answers |
| --- | --- |
| **Overview** | What needs attention today? Shows weekly totals with change, the ranked alert list, and error-rate and P95 trends for the most urgent service. |
| **Services** | How do the eight services compare? A sortable table with search and health/tier filters. |
| **Service detail** | When did the problem start? Shows triggered rules, comparisons with the day before and the same weekday last week, and aligned daily charts. |
| **Cost & efficiency** | Where does the money go? Ranks spend and cost per 1k requests, gives a 30-day estimate and flags billing problems. |
| **Data quality** | Which records affect the numbers? Shows coverage, and every issue with its source row and raw values. |
| **Settings** | Alert thresholds and service criticality. |

**The numbers to decide from:**

1. Services needing attention, ranked by severity and then business criticality.
2. Weekly error rate and P95, current week against the previous week.
3. Spend and cost per 1k requests.

**What the page points out on its own:** an alert fires when the weekly error rate or P95 rises past its threshold, or when traffic, spend or unit cost moves unusually. Each alert shows its onset date, the before and after values, and the threshold it crossed. With the supplied data, **search** comes out as critical since Oct 21.

**Filters:** service, region, date range (7, 14 or 30 days, or custom), search, health and tier. Filters are stored in the URL, so a view survives a reload and can be shared or reached with the Back button.

## Data issues found and how they're handled

Records are validated before any aggregation. Nothing is silently dropped. Every issue is listed on the Data quality page with its source row number and raw values.

| Issue in the file | Treatment |
| --- | --- |
| Duplicate `payments-api` row on Oct 12 | Counted once |
| `Payments-API` (case variant) on Oct 19 | Quarantined, not merged. Its traffic resembles web-gateway's, so it needs source verification. |
| `web-gateway` missing on Oct 19 | Shown as a gap with 29/30 coverage. The cost estimate is kept separate from observed spend. |
| Null P95 (media-resize Oct 5, auth-api Oct 15) | Other metrics kept, and the latency line breaks on that day |
| Negative search cost (−$130.28, Oct 9) | Included in net spend, flagged, and excluded from forecast baselines |

The validator also handles invalid dates, unknown services or regions, numbers stored as strings, negative counts, and more errors than requests. Missing data shows as `—` and is never treated as zero or as healthy.

Result: 241 raw rows, 240 expected service-days and 239 accepted.

## How it's built

```
backend/    Bun + Express + Zod. Reads service-usage.json and serves /api/v1
  src/source.ts     validation, deduplication, quarantine
  src/metrics.ts    rates, medians, weekly windows
  src/alerts.ts     attention rules and onset detection
  src/reports.ts    one function per endpoint
  src/api.test.ts   tests
frontend/   React + Vite + TanStack Query/Table + Recharts
  src/pages/        one file per page
  src/components/   tables, charts, layout, shared UI
  src/hooks/        URL filters and report fetching
```

- **The server owns every metric.** The browser only formats numbers, so the charts, tables and CSV exports always agree.
- **The source file is read, never changed.** Settings are saved separately to `backend/settings.json`.

### API

All endpoints are under `/api/v1` and return `{ data, meta }`. Errors return `{ error: { code, message, field } }`.

`GET catalog · overview · services · services/:id · trends · alerts · costs · data-quality · export` and `GET/PATCH settings`.

Report endpoints accept `from`, `to`, `service` and `region`. For example:

```
GET /api/v1/alerts?to=2026-10-30
GET /api/v1/services?sort=error_rate_pct&order=desc
```

## Tests

`bun run test` runs 8 API tests against the real data file. They check the expected numbers from section 9 of the brief, for example 239 accepted rows, search's 79,002 errors and Oct 21 onset, and web-gateway's $3,838.46 observed against $3,986.12 estimated. They also cover:

- gaps and filters
- invalid requests (400 / 404)
- zero traffic never producing a rate
- settings that persist without changing the source

## Configuration

| Variable | Where | Default |
| --- | --- | --- |
| `PORT` | backend | `3000` |
| `HOST` | backend | `127.0.0.1`. Set `0.0.0.0` on container hosts such as Railway or Render. |
| `FRONTEND_ORIGIN` | backend | Comma-separated origins allowed by CORS. Localhost dev ports are always allowed. |
| `USAGE_FILE` | backend | `backend/service-usage.json` |
| `SETTINGS_FILE` | backend | `backend/settings.json` (`/tmp/settings.json` on Vercel, reset on cold start) |
| `VITE_API_BASE_URL` | frontend | `http://127.0.0.1:3000/api/v1` in dev, `/api/v1` in production |
