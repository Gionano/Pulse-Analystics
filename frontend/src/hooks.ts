// =============================================================================
// Pulse Analytics — Frontend: Custom Hooks
// =============================================================================

import { useState, useEffect, useCallback } from "react";
import { fetchSummary, fetchTimeseries, fetchDomains } from "./api";
import type { SummaryData, TimeseriesData } from "./types";

/**
 * Hook for fetching the list of unique domains.
 */
export function useDomains(from: string, to: string) {
  const [domains, setDomains] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const result = await fetchDomains(from, to);
      setDomains(result);
    } catch {
      setDomains([]);
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  return { domains, loading };
}

/**
 * Hook for fetching summary data with auto-refresh.
 */
export function useSummary(from: string, to: string, domain = "", refreshMs = 30_000) {
  const [data, setData] = useState<SummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const result = await fetchSummary(from, to, domain);
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch summary");
    } finally {
      setLoading(false);
    }
  }, [from, to, domain]);

  useEffect(() => {
    setLoading(true);
    load();
    const interval = setInterval(load, refreshMs);
    return () => clearInterval(interval);
  }, [load, refreshMs]);

  return { data, loading, error, refetch: load };
}

/**
 * Hook for fetching timeseries data with auto-refresh.
 */
export function useTimeseries(
  from: string,
  to: string,
  granularity: "hour" | "day" = "hour",
  domain = "",
  refreshMs = 30_000
) {
  const [data, setData] = useState<TimeseriesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const result = await fetchTimeseries(from, to, granularity, domain);
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch timeseries");
    } finally {
      setLoading(false);
    }
  }, [from, to, granularity, domain]);

  useEffect(() => {
    setLoading(true);
    load();
    const interval = setInterval(load, refreshMs);
    return () => clearInterval(interval);
  }, [load, refreshMs]);

  return { data, loading, error, refetch: load };
}
