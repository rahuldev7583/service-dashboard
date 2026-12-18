import { useId } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Day, Metric, Value } from "../types";
import {
  METRIC_LABELS,
  formatDate,
  formatMetric,
  formatNumber,
} from "../utils/format";

export const BLUE = "#326af6";
export const RED = "#d83b46";

/** Tiny inline trend line for table cells. */
export function Sparkline({
  values,
  color = BLUE,
}: {
  values: Value[];
  color?: string;
}) {
  return (
    <div className="spark" aria-hidden="true">
      <AreaChart
        width={82}
        height={26}
        data={values.map((value) => ({ value }))}
        margin={{ top: 3, left: 1, right: 1, bottom: 2 }}
        accessibilityLayer={false}
      >
        <YAxis hide domain={["dataMin", "dataMax"]} />
        <Area
          dataKey="value"
          type="monotone"
          stroke={color}
          strokeWidth={1.6}
          fill={color}
          fillOpacity={0.08}
          dot={false}
          isAnimationActive={false}
        />
      </AreaChart>
    </div>
  );
}

type TrendChartProps = {
  rows: Day[];
  metric: Metric;
  /** Series name shown in the chart legend. */
  service?: string;
  /** Date the current incident started; drawn as a dashed line. */
  onset?: string | null;
};

/** Daily chart of one metric, with the latest value shown above it. */
export function TrendChart({ rows, metric, service, onset }: TrendChartProps) {
  const gradientId = useId().replaceAll(":", "");
  const label = METRIC_LABELS[metric];
  const color = metric === "error_rate_pct" || metric === "errors" ? RED : BLUE;
  const latest = rows.at(-1);

  const onsetIndex = rows.findIndex((row) => row.date === onset);
  const onsetInSecondHalf = onsetIndex > rows.length / 2;

  function formatTick(value: number) {
    if (metric === "error_rate_pct") return formatNumber(value, 2) + "%";
    const prefix = metric.startsWith("cost") ? "$" : "";
    return prefix + formatNumber(value, 2);
  }

  return (
    <figure className="panel trace" aria-label={`${label} ${service ?? ""}`}>
      <figcaption className="between">
        <h2>{label}</h2>
        <span className="series">
          <i style={{ background: color }} />
          {service}
        </span>
      </figcaption>

      <div className="reading">
        {formatMetric(metric, latest?.[metric] ?? null)}{" "}
        <small>{latest && formatDate(latest.date)}</small>
      </div>

      <ResponsiveContainer height={168} width="100%" minWidth={0}>
        <AreaChart
          data={rows}
          syncId="daily"
          margin={{ left: 0, right: 12, top: 12, bottom: 0 }}
          aria-label={`${label} by day. Use arrow keys for values.`}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity=".18" />
              <stop offset="100%" stopColor={color} stopOpacity=".01" />
            </linearGradient>
          </defs>
          <CartesianGrid
            vertical={false}
            stroke="#e2e7ef"
            strokeDasharray="3 4"
          />
          <XAxis
            dataKey="date"
            tickFormatter={(date) => formatDate(date)}
            axisLine={false}
            tickLine={false}
            minTickGap={49}
            tickMargin={10}
            interval="preserveStartEnd"
          />
          <YAxis
            tickFormatter={formatTick}
            axisLine={false}
            tickLine={false}
            width={53}
            tickCount={5}
            domain={["auto", "auto"]}
          />
          <Tooltip
            isAnimationActive={false}
            labelFormatter={(date) => formatDate(String(date), true)}
            formatter={(value) => [formatMetric(metric, Number(value)), label]}
            contentStyle={{ borderRadius: 7, fontSize: 12 }}
          />
          <Area
            dataKey={metric}
            type="monotone"
            stroke={color}
            strokeWidth={2.5}
            fill={`url(#${gradientId})`}
            dot={rows.length === 1}
            activeDot={{ r: 4 }}
            isAnimationActive={false}
          />
          {onset && onsetIndex >= 0 && (
            <ReferenceLine
              x={onset}
              stroke="#a76b72"
              strokeDasharray="4 4"
              label={{
                value: `${formatDate(onset)} onset`,
                position: onsetInSecondHalf
                  ? "insideTopRight"
                  : "insideTopLeft",
                fontSize: 12,
                fill: "#90515a",
              }}
            />
          )}
        </AreaChart>
      </ResponsiveContainer>

      {/* Text version of the chart for screen readers and keyboard users. */}
      <details className="sr-only focus-within:not-sr-only">
        <summary>Daily {label}</summary>
        {rows.map((row) => (
          <p key={row.date}>
            {formatDate(row.date)} {formatMetric(metric, row[metric])}
          </p>
        ))}
      </details>
    </figure>
  );
}
