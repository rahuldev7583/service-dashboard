import type { Reports, ResponseData, Settings } from "../types";

const API_BASE =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.PROD ? "/api/v1" : "http://127.0.0.1:3000/api/v1");

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}/${path}`, init);
  if (!response.ok) {
    const body = await response.json();
    throw new Error(body.error?.message || "Request failed");
  }
  return response.json();
}

export function fetchReport<K extends keyof Reports>(
  report: K,
  query: string,
  serviceId?: string,
) {
  const path =
    report === "detail" ? `services/${encodeURIComponent(serviceId!)}` : report;
  return fetchJson<ResponseData<Reports[K]>>(`${path}?${query}`);
}

export function saveSettings(settings: Settings) {
  return fetchJson<ResponseData<Settings>>("settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(settings),
  });
}

/**
 * Downloads a CSV export. The API applies every filter except the free-text
 * service search, which is applied here to the first (service name) column.
 */
export async function downloadCsv(dataset: string, query: string, search = "") {
  const response = await fetch(
    `${API_BASE}/export?dataset=${dataset}&${query}`,
  );
  if (!response.ok) throw new Error("Export failed");

  let file = await response.blob();
  if (dataset === "services" && search) {
    const lines = (await file.text()).split("\r\n");
    const [header, ...rows] = lines;
    const matching = rows.filter((line) => {
      const serviceName = line.split('"')[1];
      return serviceName?.toLowerCase().includes(search);
    });
    file = new Blob([[header, ...matching].join("\r\n")], { type: "text/csv" });
  }

  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = `${dataset}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
