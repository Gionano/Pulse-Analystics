// =============================================================================
// Pulse Analytics — Frontend: API Client
// =============================================================================

import type { SummaryData, TimeseriesData } from "./types";

const API_BASE = "/api/stats";

async function fetchJSON<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    const body = await res.text().catch(() => "Unknown error");
    throw new Error(`API ${res.status}: ${body}`);
  }
  return res.json() as Promise<T>;
}

export async function fetchDomains(from: string, to: string): Promise<string[]> {
  const params = new URLSearchParams({ from, to });
  const resp = await fetchJSON<{ domains: string[] }>(`${API_BASE}/domains?${params}`);
  return resp.domains ?? [];
}

export async function fetchSummary(from: string, to: string, domain = ""): Promise<SummaryData> {
  const params = new URLSearchParams({ from, to });
  if (domain) params.set("domain", domain);
  return fetchJSON<SummaryData>(`${API_BASE}/summary?${params}`);
}

export async function fetchTimeseries(
  from: string,
  to: string,
  granularity: "hour" | "day" = "hour",
  domain = ""
): Promise<TimeseriesData> {
  const params = new URLSearchParams({ from, to, granularity });
  if (domain) params.set("domain", domain);
  return fetchJSON<TimeseriesData>(`${API_BASE}/timeseries?${params}`);
}

export async function fetchHealth(): Promise<{ status: string; queue_length: number }> {
  return fetchJSON("/health");
}
