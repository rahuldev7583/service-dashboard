# Service health and cost dashboard

## 1. Goal

An operations lead has ten minutes each morning to review eight services. Within the first minute, they should be able to identify the highest-priority issue, when it started, how many errors were recorded, and which metrics changed. The remaining time should let them investigate the service, review spend, and check whether data gaps affect the decision.

The first release reads [service-usage.json](./service-usage.json). It covers October 1–30, 2026 at daily resolution. Display the latest available date prominently. The dashboard can identify degradation, but the file contains no traces, deployment events, or user IDs to establish root cause or count affected users.

## 2. Scope and priorities

| Priority | Deliverables |
|---|---|
| P0 · Morning review | Validate and deduplicate records, display coverage, rank issues, compare services, show error and latency trends, support service investigation |
| P1 · Full release | Cost analysis, detailed data quality review, date and region filters, weekday comparisons and traffic anomalies |
| P2 · Extensions | Forecasts, editable thresholds and criticality, CSV export |

## 3. Data and service catalog

Read the input as an array of daily records. Preserve the source and retain the original row number and raw values for issue review. Reprocessing the same file must produce the same results.

| Field | Contract |
|---|---|
| `date` | Valid calendar date in YYYY-MM-DD format. Preserve the supplied day across time zones. |
| `service` | Canonical service ID from the catalog |
| `region` | Deployment region for this record |
| `requests` | Non-negative integer |
| `errors` | Non-negative integer, at most requests. Assume at most one counted error per request. |
| `p95_ms` | Daily 95th-percentile latency in milliseconds, nullable and non-negative |
| `cost_usd` | Decimal USD amount. Preserve signed billing adjustments and flag negative values for review. |

Use the following initial catalog. Regions are observed in the file. Criticality is a proposed business classification requiring owner confirmation. Store it independently of operational health.

| Service | Criticality | Expected region |
|---|---|---|
| auth-api | Critical | ap-south-1 |
| payments-api | Critical | ap-south-1 |
| search | Non-critical | ap-southeast-1 |
| notifications | Non-critical | ap-south-1 |
| reports | Non-critical | eu-west-1 |
| media-resize | Non-critical | us-east-1 |
| web-gateway | Critical | ap-south-1 |
| ledger | Critical | ap-south-1 |

Support multiple expected regions per service. Validate coverage against expected date, service and region combinations. Different services legitimately run in different regions.

## 4. UI pages and navigation

| Route | Page | Main question | API resources |
|---|---|---|---|
| `/` | Morning overview | What needs attention and why? | overview, alerts, services, trends |
| `/services` | Service comparison | Which services have the highest impact or worst performance? | services |
| `/services/:serviceId` | Service detail | When did the problem start and how has it progressed? | services/:serviceId, trends, alerts, data-quality |
| `/costs` | Cost and efficiency | Where is spend concentrated and what is getting more expensive? | costs, trends |
| `/data-quality` | Data quality | Which records affect the numbers? | data-quality |
| `/settings` | Rules and criticality, P2 | Which thresholds and service tiers apply? | settings |

### Morning overview

1. Show the reporting window, latest data date, coverage and a link to unresolved data issues.
2. Put **Needs attention** above the charts. Each item shows severity, service, region, reason, onset date when known, previous and current values, error count, and a link to the detailed view. Show an explicit empty state if no rule fires.
3. Show total requests, weighted error rate, observed spend, and distinct services needing attention. Include comparison dates and mark incomplete totals.
4. Show daily error rate and daily p95 for the highest-priority service by default. Allow switching services and highlight the first day of sustained degradation.
5. Include a compact sortable eight-service table and links to spend and data quality details.

### Service comparison

- Include service, region, business criticality, health, coverage, requests, errors, error rate, share of errors, median daily p95, peak daily p95, spend and trend lines.
- Default to highest urgency first. Allow sorting by each numeric metric, including absolute errors and error percentage independently. Keep missing values last.
- Selecting a service opens its detail page with the current reporting window and region.

### Service detail

- Show the service tier, current health, triggered rules, latest daily values and previous-week comparison.
- Align charts for requests, errors, error rate, daily p95, spend and cost per 1,000 requests on a shared date axis. Show exact values on hover or keyboard focus.
- Mark gaps, suspected anomalies and flagged billing entries. Provide a daily table and links to the relevant quality issues.
- Show the latest day against the previous day and the same weekday one week earlier. Include the seven-day comparison for sustained changes.

### Cost and efficiency

- Rank services by observed spend and cost per 1,000 requests in separate horizontal bar charts.
- Show daily cost, share of spend, coverage, request growth versus cost growth, unit-cost changes and unusual spikes. Flag credits and incomplete periods.
- Provide an estimated 30-day cost per service alongside observed spend using the method in section 6. P2 adds calendar-month forecasts.

### Data quality

- Show raw row count, expected and accepted records, duplicates, quarantined rows, missing combinations, and coverage by metric.
- List date, service, region, issue type, source row references, raw values, treatment and affected metrics. Support filtering by issue type and linking back to the service.
- Keep missing records visible even when there is no source row. Show the suspected service mapping as an unverified explanation.

