import { key, type Row, type Deployment, type Snapshot } from "./source.js";
import { dates, shift } from "./utils.js";

export type Value = number | null;

export function ratio(a: Value, b: Value, scale = 100) {
    return a == null || b == null || b <= 0 ? null : (a * scale) / b;
}

export function change(current: Value, previous: Value) {
    return current == null || previous == null ? null : ratio(current - previous, previous);
}
function sum(values: Value[]) {
    const valid = values.filter((v) => v != null);
    return valid.length ? valid.reduce((total, v) => total + v, 0) : null;
}
function median(values: number[]) {
    const sorted = values.toSorted((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    if (!sorted.length) return null;
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
const cents = (cost: number) => Math.round(cost * 100);

export function aggregate(rows: Row[]) {
    const billed = rows.filter((r) => r.cost_usd != null);
    const priced = billed.filter((r) => r.requests != null);
    const paired = rows.filter((r) => r.requests != null && r.errors != null);
    const latency = rows.filter((r) => r.p95_ms != null);
    const peak = latency.toSorted((a, b) => b.p95_ms! - a.p95_ms!)[0];
    const spend = sum(billed.map((r) => cents(r.cost_usd!)));
    return {
        requests: sum(rows.map((r) => r.requests)),
        errors: sum(rows.map((r) => r.errors)),
        error_rate_pct: ratio(sum(paired.map((r) => r.errors)), sum(paired.map((r) => r.requests))),
        median_p95_ms: median(latency.map((r) => r.p95_ms!)),
        peak_p95_ms: peak?.p95_ms ?? null,
        peak_date: peak?.date ?? null,
        cost_usd: spend == null ? null : spend / 100,
        cost_per_1k: ratio(sum(priced.map((r) => cents(r.cost_usd!))), sum(priced.map((r) => r.requests)), 10),
        coverage: {
            accepted: rows.length,
            requests: rows.filter((r) => r.requests != null).length,
            errors: rows.filter((r) => r.errors != null).length,
            error_rate: paired.length,
            p95_ms: latency.length,
            cost_usd: billed.length,
        },
    };
}
export const metricNames = ["requests", "errors", "error_rate_pct", "p95_ms", "cost_usd", "cost_per_1k"];

export function daily(snapshot: Snapshot, d: Deployment, date: string) {
    const row = snapshot.rows.get(key(d, date)) ?? {
        ...d,
        date,
        requests: null,
        errors: null,
        p95_ms: null,
        cost_usd: null,
    };
    return {
        ...row,
        error_rate_pct: ratio(row.errors, row.requests),
        cost_per_1k: ratio(row.cost_usd, row.requests, 1000),
        issues: snapshot.issues.filter((i) => key(i, i.date) === key(d, date)).map((i) => i.type),
    };
}

export function estimate(snapshot: Snapshot, d: Deployment, end: string, month = false) {
    const from = month ? end.slice(0, 8) + "01" : shift(end, -29);
    const to = month
        ? new Date(Date.UTC(+end.slice(0, 4), +end.slice(5, 7), 0)).toISOString().slice(0, 10)
        : end;
    const window = dates(from, to);
    const missing: string[] = [];
    let total = 0,
        available = true;
    for (const date of window) {
        const cost = date <= end ? snapshot.rows.get(key(d, date))?.cost_usd : null;
        if (cost != null) {
            total += cents(cost);
            continue;
        }
        missing.push(date);
        const samples = window
            .filter((day) => day <= end && new Date(day).getUTCDay() === new Date(date).getUTCDay())
            .map((day) => snapshot.rows.get(key(d, day))?.cost_usd)
            .filter((v) => v != null && v >= 0) as number[];
        if (samples.length < 2) available = false;
        else total += samples.reduce((acc, v) => acc + cents(v), 0) / samples.length;
    }
    return {
        from,
        to,
        as_of: end,
        estimated_dates: missing,
        estimate_usd: available ? Math.round(total) / 100 : null,
        method: "Mean of at least two non-negative matching weekdays in window",
    };
}
