import { settings } from "./settings.js";
import { dates, shift } from "./utils.js";
import { key, type Snapshot, type Deployment } from "./source.js";
import { aggregate, change, daily, ratio, type Value } from "./metrics.js";

function week(snapshot: Snapshot, deployment: Deployment, end: string) {
    const rows = dates(shift(end, -6), end)
        .map((date) => snapshot.rows.get(key(deployment, date)))
        .filter((row) => row != null);
    const metrics = aggregate(rows);
    const clean =
        rows.length === 7 &&
        rows.every((row) => row.cost_usd != null && row.cost_usd >= 0 && row.requests != null);
    return { ...metrics, clean_unit_cost: clean ? metrics.cost_per_1k : null };
}

// A sustained run needs three days above the same pre-run baseline.
function findOnset(snapshot: Snapshot, deployment: Deployment, end: string) {
    for (const start of dates(shift(end, -29), shift(end, -2))) {
        const base = week(snapshot, deployment, shift(start, -1));
        if (base.coverage.accepted !== 7) continue;
        const run = dates(start, end).map((date) => snapshot.rows.get(key(deployment, date)));
        const highErrors =
            base.coverage.error_rate === 7 &&
            run.every(
                (row) =>
                    row &&
                    (change(ratio(row.errors, row.requests), base.error_rate_pct) ?? 0) >= settings.error_warning_pct,
            );
        const highLatency =
            base.coverage.p95_ms === 7 &&
            run.every(
                (row) => row && (change(row.p95_ms, base.median_p95_ms) ?? 0) >= settings.latency_warning_pct,
            );
        if (highErrors || highLatency) return start;
    }
    return null;
}

type Week = ReturnType<typeof week>;
type Day = ReturnType<typeof daily>;

function compare(current: Week, previous: Week, today: Day, lastWeek: Day) {
    const complete = (field: keyof Week["coverage"]) =>
        current.coverage[field] === 7 && previous.coverage[field] === 7;
    const errorsReady =
        complete("error_rate") && current.error_rate_pct != null && previous.error_rate_pct != null;
    return {
        error_rate_pct: errorsReady ? change(current.error_rate_pct, previous.error_rate_pct) : null,
        error_points: errorsReady ? current.error_rate_pct! - previous.error_rate_pct! : null,
        latency_pct: complete("p95_ms") ? change(current.median_p95_ms, previous.median_p95_ms) : null,
        unit_cost_pct: change(current.clean_unit_cost, previous.clean_unit_cost),
        weekday_requests_pct: change(today.requests, lastWeek.requests),
        weekday_cost_pct:
            today.cost_usd != null && today.cost_usd >= 0 ? change(today.cost_usd, lastWeek.cost_usd) : null,
        requests_pct: complete("requests") ? change(current.requests, previous.requests) : null,
        cost_pct: complete("cost_usd") ? change(current.cost_usd, previous.cost_usd) : null,
    };
}

function rule(
    rule: string,
    baseline: Value,
    current: Value,
    threshold_pct: number,
    critical = false,
    period = "weekly",
) {
    return {
        rule,
        severity: critical ? "critical" : "warning",
        baseline,
        current,
        change_pct: change(current, baseline),
        threshold_pct,
        period,
    };
}

export function weekly(snapshot: Snapshot, deployment: Deployment, end: string) {
    const previousEnd = shift(end, -7);
    const current = week(snapshot, deployment, end);
    const previous = week(snapshot, deployment, previousEnd);
    const today = daily(snapshot, deployment, end);
    const lastWeek = daily(snapshot, deployment, previousEnd);
    const changes = compare(current, previous, today, lastWeek);
    const errorGrowth = changes.error_rate_pct ?? 0;
    const latencyGrowth = changes.latency_pct ?? 0;
    const minVolume = Math.min(current.requests ?? 0, previous.requests ?? 0);
    const errorCritical =
        (changes.error_points ?? 0) >= settings.error_points &&
        (previous.error_rate_pct === 0 || errorGrowth >= settings.error_critical_pct);
    const errorWarning = errorGrowth >= settings.error_warning_pct && minVolume >= settings.minimum_requests;
    const latencyWarning = latencyGrowth >= settings.latency_warning_pct;
    const latencyCritical = latencyGrowth >= settings.latency_critical_pct;

    const rules = [];
    if (errorCritical || errorWarning) {
        const threshold = errorCritical ? settings.error_critical_pct : settings.error_warning_pct;
        rules.push(
            rule("error_rate_pct", previous.error_rate_pct, current.error_rate_pct, threshold, errorCritical),
        );
    }
    if (latencyWarning) {
        const threshold = latencyCritical ? settings.latency_critical_pct : settings.latency_warning_pct;
        rules.push(
            rule("median_p95_ms", previous.median_p95_ms, current.median_p95_ms, threshold, latencyCritical),
        );
    }
    if ((changes.unit_cost_pct ?? 0) >= settings.unit_cost_pct)
        rules.push(
            rule("cost_per_1k", previous.clean_unit_cost, current.clean_unit_cost, settings.unit_cost_pct),
        );
    if (Math.abs(changes.weekday_requests_pct ?? 0) > settings.traffic_pct)
        rules.push(
            rule("requests", lastWeek.requests, today.requests, settings.traffic_pct, false, "same_weekday"),
        );
    if ((changes.weekday_cost_pct ?? 0) > settings.spend_pct)
        rules.push(
            rule("cost_usd", lastWeek.cost_usd, today.cost_usd, settings.spend_pct, false, "same_weekday"),
        );

    const critical = errorCritical || latencyCritical || (errorWarning && latencyWarning);
    const incomplete = changes.error_points == null || changes.latency_pct == null;
    let health = incomplete ? "unknown" : "healthy";
    if (rules.length) health = critical ? "critical" : "warning";
    const onset = errorCritical || errorWarning || latencyWarning ? findOnset(snapshot, deployment, end) : null;
    return { health, rules, onset, current, previous, changes };
}
