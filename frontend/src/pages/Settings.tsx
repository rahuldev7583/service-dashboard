import type { FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useReport } from "../hooks/useReport";
import { saveSettings } from "../api/client";
import type { Settings as SettingsData } from "../types";

type ThresholdKey = Exclude<keyof SettingsData, "tiers">;

const THRESHOLD_LABELS: Record<ThresholdKey, string> = {
  error_warning_pct: "Error rate increase for warning (%)",
  error_critical_pct: "Error rate increase for critical (%)",
  error_points: "Minimum critical increase (percentage points)",
  minimum_requests: "Minimum requests for warning in each week",
  latency_warning_pct: "P95 increase for warning (%)",
  latency_critical_pct: "P95 increase for critical (%)",
  traffic_pct: "Daily traffic change vs last week (%)",
  spend_pct: "Daily spend increase vs last week (%)",
  unit_cost_pct: "Weekly cost per 1k increase (%)",
};
const THRESHOLD_KEYS = Object.keys(THRESHOLD_LABELS) as ThresholdKey[];

/** Request counts are whole numbers; the rest are percentages. */
function inputLimits(key: ThresholdKey) {
  if (key === "minimum_requests") return { min: 1, step: 1 };
  return { min: 0.01, step: 0.01, max: 10000 };
}

export default function Settings() {
  const { data: settings } = useReport("settings");
  const queryClient = useQueryClient();

  const save = useMutation({
    mutationFn: saveSettings,
    // Thresholds affect every report, so refetch everything.
    onSuccess: () => queryClient.invalidateQueries(),
  });

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const updated: SettingsData = { ...settings, tiers: { ...settings.tiers } };
    for (const key of THRESHOLD_KEYS) {
      updated[key] = Number(form.get(key));
    }
    for (const service of Object.keys(settings.tiers)) {
      updated.tiers[service] = String(form.get(service));
    }
    save.mutate(updated);
  }

  let statusMessage = "";
  if (save.error) statusMessage = save.error.message;
  else if (save.isSuccess) statusMessage = "Changes saved";

  return (
    <form id="settings" onChange={() => save.reset()} onSubmit={handleSubmit}>
      <div className="pair">
        <section className="panel form">
          <h2>Alert thresholds</h2>
          <p>
            Weekly rules compare two consecutive seven-day windows. Critical
            thresholds must be at least as high as warning thresholds.
          </p>
          {THRESHOLD_KEYS.map((key) => (
            <label key={key}>
              {THRESHOLD_LABELS[key]}
              <input
                name={key}
                type="number"
                required
                defaultValue={settings[key]}
                {...inputLimits(key)}
              />
            </label>
          ))}
        </section>

        <section className="panel form">
          <h2>Service criticality</h2>
          <p>
            Business criticality sets the priority among services with the same
            alert severity.
          </p>
          {Object.entries(settings.tiers).map(([service, tier]) => (
            <label key={service}>
              {service}
              <select name={service} defaultValue={tier}>
                <option value="critical">Critical</option>
                <option value="non-critical">Non-critical</option>
              </select>
            </label>
          ))}
        </section>
      </div>

      <div className="tools mt-5">
        <button className="primary" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save changes"}
        </button>
        <span role="status">{statusMessage}</span>
      </div>
    </form>
  );
}
