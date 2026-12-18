import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { services } from "./source.js";

const threshold = z.number().positive().max(10000);
const schema = z.strictObject({
    tiers: z.partialRecord(z.enum(services), z.enum(["critical", "non-critical"])),
    error_warning_pct: threshold,
    error_critical_pct: threshold,
    error_points: threshold,
    latency_warning_pct: threshold,
    latency_critical_pct: threshold,
    minimum_requests: z.int().positive(),
    unit_cost_pct: threshold,
    traffic_pct: threshold,
    spend_pct: threshold,
});

export type Settings = z.infer<typeof schema>;

const defaults: Settings = {
    tiers: Object.fromEntries(
        services.map((id) => [
            id,
            ["auth-api", "payments-api", "web-gateway", "ledger"].includes(id) ? "critical" : "non-critical",
        ]),
    ),
    error_warning_pct: 30,
    error_critical_pct: 100,
    error_points: 0.5,
    latency_warning_pct: 25,
    latency_critical_pct: 100,
    minimum_requests: 1000,
    unit_cost_pct: 20,
    traffic_pct: 30,
    spend_pct: 30,
};

// Vercel functions can only write to /tmp, which is cleared on cold starts.
const defaultFile = process.env.VERCEL
    ? "/tmp/settings.json"
    : fileURLToPath(new URL("../settings.json", import.meta.url));
const file = process.env.SETTINGS_FILE || defaultFile;

export let settings = existsSync(file) ? schema.parse(JSON.parse(readFileSync(file, "utf8"))) : defaults;
export function update(body: unknown) {
    const result = schema.partial().safeParse(body);
    if (!result.success || !Object.keys(result.data).length) return false;
    const next = {
        ...settings,
        ...result.data,
        tiers: { ...settings.tiers, ...result.data.tiers },
    };
    if (
        next.error_warning_pct > next.error_critical_pct ||
        next.latency_warning_pct > next.latency_critical_pct
    )
        return false;
    writeFileSync(file + ".tmp", JSON.stringify(next, null, 2));
    renameSync(file + ".tmp", file);
    settings = next;
    return true;
}
