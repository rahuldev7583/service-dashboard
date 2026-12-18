import { aggregate, daily, estimate, metricNames, ratio } from "./metrics.js";
import { weekly } from "./alerts.js";
import { healthOrder, type Context } from "./query.js";
import { shift } from "./utils.js";
import { settings } from "./settings.js";
import { z } from "zod";

export function quality(ctx: Context) {
    const { issues, query, snapshot, match, inRange, meta } = ctx;
    const visible = issues.filter((i) => !query.type || i.type === query.type);
    const count = (type: string) => issues.filter((i) => i.type === type).length;
    const quarantine = new Set(
        issues.filter((i) => i.treatment.startsWith("Quarantined")).flatMap((i) => i.source_rows),
    );

    const raw = snapshot.identities.filter(
        (row) =>
            match(row) &&
            (inRange(row.date) || (!query.from && !query.to && !z.iso.date().safeParse(row.date).success)),
    ).length;
    return {
        raw_rows: raw,
        ...meta.coverage,
        duplicates: count("duplicate"),
        quarantined: quarantine.size,
        missing: count("missing_record"),
        issues: visible,
    };
}

export function points({ days, selected, snapshot }: Context) {
    return days.flatMap((date) => selected.map((deployment) => daily(snapshot, deployment, date)));
}

export function trends(ctx: Context) {
    const fields = ctx.query.metrics?.split(",");
    if (!fields) return points(ctx);
    const include = (field: string) => !metricNames.includes(field) || fields.includes(field);
    return points(ctx).map((point) =>
        Object.fromEntries(Object.entries(point).filter(([field]) => include(field))),
    );
}

function serviceSummaries({ selected, scoped, snapshot, days, end, denominator, meta }: Context) {
    const summaries = selected
        .map((d) => {
            const rows = scoped.filter((r) => r.service === d.service && r.region === d.region);
            const stats = aggregate(rows);
            const comparison = weekly(snapshot, d, end);
            return {
                ...d,
                tier: settings.tiers[d.service]!,
                ...stats,
                health: comparison.health,
                comparison,
                error_share_pct: ratio(stats.errors, denominator.errors),
                spend_share_pct: ratio(stats.cost_usd, denominator.cost_usd),
                coverage: { expected: days.length, ...stats.coverage },
            };
        })
        .sort(
            (a, b) =>
                healthOrder.indexOf(a.health) - healthOrder.indexOf(b.health) ||
                a.tier.localeCompare(b.tier) ||
                (b.comparison.current.errors ?? 0) - (a.comparison.current.errors ?? 0) ||
                (a.comparison.onset ?? "z").localeCompare(b.comparison.onset ?? "z"),
        );
    if (
        summaries.some(
            (r) =>
                r.comparison.changes.error_rate_pct == null ||
                r.comparison.changes.latency_pct == null ||
                r.comparison.changes.unit_cost_pct == null,
        )
    )
        meta.warnings.push("Some comparisons lack complete observations or a positive baseline.");

    return summaries;
}

export function services(ctx: Context) {
    const { query } = ctx;
    const summaries = serviceSummaries(ctx);
    const results = summaries.filter(
        (r) => (!query.tier || query.tier === r.tier) && (!query.health || query.health === r.health),
    );
    if (query.sort || query.order) {
        const field = query.sort ?? "health";
        results.sort((a, b) => {
            const left = field === "health" ? healthOrder.indexOf(a.health) : Reflect.get(a, field);
            const right = field === "health" ? healthOrder.indexOf(b.health) : Reflect.get(b, field);
            if (left == null || right == null) return Number(left == null) - Number(right == null);
            return (query.order === "desc" ? -1 : 1) * (left > right ? 1 : left < right ? -1 : 0);
        });
    }

    return results;
}

export function alerts(ctx: Context) {
    return serviceSummaries(ctx)
        .filter((r) => r.comparison.rules.length)
        .map((r) => ({
            service: r.service,
            region: r.region,
            tier: r.tier,
            severity: r.health,
            onset: r.comparison.onset,
            rules: r.comparison.rules,
            recent_errors: r.comparison.current.errors,
            weekday_dates: [shift(ctx.end, -7), ctx.end],
        }))
        .filter((alert) => !ctx.query.severity || alert.severity === ctx.query.severity);
}

export function overview(ctx: Context) {
    const { snapshot, match, scoped, end } = ctx;
    const active = alerts(ctx);
    const recent = [...snapshot.rows.values()].filter(
        (r) => match(r) && r.date >= shift(end, -13) && r.date <= end,
    );
    const split = shift(end, -6);
    const fleet = (rows: typeof scoped) => {
        const { requests, errors, cost_usd, error_rate_pct, coverage } = aggregate(rows);
        return { requests, errors, cost_usd, error_rate_pct, coverage };
    };
    return {
        ...fleet(scoped),
        needs_attention: new Set(active.map((a) => a.service)).size,
        current: fleet(recent.filter((r) => r.date >= split)),
        previous: fleet(recent.filter((r) => r.date < split)),
    };
}

export function detail(ctx: Context) {
    const { snapshot, selected, end } = ctx;
    return {
        service: ctx.query.service,
        regions: serviceSummaries(ctx),
        daily: points(ctx),
        latest: selected.map((d) => ({
            today: daily(snapshot, d, end),
            yesterday: daily(snapshot, d, shift(end, -1)),
            last_week: daily(snapshot, d, shift(end, -7)),
        })),
    };
}

export function costs(ctx: Context) {
    const { snapshot, issues, meta, end } = ctx;
    const costs = serviceSummaries(ctx).map((r) => ({
        service: r.service,
        region: r.region,
        cost_usd: r.cost_usd,
        cost_per_1k: r.cost_per_1k,
        spend_share_pct: r.spend_share_pct,
        coverage: r.coverage,
        changes: r.comparison.changes,
        billing_flags: issues.filter(
            (i) => i.service === r.service && i.region === r.region && i.field === "cost_usd",
        ),
        trailing_30: estimate(snapshot, r, end),
        month_forecast: estimate(snapshot, r, end, true),
    }));
    if (costs.some((c) => c.trailing_30.estimate_usd == null || c.month_forecast.estimate_usd == null))
        meta.warnings.push("Insufficient weekday history for some estimates.");

    return { total_usd: ctx.totals.cost_usd, services: costs };
}
