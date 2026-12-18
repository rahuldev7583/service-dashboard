import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  Activity,
  ChartNoAxesCombined,
  CheckCheck,
  DatabaseZap,
  Globe2,
  Layers3,
  LayoutDashboard,
  Menu,
  Settings2,
} from "lucide-react";
import { useFilters } from "../hooks/useFilters";
import { useReport } from "../hooks/useReport";
import { formatDate } from "../utils/format";
import { PeriodPicker } from "./PeriodPicker";
import { Select } from "./ui";

const NAV_ITEMS = [
  { path: "/", label: "Overview", Icon: LayoutDashboard },
  { path: "/services", label: "Services", Icon: Layers3 },
  { path: "/costs", label: "Cost & efficiency", Icon: ChartNoAxesCombined },
  { path: "/data-quality", label: "Data quality", Icon: DatabaseZap },
  { path: "/settings", label: "Settings", Icon: Settings2 },
];

export function Layout({ children }: { children: ReactNode }) {
  const { data: catalog } = useReport("catalog");
  const { serviceId, linkTo } = useFilters();
  const { pathname } = useLocation();

  // Mobile navigation drawer.
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);

  const latestDate = catalog.dates.at(-1);
  const isSettings = pathname === "/settings";
  const hasData = catalog.dates.length > 0;

  let title = NAV_ITEMS.find((item) => item.path === pathname)?.label;
  if (pathname === "/") title = "Service overview";
  if (serviceId) title = serviceId;

  useEffect(() => {
    if (menuOpen) sidebar.current?.querySelector("a")?.focus();
  }, [menuOpen]);

  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo(0, 0);
    document.title = `Pulse · ${title}`;
  }, [pathname, title]);

  function closeMenu() {
    setMenuOpen(false);
    menuButton.current?.focus();
  }

  return (
    <>
      {menuOpen && (
        <button
          aria-label="Close navigation"
          tabIndex={-1}
          className="scrim"
          onClick={closeMenu}
        />
      )}

      <aside
        id="navigation"
        ref={sidebar}
        className={menuOpen ? "open" : ""}
        onKeyDown={(e) => e.key === "Escape" && closeMenu()}
      >
        <Link className="brand" to={linkTo("/")}>
          <Activity size={31} strokeWidth={2.8} />
          Pulse
        </Link>
        <nav>
          {NAV_ITEMS.map(({ path, label, Icon }) => (
            <NavLink key={path} to={linkTo(path)} onClick={closeMenu}>
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="latest">
          <CheckCheck size={17} />{" "}
          <div>
            Latest data
            <strong>
              {latestDate ? formatDate(latestDate, true) : "Unavailable"}
            </strong>
          </div>
        </div>
      </aside>

      <main>
        <header id="top">
          <div className="flex items-center gap-3">
            <button
              ref={menuButton}
              className="mobile"
              aria-label="Open navigation"
              aria-expanded={menuOpen}
              aria-controls="navigation"
              onClick={() => setMenuOpen(true)}
            >
              <Menu size={21} />
            </button>
            {serviceId && (
              <Link to={linkTo("/services")} className="muted">
                Services /
              </Link>
            )}
            <h1>{title}</h1>
          </div>
          {latestDate && !isSettings && (
            <FilterBar firstDate={catalog.dates[0]} lastDate={latestDate} />
          )}
        </header>

        {hasData || isSettings ? children : <p>No source records available.</p>}
      </main>
    </>
  );
}

function FilterBar({
  firstDate,
  lastDate,
}: {
  firstDate: string;
  lastDate: string;
}) {
  const { data: catalog } = useReport("catalog");
  const { params, setFilters, service, serviceId } = useFilters();
  const region = params.get("region") || "";

  const serviceOptions = catalog.deployments
    .filter((d) => !region || d.region === region)
    .map((d) => d.service);

  const regionOptions = new Set(
    catalog.deployments
      .filter((d) => !serviceId || d.service === serviceId)
      .map((d) => d.region),
  );

  function clearAllFilters() {
    const cleared = Object.fromEntries([...params.keys()].map((k) => [k, ""]));
    setFilters(cleared);
  }

  return (
    <div className="tools">
      {params.size > 0 && (
        <button className="link" onClick={clearAllFilters}>
          Reset
        </button>
      )}
      {!serviceId && (
        <Select
          label="Service"
          placeholder="All services"
          icon={<Layers3 size={16} />}
          value={service}
          options={serviceOptions}
          onChange={(service) => setFilters({ service, focus: "" })}
        />
      )}
      <Select
        label="Region"
        placeholder="All regions"
        icon={<Globe2 size={16} />}
        value={region}
        options={[...regionOptions]}
        onChange={(region) => setFilters({ region, service: "", focus: "" })}
      />
      <PeriodPicker firstDate={firstDate} lastDate={lastDate} />
    </div>
  );
}
