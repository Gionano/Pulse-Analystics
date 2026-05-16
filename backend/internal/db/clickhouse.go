// =============================================================================
// Pulse Analytics — Go Backend: ClickHouse Client
// =============================================================================
// Manages the ClickHouse connection pool and provides query methods for
// summary and timeseries endpoints.
// =============================================================================

package db

import (
	"context"
	"crypto/tls"
	"fmt"
	"net"
	"time"

	"github.com/ClickHouse/clickhouse-go/v2"
	"github.com/ClickHouse/clickhouse-go/v2/lib/driver"

	"github.com/pulse-analytics/backend/internal/config"
	"github.com/pulse-analytics/backend/internal/logger"
	"github.com/pulse-analytics/backend/internal/models"
)

// Client wraps the ClickHouse driver connection.
type Client struct {
	conn driver.Conn
	log  *logger.Logger
	cfg  *config.Config
}

// New creates a new ClickHouse client with connection pooling.
func New(cfg *config.Config) (*Client, error) {
	log := logger.New("clickhouse")

	opts := &clickhouse.Options{
		Addr: []string{net.JoinHostPort(cfg.CHHost, cfg.CHPort)},
		Auth: clickhouse.Auth{
			Database: cfg.CHDatabase,
			Username: cfg.CHUser,
			Password: cfg.CHPassword,
		},
		Settings: clickhouse.Settings{
			"max_execution_time": 60,
		},
		DialTimeout:     5 * time.Second,
		MaxOpenConns:    10,
		MaxIdleConns:    5,
		ConnMaxLifetime: 10 * time.Minute,
		Compression: &clickhouse.Compression{
			Method: clickhouse.CompressionLZ4,
		},
	}

	// Only use TLS if explicitly configured
	if cfg.CHPassword != "" {
		opts.TLS = &tls.Config{
			InsecureSkipVerify: false,
		}
	}

	conn, err := clickhouse.Open(opts)
	if err != nil {
		return nil, fmt.Errorf("clickhouse open: %w", err)
	}

	// Verify connectivity
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := conn.Ping(ctx); err != nil {
		return nil, fmt.Errorf("clickhouse ping: %w", err)
	}

	log.Info("connected to ClickHouse", map[string]any{
		"host":     cfg.CHHost,
		"port":     cfg.CHPort,
		"database": cfg.CHDatabase,
	})

	return &Client{conn: conn, log: log, cfg: cfg}, nil
}

// Close gracefully closes the ClickHouse connection.
func (c *Client) Close() error {
	return c.conn.Close()
}

// Conn exposes the raw driver connection for batch operations.
func (c *Client) Conn() driver.Conn {
	return c.conn
}

// InsertBatch inserts a slice of Pageview records using a prepared batch.
func (c *Client) InsertBatch(ctx context.Context, records []models.Pageview) error {
	if len(records) == 0 {
		return nil
	}

	batch, err := c.conn.PrepareBatch(ctx, "INSERT INTO pageviews (id, timestamp, session_id, url, path, referrer, browser, os, device_type, load_time_ms, country)")
	if err != nil {
		return fmt.Errorf("prepare batch: %w", err)
	}

	for _, r := range records {
		if err := batch.Append(
			r.ID,
			r.Timestamp,
			r.SessionID,
			r.URL,
			r.Path,
			r.Referrer,
			r.Browser,
			r.OS,
			r.DeviceType,
			r.LoadTimeMs,
			r.Country,
		); err != nil {
			return fmt.Errorf("batch append: %w", err)
		}
	}

	if err := batch.Send(); err != nil {
		return fmt.Errorf("batch send: %w", err)
	}

	c.log.Info("batch inserted", map[string]any{"count": len(records)})
	return nil
}

// QueryDomains returns the list of unique domains seen in the given time range.
func (c *Client) QueryDomains(ctx context.Context, from, to time.Time) ([]string, error) {
	query := `
		SELECT DISTINCT domain(url) AS d
		FROM pageviews
		WHERE timestamp >= ? AND timestamp <= ? AND d != ''
		ORDER BY d ASC
	`
	rows, err := c.conn.Query(ctx, query, from, to)
	if err != nil {
		return nil, fmt.Errorf("query domains: %w", err)
	}
	defer rows.Close()

	var domains []string
	for rows.Next() {
		var d string
		if err := rows.Scan(&d); err != nil {
			return nil, fmt.Errorf("scan domain: %w", err)
		}
		domains = append(domains, d)
	}
	return domains, nil
}

