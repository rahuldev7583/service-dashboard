import { Suspense, type ReactNode } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { ErrorBoundary, type FallbackProps } from "react-error-boundary";
import { Layout } from "./components/Layout";
import { Loading } from "./components/ui";
import { usePageReports } from "./hooks/useReport";
import Overview from "./pages/Overview";
import Services from "./pages/Services";
import ServiceDetail from "./pages/ServiceDetail";
import Costs from "./pages/Costs";
import DataQuality from "./pages/DataQuality";
import Settings from "./pages/Settings";

export default function App() {
  const { pathname } = useLocation();

  return (
    // Navigating to another page clears an error shown on the previous one.
    <ErrorBoundary FallbackComponent={ErrorPage} resetKeys={[pathname]}>
      <Suspense fallback={<Loading />}>
        <Layout>
          <Suspense fallback={<Loading />}>
            <PageReports>
              <Routes>
                <Route path="/" element={<Overview />} />
                <Route path="/services" element={<Services />} />
                <Route path="/services/:id" element={<ServiceDetail />} />
                <Route path="/costs" element={<Costs />} />
                <Route path="/data-quality" element={<DataQuality />} />
                <Route path="/settings" element={<Settings />} />
                <Route
                  path="*"
                  element={<Link to="/">Return to overview</Link>}
                />
              </Routes>
            </PageReports>
          </Suspense>
        </Layout>
      </Suspense>
    </ErrorBoundary>
  );
}

/** Loads the page's reports up front and shows any API warnings. */
function PageReports({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { isLoading, warnings } = usePageReports(pathname);

  if (isLoading) return <Loading />;

  const usingSnapshot = warnings.some((w) => w.includes("last valid snapshot"));

  return (
    <>
      {usingSnapshot && (
        <p role="alert">Source unavailable. Showing the last valid snapshot.</p>
      )}
      {children}
      {warnings.length > 0 && <small>{warnings.join(" ")}</small>}
    </>
  );
}

function ErrorPage({ error }: FallbackProps) {
  const message = error instanceof Error ? error.message : String(error);
  return (
    <div className="empty">
      <h2>Unable to load Pulse</h2>
      <p>{message}</p>
      <div className="tools justify-center mt-4">
        <button className="primary" onClick={() => location.reload()}>
          Retry
        </button>
        <a href="/">Reset filters</a>
      </div>
    </div>
  );
}
