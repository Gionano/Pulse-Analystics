// =============================================================================
// Pulse Analytics — Main Dashboard Layout
// =============================================================================
// Orchestrates all components, manages time range & domain state, and provides
// the premium dark dashboard experience.
// =============================================================================

import { useState, useMemo } from "react";
import MetricCards from "./components/MetricCards";
import TrafficChart from "./components/TrafficChart";
import TopPages from "./components/TopPages";
import TimeRangeSelector from "./components/TimeRangeSelector";
import DomainSelector from "./components/DomainSelector";
import { useSummary, useTimeseries, useDomains } from "./hooks";
import type { TimeRange } from "./types";

function buildTimeRanges(): TimeRange[] {
  const now = new Date();
  const iso = (d: Date) => d.toISOString();

  return [
    {
      label: "1H",
      from: iso(new Date(now.getTime() - 60 * 60 * 1000)),
      to: iso(now),
    },
    {
      label: "24H",
      from: iso(new Date(now.getTime() - 24 * 60 * 60 * 1000)),
      to: iso(now),
    },
    {
      label: "7D",
      from: iso(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)),
      to: iso(now),
    },
    {
      label: "30D",
      from: iso(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)),
      to: iso(now),
    },
    {
      label: "90D",
      from: iso(new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)),
      to: iso(now),
    },
  ];
}

export default function App() {
  const ranges = useMemo(() => buildTimeRanges(), []);
  const [activeRange, setActiveRange] = useState<TimeRange>(ranges[1]); // Default: 24H
  const [selectedDomain, setSelectedDomain] = useState<string>(""); // "" = All Domains

  const granularity = useMemo<"hour" | "day">(() => {
    if (activeRange.label === "1H" || activeRange.label === "24H") return "hour";
    return "day";
  }, [activeRange.label]);

  // Fetch available domains (always use full 90-day window to list all known sites)
  const { domains, loading: domainsLoading } = useDomains(
    new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString(),
    new Date().toISOString()
  );

  const {
    data: summaryData,
    loading: summaryLoading,
  } = useSummary(activeRange.from, activeRange.to, selectedDomain);

  const {
    data: timeseriesData,
    loading: timeseriesLoading,
  } = useTimeseries(activeRange.from, activeRange.to, granularity, selectedDomain);

  return (
    <div className="min-h-screen bg-surface-900 bg-grid bg-radial-glow">
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 border-b border-white/[0.04] bg-surface-900/80 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between gap-4">
            {/* Logo */}
            <div className="flex items-center gap-3 shrink-0">
              <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-pulse-500 to-pulse-700 shadow-lg shadow-pulse-600/30">
                <svg
                  className="h-5 w-5 text-white"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                </svg>
                <div className="absolute -inset-1 rounded-xl bg-pulse-500/20 blur-lg -z-10" />
              </div>
              <div>
                <h1 className="text-base font-bold tracking-tight">
                  <span className="gradient-text">Pulse</span>
                  <span className="text-surface-200/80 ml-1 font-medium">Analytics</span>
                </h1>
              </div>
            </div>

            {/* Controls row */}
            <div className="flex items-center gap-3 flex-wrap justify-end">
              {/* Domain Selector */}
              <DomainSelector
                domains={domains}
                selected={selectedDomain}
                onChange={setSelectedDomain}
                loading={domainsLoading}
              />

              {/* Time Range */}
              <TimeRangeSelector
                ranges={ranges}
                activeLabel={activeRange.label}
                onChange={setActiveRange}
              />

              {/* Status */}
              <div className="hidden sm:flex items-center gap-2 text-xs text-surface-200/40">
                <span className="pulse-dot" />
                <span>Live</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* ── Main Content ────────────────────────────────────────────────── */}
      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Domain context label */}
        {selectedDomain && (
          <div style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            padding: "6px 14px",
            borderRadius: "999px",
            background: "rgba(139,92,246,0.12)",
            border: "1px solid rgba(139,92,246,0.25)",
            color: "#a78bfa",
            fontSize: "12px",
            fontWeight: 500,
          }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
            </svg>
            Filtered: {selectedDomain}
            <button
              onClick={() => setSelectedDomain("")}
              style={{ background: "none", border: "none", cursor: "pointer", color: "#a78bfa", padding: "0 0 0 4px", display: "flex", alignItems: "center" }}
              title="Clear filter"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        )}

        {/* KPI Cards */}
        <MetricCards data={summaryData} loading={summaryLoading} />

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Traffic Chart — spans 2 columns */}
          <div className="lg:col-span-2">
            <TrafficChart
              data={timeseriesData?.data ?? []}
              granularity={granularity}
              loading={timeseriesLoading}
            />
          </div>

          {/* Top Pages */}
          <div className="lg:col-span-1">
            <TopPages
              paths={summaryData?.top_paths ?? []}
              loading={summaryLoading}
            />
          </div>
        </div>

        {/* Footer */}
        <footer className="pt-8 pb-4 text-center">
          <p className="text-xs text-surface-200/20">
            Pulse Analytics — Privacy-first, GDPR-compliant web analytics
          </p>
        </footer>
      </main>
    </div>
  );
}
