import { Link } from "react-router-dom";
import { useFilters } from "../hooks/useFilters";
import { useReport } from "../hooks/useReport";
import { formatDate, humanize } from "../utils/format";
import { Empty } from "./ui";
import type { Issue } from "../types";

const HEADERS = [
  "Date",
  "Service",
  "Region",
  "Issue",
  "Field",
  "Treatment",
  "Source",
];

export function IssueTable({ issues }: { issues: Issue[] }) {
  const { linkTo } = useFilters();
  const { data: catalog } = useReport("catalog");

  // Issues can reference services that aren't deployed; those get no link.
  const knownServices = new Set(catalog.deployments.map((d) => d.service));

  return (
    <section className="panel">
      <h2 className="panel-title">Data quality issues</h2>
      {issues.length === 0 ? (
        <Empty>No issues in this selection.</Empty>
      ) : (
        <div className="scroll">
          <table className="issues">
            <thead>
              <tr>
                {HEADERS.map((header) => (
                  <th key={header}>{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {issues.map((issue, index) => (
                <tr key={index}>
                  <td>{formatDate(issue.date)}</td>
                  <td>
                    {knownServices.has(issue.service) ? (
                      <Link
                        className="link"
                        to={linkTo(`/services/${issue.service}`)}
                      >
                        {issue.service}
                      </Link>
                    ) : (
                      issue.service
                    )}
                  </td>
                  <td>{issue.region}</td>
                  <td>{humanize(issue.type)}</td>
                  <td>{issue.field}</td>
                  <td>{issue.treatment}</td>
                  <td>
                    <SourceRows issue={issue} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function SourceRows({ issue }: { issue: Issue }) {
  if (!issue.raw.length) return "Missing";
  return (
    <details>
      <summary>Row {issue.source_rows.join(", ")}</summary>
      <pre>{JSON.stringify(issue.raw, null, 2)}</pre>
    </details>
  );
}