### Shared interactions

- Provide 7-day, 14-day, 30-day and custom inclusive ranges ending by default on the latest source date. Support service and region filters, plus health and tier filters on the comparison table.
- Preserve filters in the URL and browser history. Provide a clear reset action. Keep period totals and weekly alert windows visibly labelled.
- Support loading, empty, partial, failed and retry states. Show the last successful data date if a refresh fails. Never present missing data as healthy or zero.
- Use text labels alongside colors, keyboard-accessible controls, readable units, and tabular alternatives for charts. Keep the priority list usable on narrow screens.

## 5. Data quality rules

Apply validation before aggregation. Trim whitespace and accept unambiguous numeric strings with a recorded normalization. Validate service aliases against the catalog and check for collisions before merging. Count exact duplicates once. Quarantine conflicting records when their identity cannot be determined. Retain unaffected fields when an individual metric is invalid.

| Observed issue | Required treatment |
|---|---|
| Identical payments-api records on Oct 12 | Count once. Exclude 92,895 duplicate requests, 280 errors and $92.04. |
| Payments-API on Oct 19 alongside payments-api | Keep the canonical row. Quarantine the case variant with 588,035 requests, 737 errors, 46 ms p95 and $147.03. It resembles gateway traffic. Require source verification before reassignment. |
| Missing web-gateway on Oct 19 | Show a gap and 29/30 coverage. Keep any cost estimate separate from observed totals. |
| Null p95 for media-resize on Oct 5 and auth-api on Oct 15 | Preserve other metrics and break the latency line on those dates. |
| Search cost of −$130.28 on Oct 9 | Include in observed net spend, flag as unverified, exclude from forecasting baselines. |

Also handle invalid dates, unknown services or regions, empty files, missing entire days, partial latest days, malformed numbers, negative counts, errors above requests, and negative latency. Quarantine invalid identities. Exclude invalid metric values from dependent calculations and report the reason. Keep legitimate zero traffic distinguishable from missing observations.

## 6. Metrics and comparisons

Compute metrics once on the server for all pages and exports. Use decimal arithmetic for money and round only for display. Return rates in percentage units, so 1.14 means 1.14%.

| Metric | Definition |
|---|---|
| Error rate | 100 × sum(errors) / sum(requests) over rows with both values valid |
| Error contribution | 100 × service errors / total errors across the comparison population in the selected dates and region |
| Typical latency | Median of valid daily p95 values for a service and region |
| Peak latency | Maximum daily p95 with its date |
| Observed spend | Sum of accepted signed costs. Show covered days and any negative entries. |
| Spend share | 100 × service spend / total net spend for the comparison population, when total spend is positive |
| Cost per 1,000 requests | 1,000 × sum(cost) / sum(requests) over rows with both values valid |
| Relative change | 100 × (current − previous) / previous for a positive baseline |
| Error rate change | Current percentage minus previous percentage, expressed in percentage points |
| Coverage | Valid expected records / expected records for each metric and window |

- Return null with a reason for undefined ratios, missing baselines and zero denominators. A known zero error count with positive requests gives a 0% rate.
- Keep contribution denominators across services when drilling into a single service. Display the denominator scope. Add requests, errors and cost across regions. Show separate regional p95 series when more than one region applies. A true period or cross-region p95 requires latency distributions.
- Compare the latest seven calendar days through the selected end date with the preceding seven. Read earlier history outside the display range when available. Show both windows and their coverage. For Oct 30, compare Oct 24–30 with Oct 17–23.
- Compare traffic with the same weekday because weekend volume in this file falls roughly 37–41%. Avoid triggering weekend traffic alerts from a Friday-to-Saturday comparison.
- For the trailing 30-day estimate, use observed costs for covered days and fill missing days using the mean of valid costs for that service and region on matching weekdays within the window. Keep flagged signed costs in observed days. Require at least two clean matching weekdays per estimated day. Otherwise show insufficient history. Show the number of estimated days and method.
- P2 calendar-month forecast uses month-to-date net spend plus matching-weekday estimates for missing and remaining days. Clearly label the target month, forecast date and assumptions.

## 7. Attention rules

Use these proposed defaults until service-specific targets are available. Evaluate against each service's own history by region. Keep quality flags independent of performance alerts.

| Severity | Proposed trigger |
|---|---|
| Critical | Weekly error rate at least doubles and rises by at least 0.5 percentage points |
| Critical | Weekly median daily p95 at least doubles |
| Critical | Both error rate and latency meet their warning thresholds |
| Warning | Weekly error rate rises at least 30% with at least 1,000 requests in each window |
| Warning | Weekly median daily p95 rises at least 25% |
| Warning | Weekly cost per 1,000 requests rises at least 20% using clean cost observations |
| Warning | Daily requests drop or rise by more than 30% versus the same weekday last week |
| Warning | Daily clean spend rises more than 30% versus the same weekday last week |

