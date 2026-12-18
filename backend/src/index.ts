import express, { type RequestHandler, type ErrorRequestHandler, type Response } from "express";
import cors from "cors";
import { deployments, load, services } from "./source.js";
import { settings, update } from "./settings.js";
import { csv } from "./utils.js";
import { context, parseQuery, serviceFilters, type Context, type Query } from "./query.js";
import * as reports from "./reports.js";

export const app = express();
const api = express.Router();

const localOrigins = [5173, 4173].flatMap((port) => [
    `http://localhost:${port}`,
    `http://127.0.0.1:${port}`,
]);

const allowedOrigins = (process.env.FRONTEND_ORIGIN ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean)
    .concat(localOrigins);

app.use(cors({ origin: allowedOrigins }));

app.use("/api/v1", api);

function fail(res: Response, status: number, code: string, message: string, field: string | null = null) {
    return res.status(status).json({ error: { code, message, field } });
}

api.get("/settings", (_, res) => res.json({ data: settings, meta: {} }));

api.patch("/settings", express.json(), (req, res) => {
    if (!update(req.body))
        return fail(
            res,
            400,
            "invalid_settings",
            "Check service tiers and positive thresholds. Warning must be at or below critical.",
        );
    return res.json({ data: settings, meta: {} });
});

app.get(["/health", "/api/v1/health"], (_, res) => res.json({ status: "ok" }));

const datasets = {
    services: reports.services,
    daily: reports.points,
    costs: (ctx: Context) => reports.costs(ctx).services,
    issues: (ctx: Context) => reports.quality(ctx).issues,
};

type Report = (ctx: Context) => unknown;

function report(handler: Report | "export", ...extra: (keyof Query)[]): RequestHandler {
    return (req, res) => {
        const id = req.params.serviceId as string | undefined;
        if (id && !services.includes(id)) return fail(res, 404, "unknown_service", "Unknown service", "service");
        const { query, error } = parseQuery(req.query, id, extra);
        if (!query) return fail(res, 400, "invalid_filter", "Unsupported parameter or value", error);

        const source = load();
        if (!source) return fail(res, 503, "source_unavailable", "Unable to read usage data");
        const ctx = context(source, query);
        if (!ctx) return fail(res, 400, "invalid_range", "Use an ascending range of at most 3661 days", "from");
        const empty = !ctx.days.length || !ctx.selected.length;
        if (handler === "export") {
            const { dataset } = query;
            if (!dataset) return fail(res, 400, "missing_dataset", "Choose an export dataset", "dataset");
            const rows = empty && dataset !== "issues" ? [] : datasets[dataset](ctx);
            return csv(res, dataset, rows);
        }
        const data = empty && handler !== reports.quality ? [] : handler(ctx);
        return res.json({ data, meta: ctx.meta });
    };
}

api.get("/catalog", (req, res) => {
    const field = Object.keys(req.query)[0];
    if (field !== undefined) return fail(res, 400, "invalid_filter", "Unsupported parameter or value", field);
    const source = load();
    if (!source) return fail(res, 503, "source_unavailable", "Unable to read usage data");
    const data = {
        deployments: deployments.map((d) => ({ ...d, tier: settings.tiers[d.service] })),
        dates: source.snapshot.available,
    };
    return res.json({ data, meta: source.meta });
});

api.get("/overview", report(reports.overview));
api.get("/services", report(reports.services, ...serviceFilters));
api.get("/services/:serviceId", report(reports.detail));
api.get("/trends", report(reports.trends, "metrics"));
api.get("/alerts", report(reports.alerts, "severity"));
api.get("/costs", report(reports.costs));
api.get("/data-quality", report(reports.quality, "type"));
api.get("/export", report("export", "dataset"));

app.use((_, res) => fail(res, 404, "not_found", "Unknown route"));

const errors: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err.status === 400 || err instanceof URIError)
        return fail(res, 400, "invalid_request", "Malformed request");
    console.error(err);
    return fail(res, 500, "internal_error", "Unable to process request");
};

app.use(errors);

const port = Number(process.env.PORT || 3000);

const host = process.env.HOST || "127.0.0.1";

// Vercel serves the exported app itself; everywhere else, start a server.
export default app;
export const server = process.env.VERCEL ? null : app.listen(port, host);

server?.on("listening", () => console.log("Dashboard API listening"));
