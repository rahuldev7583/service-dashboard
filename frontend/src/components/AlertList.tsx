import { Link } from "react-router-dom";
import { ArrowRight, TriangleAlert } from "lucide-react";
import { useFilters } from "../hooks/useFilters";
import { useReport } from "../hooks/useReport";
import {
  METRIC_LABELS,
  formatDate,
  formatMetric,
  formatNumber,
} from "../utils/format";
import { Change, Status } from "./ui";
import type { Alert } from "../types";

type AlertListProps = {
  /**
   * On a service's own page the cards are not links and also show each
   * rule's threshold.
   */
  onServicePage?: boolean;
};

export function AlertList({ onServicePage = false }: AlertListProps) {
  const { data: alerts, meta } = useReport("alerts");
  const { data: services } = useReport("services");
  const { linkTo } = useFilters();

  const hasUnknown = services.some((s) => s.health === "unknown");

  return (
    <section id="attention">
      <div className="between section-title">
        <h2>Needs attention ({formatNumber(alerts.length)})</h2>
        <span className="muted">Week ending {formatDate(meta.to)}</span>
      </div>

      {alerts.length === 0 && (
        <div className="panel p-4">
          No active alerts.
          {hasUnknown && " Some comparisons have insufficient data."}
        </div>
      )}

      {alerts.map((alert) => {
        const className = `incident ${alert.severity}`;
        if (onServicePage) {
          return (
            <div key={alert.service} className={className}>
              <AlertContent alert={alert} showThresholds />
            </div>
          );
        }
        return (
          <Link
            key={alert.service}
            className={className}
            to={linkTo(`/services/${alert.service}`)}
          >
            <AlertContent alert={alert} />
            <span className="primary">
              Investigate <ArrowRight size={16} />
            </span>
          </Link>
        );
      })}
    </section>
  );
}

function AlertContent({
  alert,
  showThresholds = false,
}: {
  alert: Alert;
  showThresholds?: boolean;
}) {
  return (
    <>
      <div className="incident-name">
        <TriangleAlert size={22} />
        <div>
          <div className="flex gap-3 items-center">
            <strong>{alert.service}</strong>
            <Status value={alert.severity} />
          </div>
          <small>
            {alert.region}
            {alert.onset && ` · Since ${formatDate(alert.onset)}`}
          </small>
        </div>
      </div>

      <div className="rules">
        <div>
          <small>Weekly errors</small>
          <b>{formatNumber(alert.recent_errors)}</b>
        </div>
        {alert.rules.map((rule) => (
          <div key={rule.rule}>
            <small>
              {METRIC_LABELS[rule.rule as keyof typeof METRIC_LABELS]}
              {rule.period === "same_weekday" && " vs last week"}
            </small>
            <div className="flex gap-2 items-center">
              {formatMetric(rule.rule, rule.baseline)} <ArrowRight size={14} />
              <b>{formatMetric(rule.rule, rule.current)}</b>
              <Change value={rule.change_pct} />
            </div>
            {showThresholds && (
              <small>
                Alert threshold {formatNumber(rule.threshold_pct)}% change
              </small>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