// QuerySummary returns aggregated metrics for a given time range.
// If domain is non-empty, results are filtered to that domain only.
func (c *Client) QuerySummary(ctx context.Context, from, to time.Time, domain string) (*models.SummaryResponse, error) {
	domainFilter := ""
	args := []any{from, to}
	if domain != "" {
		domainFilter = " AND domain(url) = ?"
		args = append(args, domain)
	}

	query := fmt.Sprintf(`
		SELECT
			count()                    AS total_events,
			uniq(session_id)           AS unique_visitors,
			avg(load_time_ms)          AS avg_load_time_ms
		FROM pageviews
		WHERE timestamp >= ? AND timestamp <= ?%s
	`, domainFilter)

	var summary models.SummaryResponse
	row := c.conn.QueryRow(ctx, query, args...)
	if err := row.Scan(&summary.TotalEvents, &summary.UniqueVisitors, &summary.AvgLoadTimeMs); err != nil {
		return nil, fmt.Errorf("query summary: %w", err)
	}

	// Bounce rate: sessions with exactly 1 pageview / total sessions
	bounceArgs := []any{from, to}
	if domain != "" {
		bounceArgs = append(bounceArgs, domain)
	}
	bounceQuery := fmt.Sprintf(`
		SELECT
			countIf(cnt = 1) AS bounce_sessions,
			count()          AS total_sessions
		FROM (
			SELECT session_id, count() AS cnt
			FROM pageviews
			WHERE timestamp >= ? AND timestamp <= ?%s
			GROUP BY session_id
		)
	`, domainFilter)

	var bounceSessions, totalSessions uint64
	row = c.conn.QueryRow(ctx, bounceQuery, bounceArgs...)
	if err := row.Scan(&bounceSessions, &totalSessions); err != nil {
		return nil, fmt.Errorf("query bounce: %w", err)
	}

	if totalSessions > 0 {
		summary.BounceRate = float64(bounceSessions) / float64(totalSessions) * 100.0
	}

	// Top paths — show full URL when no domain filter is active
	pathArgs := []any{from, to}
	if domain != "" {
		pathArgs = append(pathArgs, domain)
	}
	pathCol := "path"
	if domain == "" {
		pathCol = "url"
	}
	topPathsQuery := fmt.Sprintf(`
		SELECT %s AS display_path, count() AS cnt
		FROM pageviews
		WHERE timestamp >= ? AND timestamp <= ?%s
		GROUP BY display_path
		ORDER BY cnt DESC
		LIMIT 10
	`, pathCol, domainFilter)

	rows, err := c.conn.Query(ctx, topPathsQuery, pathArgs...)
	if err != nil {
		return nil, fmt.Errorf("query top paths: %w", err)
	}
	defer rows.Close()

	for rows.Next() {
		var pc models.PathCount
		if err := rows.Scan(&pc.Path, &pc.Count); err != nil {
			return nil, fmt.Errorf("scan top path: %w", err)
		}
		summary.TopPaths = append(summary.TopPaths, pc)
	}

	return &summary, nil
}

// QueryTimeseries returns time-bucketed data for charting.
// granularity: "hour" or "day". If domain is non-empty, results are filtered.
func (c *Client) QueryTimeseries(ctx context.Context, from, to time.Time, granularity string, domain string) (*models.TimeseriesResponse, error) {
	bucketFn := "toStartOfHour"
	if granularity == "day" {
		bucketFn = "toStartOfDay"
	}

	domainFilter := ""
	args := []any{from, to}
	if domain != "" {
		domainFilter = " AND domain(url) = ?"
		args = append(args, domain)
	}

	query := fmt.Sprintf(`
		SELECT
			%s(timestamp)    AS bucket,
			count()                  AS total_events,
			uniq(session_id)         AS unique_visitors,
			avg(load_time_ms)        AS avg_load_time_ms
		FROM pageviews
		WHERE timestamp >= ? AND timestamp <= ?%s
		GROUP BY bucket
		ORDER BY bucket ASC
	`, bucketFn, domainFilter)

	rows, err := c.conn.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("query timeseries: %w", err)
	}
	defer rows.Close()

	resp := &models.TimeseriesResponse{
		Granularity: granularity,
		Data:        make([]models.TimeseriesPoint, 0),
	}

	for rows.Next() {
		var pt models.TimeseriesPoint
		if err := rows.Scan(&pt.Timestamp, &pt.TotalEvents, &pt.UniqueVisitors, &pt.AvgLoadTimeMs); err != nil {
			return nil, fmt.Errorf("scan timeseries: %w", err)
		}
		resp.Data = append(resp.Data, pt)
	}

	return resp, nil
}
