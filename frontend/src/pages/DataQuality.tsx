import { useFilters } from "../hooks/useFilters";
import { useReport } from "../hooks/useReport";
import { IssueTable } from "../components/IssueTable";
import { ExportButton, Select } from "../components/ui";
import { formatNumber, humanize } from "../utils/format";

const COVERAGE_FIELDS = [
  "requests",
  "errors",
  "error_rate",
  "p95_ms",
  "cost_usd",
] as const;

export default function DataQuality() {
  const { data: quality } = useReport("data-quality");
  const { params, setFilters } = useFilters();
  const issueType = params.get("type") || "";

  const counts = [
    { label: "Raw records", value: quality.raw_rows },
    { label: "Expected", value: quality.expected },
    { label: "Accepted", value: quality.accepted },
    { label: "Duplicates", value: quality.duplicates },
    { label: "Quarantined", value: quality.quarantined },
    { label: "Missing days", value: quality.missing },
  ];

  const issueTypes = [...new Set(quality.issues.map((issue) => issue.type))];
  const visibleIssues = issueType
    ? quality.issues.filter((issue) => issue.type === issueType)
    : quality.issues;

  function coverageWidth(observed: number) {
    if (!quality.expected) return "0%";
    return `${(observed / quality.expected) * 100}%`;
  }

  return (
    <>
      <div className="panel stats six">
        {counts.map(({ label, value }) => (
          <div key={label}>
            {label}
            <strong>{formatNumber(value)}</strong>
          </div>
        ))}
      </div>

      <section className="panel rank">
        <h2>Metric coverage</h2>
        {COVERAGE_FIELDS.map((field) => (
          <div className="bar" key={field}>
            <span>{humanize(field)}</span>
            <div>
              <i style={{ width: coverageWidth(quality[field]) }} />
            </div>
            <b>
              {formatNumber(quality[field])} / {formatNumber(quality.expected)}
            </b>
          </div>
        ))}
      </section>

      <div className="between">
        <Select
          label="Issue type"
          placeholder="All issue types"
          options={issueTypes}
          value={issueType}
          onChange={(type) => setFilters({ type })}
        />
        <ExportButton dataset="issues" extraParams={["type"]} />
      </div>

      <IssueTable issues={visibleIssues} />
    </>
  );
}
