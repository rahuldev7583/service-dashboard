import { dates } from "./utils.js";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";

export const regions: Record<string, string[]> = {
    "auth-api": ["ap-south-1"],
    "payments-api": ["ap-south-1"],
    search: ["ap-southeast-1"],
    notifications: ["ap-south-1"],
    reports: ["eu-west-1"],
    "media-resize": ["us-east-1"],
    "web-gateway": ["ap-south-1"],
    ledger: ["ap-south-1"],
};
export const services = Object.keys(regions);

export const deployments = services.flatMap((service) =>
    regions[service].map((region) => ({ service, region })),
);
export type Deployment = (typeof deployments)[number];
export const key = (d: Deployment, date: string) => [d.service, d.region, date].join("/");

export type Row = Deployment & {
    date: string;
    requests: number | null;
    errors: number | null;
    p95_ms: number | null;
    cost_usd: number | null;
};

type Issue = Deployment & {
    date: string;
    type: string;
    field: string;
    treatment: string;
    source_rows: number[];
    raw: unknown[];
};

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

type Flag = (type: string, field: string, treatment: string) => void;

function readMetrics(raw: Record<string, unknown>, flag: Flag) {
    function numeric(field: string, count = false) {
        let value = raw[field];
        if (typeof value === "string" && /^[+-]?\d+(\.\d+)?$/.test(value.trim())) {
            value = Number(value);
            flag("normalized", field, "Converted numeric string");
        }
        if (
            typeof value !== "number" ||
            !Number.isFinite(value) ||
            (count && !Number.isSafeInteger(value)) ||
            (field !== "cost_usd" && value < 0)
        ) {
            flag(value == null ? "missing_value" : "invalid_value", field, "Excluded from dependent calculations");
            return null;
        }
        return value;
    }
    const requests = numeric("requests", true),
        p95_ms = numeric("p95_ms"),
        cost_usd = numeric("cost_usd");
    let errors = numeric("errors", true);
    if (errors != null && requests != null && errors > requests) {
        flag("invalid_value", "errors", "Excluded errors above requests");
        errors = null;
    }
    if (cost_usd != null && cost_usd < 0)
        flag("negative_cost", "cost_usd", "Included in net spend. Verify credit before forecasting.");

    return { requests, errors, p95_ms, cost_usd };
}

export function validate(input: unknown) {
    if (!Array.isArray(input)) throw Error("Expected an array");
    const records = input;
    const rows = new Map<string, Row>();
    const issues: Issue[] = [];
    const seen = new Map<string, { index: number; signature: string }>();
    const observed = new Set<string>();
    const identities: (Deployment & { date: string })[] = [];
    for (const [index, raw] of input.entries()) {
        const date = text(raw?.date),
            service = text(raw?.service),
            region = text(raw?.region);
        const identity = { date, service, region };
        identities.push(identity);
        function flag(type: string, field: string, treatment: string, refs = [index]) {
            issues.push({
                ...identity,
                type,
                field,
                treatment,
                source_rows: refs.map((i) => i + 1),
                raw: refs.map((i) => records[i]),
            });
        }
        if (!z.iso.date().safeParse(date).success) {
            flag("invalid_date", "date", "Quarantined");
            continue;
        }
        observed.add(date);
        if (!services.includes(service)) {
            const suspect = services.includes(service.toLowerCase());
            flag(
                suspect ? "ambiguous_service" : "unknown_service",
                "service",
                suspect
                    ? "Quarantined pending identity verification. Check for a missing deployment on this date."
                    : "Quarantined",
            );
            continue;
        }
        if (!regions[service].includes(region)) {
            flag("unknown_region", "region", "Quarantined");
            continue;
        }
        if (date !== raw.date || service !== raw.service || region !== raw.region)
            flag("normalized", "identity", "Trimmed whitespace");
        const id = key(identity, date);
        const signature = JSON.stringify(raw, Object.keys(raw).sort());
        const prior = seen.get(id);
        if (prior) {
            const duplicate = signature === prior.signature;
            if (!duplicate) rows.delete(id);
            flag(
                duplicate ? "duplicate" : "conflict",
                "record",
                duplicate ? "Removed repeated row" : "Quarantined conflicting rows",
                [prior.index, index],
            );
            continue;
        }
        seen.set(id, { index, signature });
        rows.set(id, { ...identity, ...readMetrics(raw, flag) });
    }
    const available = [...observed].sort();
    const first = available[0],
        latest = available.at(-1);
    if (first && latest) {
        if (Date.parse(latest) - Date.parse(first) > 3660 * 86400000) throw Error("Invalid source span");
        for (const date of dates(first, latest))
            for (const d of deployments) {
                if (!rows.has(key(d, date)))
                    issues.push({
                        ...d,
                        date,
                        type: "missing_record",
                        field: "record",
                        treatment: "Gap in observed metrics",
                        source_rows: [],
                        raw: [],
                    });
            }
    }
    return { rows, issues, available, first, latest, identities };
}
export type Snapshot = ReturnType<typeof validate>;

// A URL relative to this module, so Vercel bundles the data file with the function.
const source = process.env.USAGE_FILE || fileURLToPath(new URL("../service-usage.json", import.meta.url));

let cached: { snapshot: Snapshot; id: string } | undefined;

export function load() {
    const warnings: string[] = [];
    try {
        const content = readFileSync(source, "utf8");
        const id = createHash("sha1").update(content).digest("hex").slice(0, 16);
        if (cached?.id !== id) cached = { snapshot: validate(JSON.parse(content)), id };
    } catch {
        if (!cached) return null;
        warnings.push("Source unavailable. Showing the last valid snapshot.");
    }

    const { snapshot, id } = cached;
    return { snapshot, meta: { snapshot_id: id, latest_date: snapshot.latest ?? null, warnings } };
}
