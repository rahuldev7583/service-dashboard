import { test, expect, afterAll } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { aggregate } from "./metrics.js";
import { validate } from "./source.js";

const temp = mkdtempSync(join(tmpdir(), "dashboard-test-"));
process.env.SETTINGS_FILE = join(temp, "settings.json");
process.env.PORT = "0";
const server = (await import("./index.js")).server!;
if (!server.listening) await once(server, "listening");

afterAll(() => {
  server.close();
  rmSync(temp, { recursive: true, force: true });
});
const address = server.address();
if (!address || typeof address === "string") throw Error("Missing TCP address");
const url = "http://127.0.0.1:" + address.port + "/api/v1/";
async function get(path: string) {
  const response = await fetch(url + path);
  expect(response.status).toBe(200);
  return (await response.json()) as any;
}

test("health check", async () => {
  expect(await get("health")).toEqual({ status: "ok" });
});

test("source coverage and service identity", async () => {
  expect((await get("catalog")).data.deployments).toHaveLength(8);
  const { data } = await get("data-quality");
  expect(data).toMatchObject({
    raw_rows: 241,
    expected: 240,
    accepted: 239,
    p95_ms: 237,
    duplicates: 1,
    quarantined: 1,
    missing: 1,
  });
  expect((await get("services/payments-api")).data.regions[0].cost_usd).toBe(2427.94);
});
test("search severity and comparisons", async () => {
  const { data } = await get("services?sort=error_rate_pct&order=desc");
  expect(data[0]).toMatchObject({
    service: "search",
    requests: 6930654,
    errors: 79002,
    peak_p95_ms: 1389,
  });
  expect(data[0].comparison.previous.median_p95_ms).toBe(264);
  expect(data[0].comparison.current.median_p95_ms).toBe(1102);
  expect((await get("alerts")).data[0]).toMatchObject({
    service: "search",
    severity: "critical",
    onset: "2026-10-21",
  });
  expect((await get("overview")).data.needs_attention).toBeGreaterThan(0);
  expect((await get("services/search")).data.daily.at(-1).errors).toBe(9911);
});
test("costs preserve observations and separate imputation", async () => {
  const { data } = await get("costs");
  const cost = (id: string) => data.services.find((r: { service: string }) => r.service === id);
  expect(cost("web-gateway").cost_usd).toBe(3838.46);
  expect(cost("web-gateway").trailing_30.estimate_usd).toBe(3986.12);
  expect(cost("search").cost_usd).toBe(3183.93);
  expect(cost("reports").cost_per_1k).toBeCloseTo(4.55);
});
test("gaps and filtering", async () => {
  const { data } = await get("trends?service=web-gateway&metrics=requests");
  expect(data[18].requests).toBeNull();
  expect(data[18]).not.toHaveProperty("errors");
  expect((await get("trends?service=auth-api")).data[14].p95_ms).toBeNull();
  expect((await get("services?from=2026-11-01&to=2026-11-02")).data).toEqual([]);
  const csv = await fetch(url + "export?dataset=daily&service=auth-api");
  expect((await csv.text()).split("\r\n")).toHaveLength(31);
});
test("invalid requests and settings", async () => {
  for (const path of ["services?from=2026-10-21&to=2026-10-01", "trends?metrics=abc", "export", "alerts?x=0"])
    expect((await fetch(url + path)).status).toBe(400);
  expect((await fetch(url + "services/unknown")).status).toBe(404);
  expect(
    (
      await fetch(url + "settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: '{"traffic_pct":-1}',
      })
    ).status,
  ).toBe(400);
});
test("zero requests never produces a rate", () => {
  const snapshot = validate([
    {
      date: "2026-10-01",
      service: "search",
      region: "ap-southeast-1",
      requests: 0,
      errors: 0,
      p95_ms: null,
      cost_usd: 1,
    },
  ]);
  expect(aggregate([...snapshot.rows.values()]).error_rate_pct).toBeNull();
});

test("settings persist and update reporting without changing the source", async () => {
  const patch = await fetch(url + "settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tiers: { search: "critical" } }),
  });
  expect(patch.status).toBe(200);
  expect((await Bun.file(process.env.SETTINGS_FILE!).json()).tiers.search).toBe("critical");
  expect((await get("services/search")).data.regions[0].tier).toBe("critical");
  expect((await get("settings")).data.tiers.ledger).toBe("critical");
});
