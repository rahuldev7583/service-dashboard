import { Link, useNavigate } from "react-router-dom";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight } from "lucide-react";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { useFilters } from "../hooks/useFilters";
import { useReport } from "../hooks/useReport";
import {
  formatMetric,
  formatMoney,
  formatNumber,
  formatPercent,
} from "../utils/format";
import { RED, Sparkline } from "./charts";
import { Empty, Status } from "./ui";
import type { Service, Value } from "../types";

// Extra columns shown only on the Services page, not the overview.
const FULL_ONLY_COLUMNS = [
  "tier",
  "error_share_pct",
  "peak_p95_ms",
  "cost_per_1k",
  "coverage",
];

const formatLatency = (value: Value) => formatMetric("p95_ms", value);

/** A sortable numeric column. Missing values sort last. */
function numberColumn(
  key: keyof Service,
  header: string,
  format: (value: Value) => string = formatNumber,
): ColumnDef<Service> {
  return {
    id: key,
    header,
    accessorFn: (row) => row[key] ?? undefined,
    sortUndefined: "last",
    cell: (cell) => format(cell.getValue<Value>()),
  };
}

function SortIcon(props: { active: boolean; descending: boolean }) {
  if (!props.active) return <ArrowUpDown />;
  return props.descending ? <ArrowDown /> : <ArrowUp />;
}

type ServiceTableProps = {
  data: Service[];
  /** Show every column (Services page) instead of the overview subset. */
  full?: boolean;
};

export function ServiceTable({ data, full = false }: ServiceTableProps) {
  const { linkTo, params, setFilters } = useFilters();
  const navigate = useNavigate();
  const { data: trends } = useReport("trends");

  // Sorting is stored in the URL so it survives reloads and exports.
  const sortColumn = params.get("sort");
  const sortDesc = params.get("order") === "desc";

  const allColumns: ColumnDef<Service>[] = [
    {
      id: "service",
      header: "Service",
      accessorKey: "service",
      cell: ({ row }) => (
        <Link
          className="service"
          to={linkTo(`/services/${row.original.service}`)}
        >
          {row.original.service}
        </Link>
      ),
    },
    {
      id: "health",
      header: "Health",
      accessorKey: "health",
      cell: (cell) => <Status value={cell.getValue<string>()} />,
    },
    {
      id: "region",
      header: "Region",
      accessorKey: "region",
      enableSorting: false,
    },
    {
      id: "tier",
      header: "Criticality",
      accessorKey: "tier",
      enableSorting: false,
    },
    numberColumn("requests", "Requests"),
    numberColumn("errors", "Errors"),
    numberColumn("error_rate_pct", "Error rate", formatPercent),
    numberColumn("error_share_pct", "Error share", formatPercent),
    numberColumn("median_p95_ms", "Median P95", formatLatency),
    numberColumn("peak_p95_ms", "Peak P95", formatLatency),
    numberColumn("cost_usd", "Spend", formatMoney),
    numberColumn("cost_per_1k", "Cost / 1k", formatMoney),
    {
      id: "coverage",
      header: "Coverage",
      cell: ({ row }) => {
        const { accepted, expected } = row.original.coverage;
        return `${formatNumber(accepted)}/${formatNumber(expected)}`;
      },
    },
    {
      id: "trend",
      header: "Error trend",
      cell: ({ row }) => {
        const service = row.original;
        const errorRates = trends
          .filter((day) => day.service === service.service)
          .map((day) => day.error_rate_pct);
        const color = service.health === "critical" ? RED : undefined;
        return <Sparkline values={errorRates} color={color} />;
      },
    },
    { id: "open", header: "", cell: () => <ChevronRight size={15} /> },
  ];

  const columns = full
    ? allColumns
    : allColumns.filter((column) => !FULL_ONLY_COLUMNS.includes(column.id!));

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    state: {
      sorting: sortColumn ? [{ id: sortColumn, desc: sortDesc }] : [],
    },
  });

  if (!data.length) return <Empty />;

  function toggleSort(columnId: string) {
    const isDescending = columnId === sortColumn && sortDesc;
    setFilters({ sort: columnId, order: isDescending ? "asc" : "desc" });
  }

  function ariaSort(columnId: string) {
    if (columnId !== sortColumn) return undefined;
    return sortDesc ? "descending" : "ascending";
  }

  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {table.getHeaderGroups()[0].headers.map(({ column }) => {
              const title = String(column.columnDef.header ?? "");
              return (
                <th
                  key={column.id}
                  data-column={column.id}
                  aria-sort={ariaSort(column.id)}
                >
                  {column.getCanSort() ? (
                    <button onClick={() => toggleSort(column.id)}>
                      {title}
                      <SortIcon
                        active={column.id === sortColumn}
                        descending={sortDesc}
                      />
                    </button>
                  ) : (
                    title
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr
              key={row.id}
              className="clickable"
              onClick={(e) => {
                // Let links inside the row handle their own clicks.
                if ((e.target as Element).closest("a")) return;
                navigate(linkTo(`/services/${row.original.service}`));
              }}
            >
              {row.getVisibleCells().map((cell) => (
                <td key={cell.id} data-column={cell.column.id}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
