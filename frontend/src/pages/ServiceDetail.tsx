import { useReport } from "../hooks/useReport";
import { AlertList } from "../components/AlertList";
import { TrendChart } from "../components/charts";
import { IssueTable } from "../components/IssueTable";
import { Empty, ExportButton, Status } from "../components/ui";
import {
  METRICS,
  METRIC_LABELS,
  addDays,
  formatDate,
  formatDateRange,
  formatMetric,
  formatNumber,
} from "../utils/format";
import type { Coverage, Metric, Week } from "../types";

const DAYS_PER_WEEK = 7;

// Which coverage counter tells us whether a metric had data every day.
const COVERAGE_FIELD: Record<Metric, keyof Coverage> = {
  requests: "requests",
  errors: "errors",
  error_rate_pct: "error_rate",
  p95_ms: "p95_ms",
  cost_usd: "cost_usd",
  cost_per_1k: "cost_usd",
};

/** Weekly latency is reported as the median of the daily P95 values. */
function weeklyValue(week: Week, metric: Metric) {
  return metric === "p95_ms" ? week.median_p95_ms : week[metric];
}

export default function ServiceDetail() {
  const { data, meta } = useReport("detail");
  const { data: quality } = useReport("data-quality");

  if (!data.regions?.length) return <Empty />;

  const service = data.regions[0];
  const { today, yesterday, last_week } = data.latest[0];
  const { current, previous } = service.comparison;

  const latestDays = [today, yesterday, last_week];
  const weeks = [current, previous];
  const headers = [
    "Metric",
    ...latestDays.map((d) => formatDate(d.date)),
    formatDateRange(addDays(meta.to, -6), meta.to),
    formatDateRange(addDays(meta.to, -13), addDays(meta.to, -7)),
  ];

  return (
    <>
      <div className="between">
        <div className="tools">
          <Status value={service.health} />
          {service.region} · {service.tier} service
        </div>
        <ExportButton dataset="daily" />
      </div>

      <AlertList onServicePage />

      <section className="panel">
        <h2 className="panel-title">Daily and weekly comparisons</h2>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {headers.map((header) => (
                  <th key={header}>{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {METRICS.map((metric) => (
                <tr key={metric}>
                  <td>{METRIC_LABELS[metric]}</td>
                  {latestDays.map((d) => (
                    <td key={d.date}>{formatMetric(metric, d[metric])}</td>
                  ))}
                  {weeks.map((week, index) => {
                    const daysCovered = week.coverage[COVERAGE_FIELD[metric]];
                    return (
                      <td key={index}>
                        {formatMetric(metric, weeklyValue(week, metric))}{" "}
                        <small>
                          {daysCovered < DAYS_PER_WEEK ? "partial" : ""}
                        </small>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note">
          Weekly latency is the median daily P95.{" "}
          {formatNumber(service.coverage.accepted)} of{" "}
          {formatNumber(service.coverage.expected)} records available.
        </p>
      </section>

      <section className="pair">
        {METRICS.map((metric) => (
          <TrendChart
            key={metric}
            metric={metric}
            rows={data.daily}
            service={service.service}
            onset={service.comparison.onset}
          />
        ))}
      </section>

      <IssueTable issues={quality.issues} />

      <section className="panel">
        <h2 className="panel-title">Daily records</h2>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                {METRICS.map((metric) => (
                  <th key={metric}>{METRIC_LABELS[metric]}</th>
                ))}
                <th>Flags</th>
              </tr>
            </thead>
            <tbody>
              {data.daily.toReversed().map((d) => (
                <tr key={d.date}>
                  <td>{formatDate(d.date)}</td>
                  {METRICS.map((metric) => (
                    <td key={metric}>{formatMetric(metric, d[metric])}</td>
                  ))}
                  <td>{d.issues.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
