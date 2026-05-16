// =============================================================================
// Pulse Analytics — Frontend: TypeScript Types
// =============================================================================

export interface SummaryData {
  total_events: number;
  unique_visitors: number;
  avg_load_time_ms: number;
  bounce_rate: number;
  top_paths: PathCount[];
}

export interface PathCount {
  path: string;
  count: number;
}

export interface TimeseriesPoint {
  timestamp: string;
  total_events: number;
  unique_visitors: number;
  avg_load_time_ms: number;
}

export interface TimeseriesData {
  granularity: string;
  data: TimeseriesPoint[];
}

export interface TimeRange {
  from: string;
  to: string;
  label: string;
}
