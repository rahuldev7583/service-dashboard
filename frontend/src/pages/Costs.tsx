import { Link } from "react-router-dom";
import { useFilters } from "../hooks/useFilters";
import { useReport } from "../hooks/useReport";
import { TrendChart } from "../components/charts";
import { IssueTable } from "../components/IssueTable";
import { Empty, ExportButton } from "../components/ui";
import {
  formatDate,
  formatDelta,
  formatMoney,
  formatNumber,
  formatPercent,
  humanize,
} from "../utils/format";
import type { Cost, Day } from "../types";

const TABLE_HEADERS = [
  "Service",
  "Spend",
  "Share",
  "30-day estimate",
  "Forecast",
  "Weekly spend Δ",
  "Requests Δ",
  "Unit cost Δ",
  "Coverage",
];

/** Sum of an estimate across services, or null if any service lacks one. */
function totalEstimate(
  rows: Cost[],
  field: "trailing_30" | "month_forecast",
): number | null {
  if (rows.some((row) => row[field].estimate_usd == null)) return null;
  return rows.reduce((sum, row) => sum + row[field].estimate_usd!, 0);
}

/**
 * One point per date with the summed cost of all services. The day is null
 * unless every service reported a cost for it. Sums in cents to avoid
 * floating-point drift.
 */
function dailyTotalCost(days: Day[]): Day[] {
  const dates = [...new Set(days.map((d) => d.date))];
  return dates.map((date) => {
    const sameDay = days.filter((d) => d.date === date);
    const complete = sameDay.every((d) => d.cost_usd != null);
    const cents = sameDay.reduce(
      (sum, d) => sum + Math.round((d.cost_usd ?? 0) * 100),
      0,
    );
    return { ...sameDay[0], cost_usd: complete ? cents / 100 : null };
  });
}

export default function Costs() {
  const { data, meta } = useReport("costs");
  const { data: trends } = useReport("trends");
  const { data: alerts } = useReport("alerts");
  const { linkTo } = useFilters();

  if (!data.services?.length) return <Empty />;
  const rows = data.services;

  const summary = [
    { label: "Observed spend", value: data.total_usd },
    { label: "30-day estimate", value: totalEstimate(rows, "trailing_30") },
    {
      label: `Forecast through ${formatDate(rows[0].month_forecast.to)}`,
      value: totalEstimate(rows, "month_forecast"),
    },
  ];

  const costAlerts = alerts.flatMap((alert) =>
    alert.rules
      .filter((rule) => rule.rule.includes("cost"))
      .map((rule) => ({ service: alert.service, rule })),
  );

  return (
    <>
      <div className="between">
        <small>
          USD · {formatNumber(meta.coverage.cost_usd)} of{" "}
          {formatNumber(meta.coverage.expected)} costs observed
        </small>
        <ExportButton dataset="costs" />
      </div>

      <section className="panel stats three">
        {summary.map(({ label, value }) => (
          <div key={label}>
            {label}
            <strong>{formatMoney(value)}</strong>
          </div>
        ))}
      </section>

      {costAlerts.map(({ service, rule }) => (
        <Link
          key={service + rule.rule}
          className="link"
          to={linkTo(`/services/${service}`)}
        >
          {service} · {humanize(rule.rule)} increased{" "}
          {formatDelta(rule.change_pct)}
        </Link>
      ))}

      <section className="pair">
        <CostRanking rows={rows} metric="cost_usd" title="Observed spend" />
        <CostRanking
          rows={rows}
          metric="cost_per_1k"
          title="Cost per 1k requests"
        />
      </section>

      <TrendChart
        metric="cost_usd"
        rows={dailyTotalCost(trends)}
        service="Complete days"
      />

      <section className="panel">
        <h2 className="panel-title">Spend by service</h2>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {TABLE_HEADERS.map((header) => (
                  <th key={header}>{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.service}>
                  <td>
                    <Link
                      className="link"
                      to={linkTo(`/services/${row.service}`)}
                    >
                      {row.service}
                    </Link>
                  </td>
                  <td>{formatMoney(row.cost_usd)}</td>
                  <td>{formatPercent(row.spend_share_pct)}</td>
                  <td title={row.trailing_30.estimated_dates.join(", ")}>
                    {formatMoney(row.trailing_30.estimate_usd)}
                  </td>
                  <td>{formatMoney(row.month_forecast.estimate_usd)}</td>
                  <td>{formatDelta(row.changes.cost_pct)}</td>
                  <td>{formatDelta(row.changes.requests_pct)}</td>
                  <td>{formatDelta(row.changes.unit_cost_pct)}</td>
                  <td>
                    {formatNumber(row.coverage.cost_usd)}/
                    {formatNumber(row.coverage.expected)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note">
          Missing and future days use the mean of at least two non-negative
          costs on matching weekdays. Negative entries count toward net spend. A
          dash indicates insufficient data.
        </p>
      </section>

      <IssueTable issues={rows.flatMap((row) => row.billing_flags)} />
    </>
  );
}

type CostRankingProps = {
  rows: Cost[];
  metric: "cost_usd" | "cost_per_1k";
  title: string;
};

/** Horizontal bar chart of services, highest first. */
function CostRanking({ rows, metric, title }: CostRankingProps) {
  const { linkTo } = useFilters();

  const sorted = rows.toSorted(
    (a, b) => (b[metric] ?? -Infinity) - (a[metric] ?? -Infinity),
  );
  const largest = Math.max(1, ...rows.map((row) => Math.abs(row[metric] ?? 0)));

  function barWidth(value: number | null) {
    return `${(Math.max(0, value ?? 0) / largest) * 100}%`;
  }

  return (
    <figure aria-label={title} className="panel rank">
      <h2>{title}</h2>
      {sorted.map((row) => (
        <Link key={row.service} to={linkTo(`/services/${row.service}`)}>
          <span>{row.service}</span>
          <div>
            <i style={{ width: barWidth(row[metric]) }} />
          </div>
          <b>{formatMoney(row[metric])}</b>
        </Link>
      ))}
    </figure>
  );
}
