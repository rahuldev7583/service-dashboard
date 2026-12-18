import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  CircleX,
  Database,
  Percent,
  Wallet,
} from "lucide-react";
import { useFilters } from "../hooks/useFilters";
import { useReport } from "../hooks/useReport";
import { AlertList } from "../components/AlertList";
import { TrendChart } from "../components/charts";
import { ServiceTable } from "../components/ServiceTable";
import { Change, Empty, Select } from "../components/ui";
import { formatMetric, formatNumber, percentChange } from "../utils/format";

const DAYS_PER_WEEK = 7;

const TOTALS = [
  { key: "requests", label: "Total requests", Icon: Activity, neutral: true },
  { key: "errors", label: "Total errors", Icon: CircleX, neutral: false },
  { key: "error_rate_pct", label: "Error rate", Icon: Percent, neutral: false },
  { key: "cost_usd", label: "Total spend", Icon: Wallet, neutral: true },
] as const;

export default function Overview() {
  const { data: overview } = useReport("overview");
  const { data: services } = useReport("services");
  const { data: trends } = useReport("trends");
  const { data: quality } = useReport("data-quality");
  const { linkTo, params, setFilters } = useFilters();

  if (!services.length) return <Empty />;

  // Service shown in the trend charts; defaults to the first (most urgent).
  const focused =
    services.find((s) => s.service === params.get("focus")) ?? services[0];
  const focusedTrend = trends.filter((d) => d.service === focused.service);

  // A week is partial if any service is missing any day in it.
  const fullWeek = services.length * DAYS_PER_WEEK;
  const isPartial =
    overview.previous.coverage.accepted < fullWeek ||
    overview.current.coverage.accepted < fullWeek;

  return (
    <>
      <section id="totals" className="panel stats">
        {TOTALS.map(({ key, label, Icon, neutral }) => (
          <div key={key}>
            <span className="stat-label">
              <Icon size={16} />
              {label}
            </span>
            <strong>{formatMetric(key, overview[key])}</strong>
            <div className="flex items-center gap-2">
              <Change
                value={percentChange(
                  overview.current[key],
                  overview.previous[key],
                )}
                neutral={neutral}
              />
              <small title="Latest 7 days compared with the preceding 7 days">
                weekly{isPartial && " · partial"}
              </small>
            </div>
          </div>
        ))}
      </section>

      <AlertList />

      <section id="trends">
        <div className="between section-title">
          <h2>Service trends</h2>
          <Select
            label="Chart service"
            value={focused.service}
            options={services.map((s) => s.service)}
            onChange={(focus) => setFilters({ focus })}
          />
        </div>
        <div className="pair">
          <TrendChart
            metric="error_rate_pct"
            rows={focusedTrend}
            service={focused.service}
            onset={focused.comparison.onset}
          />
          <TrendChart
            metric="p95_ms"
            rows={focusedTrend}
            service={focused.service}
            onset={focused.comparison.onset}
          />
        </div>
      </section>

      <section id="services" className="panel">
        <div className="between panel-title">
          <h2>Service health</h2>
          <Link className="link" to={linkTo("/services")}>
            View all services <ArrowRight size={15} />
          </Link>
        </div>
        <ServiceTable data={services} />
      </section>

      <Link
        id="quality"
        className="panel panel-title between"
        to={linkTo("/data-quality")}
      >
        <span className="flex gap-2 items-center">
          <Database size={16} />
          Data quality · {formatNumber(quality.accepted)}/
          {formatNumber(quality.expected)} records ·{" "}
          {formatNumber(quality.issues.length)} issues
        </span>
        <ArrowRight size={16} />
      </Link>
    </>
  );
}
