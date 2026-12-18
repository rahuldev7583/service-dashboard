import type { Metric, Value } from "../types";

export const METRIC_LABELS = {
  requests: "Requests",
  errors: "Errors",
  error_rate_pct: "Error rate",
  p95_ms: "P95 latency",
  median_p95_ms: "Median P95",
  cost_usd: "Spend",
  cost_per_1k: "Cost / 1k",
};

export const METRICS: Metric[] = [
  "requests",
  "errors",
  "error_rate_pct",
  "p95_ms",
  "cost_usd",
  "cost_per_1k",
];

const EMPTY = "—";
const DAY_MS = 86_400_000;

const compactFormat = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 2,
});

const usdFormat = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export function formatNumber(value: Value, digits = 1) {
  if (value == null) return EMPTY;
  if (Math.abs(value) >= 1000) {
    return compactFormat.format(value).replace("K", "k");
  }
  return value.toLocaleString("en-US", { maximumFractionDigits: digits });
}

export function formatMoney(value: Value) {
  if (value == null) return EMPTY;
  if (Math.abs(value) < 1000) return usdFormat.format(value);
  const sign = value < 0 ? "-" : "";
  return sign + "$" + formatNumber(Math.abs(value));
}

export function formatPercent(value: Value) {
  if (value == null) return EMPTY;
  if (Math.abs(value) >= 1000) return formatNumber(value) + "%";
  return value.toFixed(2) + "%";
}

/** Formats a value based on its field name: latency, cost, percent or count. */
export function formatMetric(field: string, value: Value) {
  if (value == null) return EMPTY;
  if (field.endsWith("_ms")) return formatNumber(value) + " ms";
  if (field.includes("cost")) return formatMoney(value);
  if (field.endsWith("_pct")) return formatPercent(value);
  return formatNumber(value);
}

/** Signed percent change, e.g. "+12.5%". */
export function formatDelta(value: Value) {
  if (value == null) return EMPTY;
  const sign = value > 0 ? "+" : "";
  return sign + formatNumber(value) + "%";
}

/** "2026-03-14" -> "Mar 14" (or "Mar 14, 2026" with year). */
export function formatDate(date: string, withYear = false) {
  if (!date) return EMPTY;
  return new Date(date + "T00:00:00Z").toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: withYear ? "numeric" : undefined,
  });
}

/** "Mar 1 – 14, 2026", or "Feb 20 – Mar 5, 2026" across months. */
export function formatDateRange(from: string, to: string) {
  if (from === to) return formatDate(to, true);

  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  if (sameMonth) {
    const endDay = Number(to.slice(8, 10));
    const year = to.slice(0, 4);
    return `${formatDate(from)} – ${endDay}, ${year}`;
  }
  return `${formatDate(from)} – ${formatDate(to, true)}`;
}

/** Adds (or subtracts) days from an ISO date string. */
export function addDays(date: string, days: number) {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Percent change from previous to current, or null without a usable baseline. */
export function percentChange(current: Value, previous: Value) {
  if (current == null || previous == null || previous <= 0) return null;
  return (current / previous - 1) * 100;
}

/** "error_rate" -> "Error rate" */
export function humanize(text: string) {
  const spaced = text.replaceAll("_", " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
