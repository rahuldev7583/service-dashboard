import { Search } from "lucide-react";
import { useFilters } from "../hooks/useFilters";
import { useReport } from "../hooks/useReport";
import { ServiceTable } from "../components/ServiceTable";
import { ExportButton, Select } from "../components/ui";
import { formatNumber } from "../utils/format";

const HEALTH_OPTIONS = ["healthy", "critical", "warning", "unknown"];
const TIER_OPTIONS = ["critical", "non-critical"];

export default function Services() {
  const { params, setFilters } = useFilters();
  const { data: services } = useReport("services");

  const search = params.get("q") || "";
  const tier = params.get("tier") || "";
  const health = params.get("health") || "";

  const searchTerm = search.trim().toLowerCase();
  const visible = services.filter(
    (s) =>
      (!tier || s.tier === tier) &&
      (!health || s.health === health) &&
      s.service.includes(searchTerm),
  );

  return (
    <section className="panel">
      <div className="between panel-title">
        <div className="tools">
          <label className="control">
            <Search size={16} />
            <input
              aria-label="Search services"
              placeholder="Search services"
              value={search}
              // Replace history while typing so Back skips each keystroke.
              onChange={(e) => setFilters({ q: e.target.value }, true)}
            />
          </label>
          <Select
            label="Health"
            placeholder="All health states"
            value={health}
            options={HEALTH_OPTIONS}
            onChange={(health) => setFilters({ health })}
          />
          <Select
            label="Criticality"
            placeholder="All tiers"
            value={tier}
            options={TIER_OPTIONS}
            onChange={(tier) => setFilters({ tier })}
          />
        </div>
        <ExportButton
          dataset="services"
          extraParams={["tier", "health", "sort", "order"]}
        />
      </div>

      <ServiceTable data={visible} full />

      <p className="note">
        {formatNumber(visible.length)} services shown. Coverage counts accepted
        records.
      </p>
    </section>
  );
}
