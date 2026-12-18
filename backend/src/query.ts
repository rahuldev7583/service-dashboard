import { z } from "zod";
import { deployments, services, type Deployment, type load } from "./source.js";
import { aggregate, metricNames } from "./metrics.js";
import { dates, shift, windows } from "./utils.js";

const sortFields = [
    ...metricNames.filter((m) => m !== "p95_ms"),
    "median_p95_ms",
    "peak_p95_ms",
    "error_share_pct",
    "spend_share_pct",
    "service",
    "health",
];

export const healthOrder = ["critical", "warning", "unknown", "healthy"];

const filters = z
    .object({
        from: z.iso.date(),
        to: z.iso.date(),
        region: z.enum(deployments.map((d) => d.region)),
        service: z.enum(services),
        tier: z.enum(["critical", "non-critical"]),
        health: z.enum(healthOrder),
        sort: z.enum(sortFields),
        order: z.enum(["asc", "desc"]),
        severity: z.enum(["critical", "warning"]),
        metrics: z.string().refine((v) => v.split(",").every((m) => metricNames.includes(m))),
        type: z.enum([
            "duplicate",
            "conflict",
            "normalized",
            "missing_record",
            "ambiguous_service",
            "unknown_service",
            "unknown_region",
            "negative_cost",
            "invalid_date",
            "missing_value",
            "invalid_value",
        ]),
        dataset: z.enum(["services", "daily", "costs", "issues"]),
    })
    .partial();

export type Query = z.infer<typeof filters>;

export const serviceFilters = ["tier", "health", "sort", "order"] as const;

export function parseQuery(input: Record<string, unknown>, id: string | undefined, extra: (keyof Query)[]) {
    const allowed = ["from", "to", "region", ...extra];
    if (!id) allowed.push("service");
    if (extra.includes("dataset")) {
        if (input.dataset === "services") allowed.push(...serviceFilters);
        if (input.dataset === "issues") allowed.push("type");
    }
    const unknown = Object.keys(input).find((field) => !allowed.includes(field));
    if (unknown !== undefined) return { error: unknown };
    const parsed = filters.safeParse(input);
    if (!parsed.success) return { error: String(parsed.error.issues[0].path[0]) };
    if (id) parsed.data.service = id;
    return { query: parsed.data };
}

export function context(loaded: NonNullable<ReturnType<typeof load>>, query: Query) {
    const { snapshot, meta: base } = loaded;
    const { warnings } = base;
    const end = query.to ?? snapshot.latest ?? query.from;
    const start = query.from ?? (end ? shift(end, -29) : undefined);
    if (
        start &&
        end &&
        (start > end ||
            Date.parse(end) - Date.parse(start) > 3660 * 86400000 ||
            start < "0002-01-01" ||
            end > "9998-12-31")
    )
        return null;
    const service = query.service;
    const match = (d: Deployment) =>
        (!service || d.service.toLowerCase() === service) && (!query.region || d.region === query.region);
    const inRange = (date: string) => !!start && !!end && date >= start && date <= end;
    const issues = snapshot.issues.filter(
        (i) => match(i) && (inRange(i.date) || (i.type === "invalid_date" && !query.from && !query.to)),
    );
    const selected = deployments.filter(match);
    const days =
        start && end && snapshot.first && snapshot.latest && start <= snapshot.latest && end >= snapshot.first
            ? dates(start, end)
            : [];
    const population = [...snapshot.rows.values()].filter(
        (r) => inRange(r.date) && (!query.region || r.region === query.region),
    );
    const denominator = aggregate(population);
    const scoped = population.filter(match);
    const totals = aggregate(scoped);
    const coverage = {
        expected: days.length * selected.length,
        ...totals.coverage,
    };
    if (!scoped.length) warnings.push("No observations for these filters.");
    if (scoped.length && (!denominator.errors || !denominator.cost_usd || denominator.cost_usd < 0))
        warnings.push("Shares require positive totals for the selected dates and region.");
    if (issues.length) warnings.push("Review flagged records in data-quality.");
    if (Object.values(coverage).some((v) => v < coverage.expected))
        warnings.push("Incomplete coverage. Totals include observed values only.");
    if (scoped.some((r) => !r.requests)) warnings.push("Rates unavailable for missing or zero request counts.");
    const meta = {
        ...base,
        from: start ?? null,
        to: end ?? null,
        filters: query,
        coverage,
        comparison_windows: end ? windows(end) : null,
        share_scope: "All services in selected dates and region",
    };

    return { snapshot, query, meta, issues, selected, days, end: days[days.length - 1], scoped, denominator, totals, match, inRange };
}

export type Context = NonNullable<ReturnType<typeof context>>;
