import { useState, type ReactNode } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  Download,
} from "lucide-react";
import { downloadCsv } from "../api/client";
import { useFilters } from "../hooks/useFilters";
import type { Value } from "../types";
import { formatNumber, humanize } from "../utils/format";

type SelectProps = {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  icon?: ReactNode;
  /** Label for an extra "no selection" option, e.g. "All regions". */
  placeholder?: string;
};

export function Select({
  label,
  value,
  options,
  onChange,
  icon,
  placeholder,
}: SelectProps) {
  return (
    <label className="control">
      {icon}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
      <ChevronDown size={14} />
    </label>
  );
}

export function Status({ value }: { value: string }) {
  return (
    <span className={`status ${value}`}>
      <i />
      {humanize(value)}
    </span>
  );
}

type ChangeProps = {
  value: Value;
  /** Show no good/bad colour, for metrics where up isn't worse (e.g. traffic). */
  neutral?: boolean;
};

/** A percent change with an arrow. Increases are red, decreases green. */
export function Change({ value, neutral = false }: ChangeProps) {
  if (value == null) return <span title="No comparable baseline">—</span>;

  let tone = "";
  if (!neutral && value > 0) tone = "up";
  if (!neutral && value < 0) tone = "down";

  const Arrow = value >= 0 ? ArrowUpRight : ArrowDownRight;

  return (
    <span className={`change ${tone}`}>
      {value !== 0 && <Arrow size={15} />}
      <span className="sr-only">{value < 0 ? "Decrease" : "Increase"}</span>
      {formatNumber(Math.abs(value))}%
    </span>
  );
}

type ExportButtonProps = {
  dataset: string;
  /** Page-specific query params to include, on top of the shared filters. */
  extraParams?: string[];
};

export function ExportButton({ dataset, extraParams = [] }: ExportButtonProps) {
  const { apiParams, pickParams, params } = useFilters();
  const [failed, setFailed] = useState(false);

  async function handleClick() {
    setFailed(false);
    const query = new URLSearchParams(apiParams);
    pickParams(...extraParams).forEach((value, key) => query.set(key, value));
    const search = params.get("q")?.trim().toLowerCase();

    try {
      await downloadCsv(dataset, query.toString(), search);
    } catch {
      setFailed(true);
    }
  }

  return (
    <button className="control" onClick={handleClick}>
      <Download size={15} />
      {failed ? "Retry export" : "Export CSV"}
    </button>
  );
}

export function Empty({
  children = "No observations for these filters.",
}: {
  children?: ReactNode;
}) {
  return <div className="empty">{children}</div>;
}

export function Loading() {
  return (
    <p role="status" className="empty">
      Loading service data…
    </p>
  );
}
