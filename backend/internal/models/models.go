// =============================================================================
// Pulse Analytics — Go Backend: Domain Models
// =============================================================================

package models

import (
	"time"

	"github.com/google/uuid"
)

// Pageview represents a single analytics event persisted to ClickHouse.
type Pageview struct {
	ID         uuid.UUID `json:"id"          ch:"id"`
	Timestamp  time.Time `json:"timestamp"   ch:"timestamp"`
	SessionID  string    `json:"session_id"  ch:"session_id"`
	URL        string    `json:"url"         ch:"url"`
	Path       string    `json:"path"        ch:"path"`
	Referrer   string    `json:"referrer"    ch:"referrer"`
	Browser    string    `json:"browser"     ch:"browser"`
	OS         string    `json:"os"          ch:"os"`
	DeviceType string    `json:"device_type" ch:"device_type"`
	LoadTimeMs uint32    `json:"load_time_ms" ch:"load_time_ms"`
	Country    string    `json:"country"     ch:"country"`
}

// IngestRequest is the JSON payload received from the Cloudflare Worker.
type IngestRequest struct {
	SessionID  string `json:"session_id"`
	URL        string `json:"url"`
	Path       string `json:"path"`
	Referrer   string `json:"referrer"`
	Browser    string `json:"browser"`
	OS         string `json:"os"`
	DeviceType string `json:"device_type"`
	LoadTimeMs uint32 `json:"load_time_ms"`
	Country    string `json:"country"`
}

// SummaryResponse is returned by GET /api/stats/summary.
type SummaryResponse struct {
	TotalEvents    uint64  `json:"total_events"`
	UniqueVisitors uint64  `json:"unique_visitors"`
	AvgLoadTimeMs  float64 `json:"avg_load_time_ms"`
	BounceRate     float64 `json:"bounce_rate"`
	TopPaths       []PathCount `json:"top_paths"`
}

// PathCount holds a path and its event count for top-pages ranking.
type PathCount struct {
	Path  string `json:"path"`
	Count uint64 `json:"count"`
}

// TimeseriesPoint is a single data point for the timeseries chart.
type TimeseriesPoint struct {
	Timestamp      time.Time `json:"timestamp"`
	TotalEvents    uint64    `json:"total_events"`
	UniqueVisitors uint64    `json:"unique_visitors"`
	AvgLoadTimeMs  float64   `json:"avg_load_time_ms"`
}

// TimeseriesResponse is returned by GET /api/stats/timeseries.
type TimeseriesResponse struct {
	Granularity string            `json:"granularity"`
	Data        []TimeseriesPoint `json:"data"`
}

// ValidDeviceTypes enumerates allowed device types matching the ClickHouse Enum.
var ValidDeviceTypes = map[string]bool{
	"Desktop": true,
	"Mobile":  true,
	"Tablet":  true,
}
