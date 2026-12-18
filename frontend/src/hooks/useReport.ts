import { useQueries, useSuspenseQuery } from "@tanstack/react-query";
import { fetchReport } from "../api/client";
import type { Reports } from "../types";
import { useFilters } from "./useFilters";

type Filters = ReturnType<typeof useFilters>;
type ReportName = keyof Reports;

// Reports that ignore the date, region and service filters.
const UNFILTERED: ReportName[] = ["settings", "catalog"];

// Reports each page needs, fetched together in one round trip.
const PAGE_REPORTS: Record<string, ReportName[]> = {
    "/": ["overview", "alerts", "services", "data-quality", "trends"],
    "/services": ["services", "trends"],
    "/costs": ["costs", "trends", "alerts"],
    "/data-quality": ["data-quality"],
    "/settings": ["settings"],
};
const SERVICE_DETAIL_REPORTS: ReportName[] = [
    "detail",
    "services",
    "alerts",
    "data-quality",
];

function reportQuery<K extends ReportName>(report: K, filters: Filters) {
    const params = new URLSearchParams(filters.apiParams);
    // The detail endpoint takes the service in its path instead.
    if (report === "detail") params.delete("service");

    const query = UNFILTERED.includes(report) ? "" : params.toString();
    const serviceId = report === "detail" ? filters.serviceId : undefined;

    return {
        queryKey: [report, query, serviceId],
        queryFn: () => fetchReport(report, query, serviceId),
    };
}

/** Reads one report for the current filters. Suspends while loading. */
export function useReport<K extends ReportName>(report: K) {
    const filters = useFilters();
    return useSuspenseQuery(reportQuery(report, filters)).data;
}

/**
 * Starts loading every report a page needs at once, so components don't
 * fetch them one after another as they suspend.
 */
export function usePageReports(pathname: string) {
    const filters = useFilters();
    const reports = filters.serviceId
        ? SERVICE_DETAIL_REPORTS
        : (PAGE_REPORTS[pathname] ?? []);

    const results = useQueries({
        queries: reports.map((report) => reportQuery(report, filters)),
    });

    const failed = results.find((result) => result.isError);
    if (failed) throw failed.error;

    const warnings = results.flatMap(
        (result) => result.data?.meta.warnings ?? [],
    );
    return {
        isLoading: results.some((result) => result.isPending),
        warnings: [...new Set(warnings)],
    };
}