Require complete valid comparison windows for each weekly rule. Skip only the affected rule if its inputs are incomplete. Flag unavailable comparisons. For a zero prior error rate, use the absolute 0.5 percentage point increase for the critical rule. Display any known alerts even when another metric is missing.

Group triggered rules by service and region. Show the highest severity first, then business criticality, recent error count and duration. Count affected services once. Show **Unknown** when core error or latency comparisons are unavailable and no alert fires. Otherwise show **Healthy** when no rule fires.

For an onset estimate, identify the first day of the current run of at least three consecutive days with error rate or p95 above its corresponding weekly warning threshold relative to the seven days before the run. Keep that baseline fixed for the run. If evidence is insufficient, omit the onset date. Explain each alert with its actual values, threshold and dates.

## 8. HTTP API

Proposed base path is `/api/v1`. Serve JSON by default. The backend loads the source file and exposes a consistent validated snapshot. No upload or manual source editing is required.

| Method | Endpoint | Response data |
|---|---|---|
| GET | `/catalog` | Service IDs, tiers, expected regions, available dates and latest source date for filters |
| GET | `/overview` | Requests, errors, error rate, net spend, distinct affected service count, comparison values and coverage |
| GET | `/services` | Sortable service summaries with health, metrics, contributions, coverage and weekly changes |
| GET | `/services/{serviceId}` | Service metadata, regional summaries, latest values, comparison windows and daily records |
| GET | `/trends` | Daily points grouped by service and region, including explicit nulls and issue references |
| GET | `/alerts` | Ranked alerts with severity, rule, service, region, onset, baseline, current value, change, threshold and evidence dates |
| GET | `/costs` | Observed totals, service breakdown, spend shares, unit costs, growth, 30-day estimates, estimated days and billing flags |
| GET | `/data-quality` | Coverage summary and issues with source references, affected fields and treatment |
| GET | `/settings` | P2 effective rules and tier overrides |
| PATCH | `/settings` | P2 validate and persist authorized changes atomically, return effective settings and recalculate alerts |
| GET | `/export` | P2 filtered CSV for services, daily records, costs or issues |

### Request and response conventions

- Reporting endpoints accept optional `from`, `to`, `service` and `region`. Default to the latest 30 days. The detail path supplies the service ID. Alert windows and 30-day estimates are anchored to `to` and return their own ranges.
- Services also accepts `health`, `tier`, `sort` and `order=asc|desc`. Alerts accepts `severity`. Data quality accepts `type`. Export requires `dataset=services|daily|costs|issues`.
- Trends accepts comma-separated `metrics` from `requests,errors,error_rate_pct,p95_ms,cost_usd,cost_per_1k`. Return points in ascending date order.
- Return JSON as `{ "data": ..., "meta": ... }`. Reporting metadata includes `snapshot_id`, `from`, `to`, `latest_date`, `filters`, `coverage`, `comparison_windows` and `warnings`. Return numbers without display formatting. Keep unavailable fields null and explain them in warnings.
- Return 200 with empty results for valid filters without data, 400 for invalid ranges or unsupported parameters, 404 for unknown service detail IDs and 503 for an unavailable source with no usable snapshot. Use `{ "error": { "code": "...", "message": "...", "field": "..." } }` for errors.

Example requests

```http
GET /api/v1/overview?from=2026-10-01&to=2026-10-30
GET /api/v1/services?sort=error_rate_pct&order=desc
GET /api/v1/services/search?to=2026-10-30
GET /api/v1/trends?service=search&metrics=error_rate_pct,p95_ms
GET /api/v1/alerts?severity=critical&to=2026-10-30
GET /api/v1/costs?region=ap-south-1
GET /api/v1/data-quality?type=duplicate
```

## 9. Acceptance criteria for the supplied file

1. The dashboard shows eight services, 241 raw rows, 240 expected service-days and 239 accepted service-days after removing one duplicate and quarantining one suspect row. There are 237 valid daily latency observations.
2. Search ranks first for errors and error rate with 79,002 errors across 6,930,654 requests, approximately 1.14%. It appears first in Needs attention on Oct 30.
3. Search weekly error rate increases from about 0.84% to 2.70%. Median daily p95 rises from 264 ms to 1,102 ms. Oct 30 shows 9,911 errors, 3.59% error rate and 1,389 ms p95.
4. Reports has the highest median daily p95 at 963.5 ms. Search has the highest single-day p95 at 1,389 ms. Both rankings are available.
5. Web-gateway leads observed spend at $3,838.46 for 29 days. Its separate 30-day estimate is $3,986.12 using the other three Mondays. Payments-api observed spend is $2,427.94.
6. Search net spend is $3,183.93 with a visible negative-cost flag. Reports has the highest unit cost at about $4.55 per 1,000 requests.
7. The two missing latency points appear as gaps. The Oct 19 gateway gap remains visible even though the source has eight rows that day.
8. Opening an alert, inspecting a service and navigating back preserves the selected filters. The API, charts, tables and exports agree for equivalent scopes.
9. Zero traffic, missing baselines, incomplete windows and invalid filters produce the documented states without fabricated values or misleading healthy indicators.
