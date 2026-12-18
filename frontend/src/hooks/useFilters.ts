import { useMatch, useSearchParams } from "react-router-dom";

/**
 * Dashboard filters live in the URL query string so views can be shared
 * and survive a reload.
 */
export function useFilters() {
    const [params, setParams] = useSearchParams();
    const serviceId = useMatch("/services/:id")?.params.id;
    const service = serviceId || params.get("service") || "";

    /** Updates query params. An empty value removes the param. */
    function setFilters(changes: Record<string, string>, replace = false) {
        const next = new URLSearchParams(params);
        for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
        }
        setParams(next, { replace });
    }

    /** A copy of the current params, keeping only the given keys. */
    function pickParams(...keys: string[]) {
        return new URLSearchParams(
            [...params].filter(([key]) => keys.includes(key)),
        );
    }

    /** Builds a link to `path` that keeps the current filters. */
    function linkTo(path: string) {
        return params.size ? `${path}?${params}` : path;
    }

    // The filters every report endpoint understands.
    const apiParams = pickParams("from", "to", "region");
    if (service) apiParams.set("service", service);

    return {
        params,
        setFilters,
        pickParams,
        linkTo,
        apiParams,
        service,
        serviceId,
    };
}
