import { useRef, type FormEvent } from "react";
import { CalendarDays, ChevronDown, X } from "lucide-react";
import { useFilters } from "../hooks/useFilters";
import { addDays, formatDateRange } from "../utils/format";

const PRESET_DAYS = [7, 14, 30];
const DEFAULT_DAYS = 30;

type PeriodPickerProps = {
  /** First and last dates with data. */
  firstDate: string;
  lastDate: string;
};

export function PeriodPicker({ firstDate, lastDate }: PeriodPickerProps) {
  const { params, setFilters } = useFilters();
  const dialog = useRef<HTMLDialogElement>(null);

  const to = params.get("to") || lastDate;
  const from = params.get("from") || addDays(to, 1 - DEFAULT_DAYS);

  function applyPeriod(from: string, to: string) {
    setFilters({ from, to });
    dialog.current?.close();
  }

  function applyPreset(days: number) {
    const start = addDays(lastDate, 1 - days);
    // Don't start before the first day with data.
    applyPeriod(start < firstDate ? firstDate : start, lastDate);
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const newFrom = String(form.get("from"));
    const newTo = String(form.get("to"));
    if (newFrom > newTo) {
      alert("Choose a start date before the end date.");
      return;
    }
    applyPeriod(newFrom, newTo);
  }

  return (
    <>
      <button className="control" onClick={() => dialog.current?.showModal()}>
        <CalendarDays size={16} />
        {formatDateRange(from, to)}
        <ChevronDown size={14} />
      </button>

      <dialog ref={dialog} aria-label="Reporting period">
        <div className="between">
          <h2>Reporting period</h2>
          <button aria-label="Close" onClick={() => dialog.current?.close()}>
            <X size={18} />
          </button>
        </div>

        <div className="flex gap-2 my-4">
          {PRESET_DAYS.map((days) => (
            <button
              key={days}
              className="control"
              onClick={() => applyPreset(days)}
            >
              Last {days} days
            </button>
          ))}
        </div>

        {/* The key resets the inputs when the period changes elsewhere. */}
        <form key={from + to} onSubmit={handleSubmit}>
          <div className="flex gap-3">
            <label className="grid gap-1">
              From
              <input
                type="date"
                name="from"
                min={firstDate}
                max={lastDate}
                required
                defaultValue={from}
              />
            </label>
            <label className="grid gap-1">
              To
              <input
                type="date"
                name="to"
                min={firstDate}
                max={lastDate}
                required
                defaultValue={to}
              />
            </label>
          </div>
          <button className="primary mt-4">Apply dates</button>
        </form>
      </dialog>
    </>
  );
}
