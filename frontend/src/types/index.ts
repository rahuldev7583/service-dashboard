export type Value = number | null;
export type Metric =
  | "requests"
  | "errors"
  | "error_rate_pct"
  | "cost_usd"
  | "cost_per_1k"
  | "p95_ms";
export type Totals = Record<Exclude<Metric, "cost_per_1k" | "p95_ms">, Value>;
export type Coverage = Record<
  | "expected"
  | "accepted"
  | "requests"
  | "errors"
  | "error_rate"
  | "p95_ms"
  | "cost_usd",
  number
>;
export interface Deployment {
  service: string;
  region: string;
  tier: string;
}
export interface Day extends Record<Metric, Value> {
  date: string;
  service: string;
  region: string;
  issues: string[];
}
export interface Rule {
  rule: string;
  current: Value;
  baseline: Value;
  change_pct: Value;
  threshold_pct: number;
  period: string;
}
export interface Alert extends Deployment {
  onset: string | null;
  rules: Rule[];
  severity: string;
  recent_errors: Value;
  weekday_dates: string[];
}
export type Week = Totals & {
  median_p95_ms: Value;
  cost_per_1k: Value;
  coverage: Coverage;
};
export interface Service extends Deployment, Week {
  health: string;
  error_share_pct: Value;
  peak_p95_ms: Value;
  peak_date: string;
  comparison: {
    current: Week;
    previous: Week;
    onset: string | null;
    rules: Rule[];
  };
}
export interface Issue {
  service: string;
  region: string;
  date: string;
  type: string;
  field: string;
  treatment: string;
  raw: Record<string, unknown>[];
  source_rows: number[];
}
export interface Quality extends Coverage {
  issues: Issue[];
  raw_rows: number;
  duplicates: number;
  missing: number;
  quarantined: number;
}
type Estimate = {
  from: string;
  to: string;
  estimated_dates: string[];
  estimate_usd: Value;
  method: string;
};
export interface Cost {
  service: string;
  region: string;
  coverage: Coverage;
  cost_usd: Value;
  cost_per_1k: Value;
  spend_share_pct: Value;
  billing_flags: Issue[];
  changes: Record<string, Value>;
  trailing_30: Estimate;
  month_forecast: Estimate;
}
export type Settings = { tiers: Record<string, string> } & Record<
  | "error_warning_pct"
  | "error_critical_pct"
  | "error_points"
  | "latency_warning_pct"
  | "latency_critical_pct"
  | "minimum_requests"
  | "unit_cost_pct"
  | "traffic_pct"
  | "spend_pct",
  number
>;
export interface Reports {
  catalog: { dates: string[]; deployments: Deployment[] };
  overview: Totals & { current: Week; previous: Week; needs_attention: number };
  alerts: Alert[];
  services: Service[];
  detail: {
    regions: Service[];
    daily: Day[];
    latest: { today: Day; yesterday: Day; last_week: Day }[];
  };
  trends: Day[];
  costs: { total_usd: Value; services: Cost[] };
  "data-quality": Quality;
  settings: Settings;
}
export interface ResponseData<T> {
  data: T;
  meta: {
    warnings: string[];
    coverage: Coverage;
    from: string;
    to: string;
    latest_date: string;
  };
}
