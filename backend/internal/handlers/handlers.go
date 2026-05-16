// =============================================================================
// Pulse Analytics — Go Backend: HTTP Handlers
// =============================================================================
// Implements all API endpoints using Fiber v2:
//   POST /ingest           — receive events from the Cloudflare Worker
//   GET  /api/stats/summary    — aggregated metrics for a time range
//   GET  /api/stats/timeseries — bucketed data for charting
//   GET  /health               — liveness/readiness probe
// =============================================================================

package handlers

import (
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"

	"github.com/pulse-analytics/backend/internal/batch"
	"github.com/pulse-analytics/backend/internal/db"
	"github.com/pulse-analytics/backend/internal/logger"
	"github.com/pulse-analytics/backend/internal/models"
)

// Handler holds shared dependencies for all route handlers.
type Handler struct {
	db        *db.Client
	processor *batch.Processor
	log       *logger.Logger
}

// New creates a new Handler instance.
func New(dbClient *db.Client, processor *batch.Processor) *Handler {
	return &Handler{
		db:        dbClient,
		processor: processor,
		log:       logger.New("handlers"),
	}
}

// RegisterRoutes attaches all routes to the Fiber app.
func (h *Handler) RegisterRoutes(app *fiber.App) {
	app.Get("/health", h.Health)
	app.Post("/ingest", h.Ingest)

	api := app.Group("/api/stats")
	api.Get("/summary", h.Summary)
	api.Get("/timeseries", h.Timeseries)
	api.Get("/domains", h.Domains)
}

// Health returns a simple liveness check.
func (h *Handler) Health(c *fiber.Ctx) error {
	return c.JSON(fiber.Map{
		"status":       "ok",
		"queue_length": h.processor.QueueLength(),
		"timestamp":    time.Now().UTC().Format(time.RFC3339),
	})
}

// Ingest receives a pageview event, validates it, and enqueues it for batching.
func (h *Handler) Ingest(c *fiber.Ctx) error {
	var req models.IngestRequest
	if err := c.BodyParser(&req); err != nil {
		h.log.Warn("invalid ingest payload", map[string]any{"error": err.Error()})
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "invalid JSON payload",
		})
	}

	// Validate required fields
	if strings.TrimSpace(req.URL) == "" || strings.TrimSpace(req.Path) == "" {
		return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{
			"error": "url and path are required",
		})
	}

	if strings.TrimSpace(req.SessionID) == "" {
		return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{
			"error": "session_id is required",
		})
	}

	// Normalize device type
	deviceType := req.DeviceType
	if !models.ValidDeviceTypes[deviceType] {
		deviceType = "Desktop"
	}

	// Clamp load_time_ms
	loadTime := req.LoadTimeMs
	if loadTime > 60000 {
		loadTime = 60000
	}

	record := models.Pageview{
		ID:         uuid.New(),
		Timestamp:  time.Now().UTC(),
		SessionID:  req.SessionID,
		URL:        strings.TrimSpace(req.URL),
		Path:       strings.TrimSpace(req.Path),
		Referrer:   strings.TrimSpace(req.Referrer),
		Browser:    strings.TrimSpace(req.Browser),
		OS:         strings.TrimSpace(req.OS),
		DeviceType: deviceType,
		LoadTimeMs: loadTime,
		Country:    strings.TrimSpace(req.Country),
	}

	if ok := h.processor.Enqueue(record); !ok {
		h.log.Error("failed to enqueue record — back pressure")
		return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
			"error": "server overloaded, try again later",
		})
	}

	return c.Status(fiber.StatusAccepted).JSON(fiber.Map{"ok": true})
}

// Domains returns the list of unique domains seen in the given time range.
func (h *Handler) Domains(c *fiber.Ctx) error {
	from, to := parseTimeRange(c)

	domains, err := h.db.QueryDomains(c.Context(), from, to)
	if err != nil {
		h.log.Error("domains query failed", map[string]any{"error": err.Error()})
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to retrieve domains",
		})
	}

	if domains == nil {
		domains = []string{}
	}

	return c.JSON(fiber.Map{"domains": domains})
}

// Summary returns aggregated analytics for the requested time range.
// Query params: from (RFC3339), to (RFC3339), domain (optional) — defaults to last 24 hours.
func (h *Handler) Summary(c *fiber.Ctx) error {
	from, to := parseTimeRange(c)
	domain := c.Query("domain", "")

	summary, err := h.db.QuerySummary(c.Context(), from, to, domain)
	if err != nil {
		h.log.Error("summary query failed", map[string]any{"error": err.Error()})
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to retrieve summary",
		})
	}

	return c.JSON(summary)
}

// Timeseries returns bucketed analytics data for charting.
// Query params: from, to (RFC3339), granularity ("hour" or "day", default "hour"), domain (optional).
func (h *Handler) Timeseries(c *fiber.Ctx) error {
	from, to := parseTimeRange(c)
	granularity := c.Query("granularity", "hour")
	if granularity != "hour" && granularity != "day" {
		granularity = "hour"
	}
	domain := c.Query("domain", "")

	ts, err := h.db.QueryTimeseries(c.Context(), from, to, granularity, domain)
	if err != nil {
		h.log.Error("timeseries query failed", map[string]any{"error": err.Error()})
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to retrieve timeseries",
		})
	}

	return c.JSON(ts)
}

// parseTimeRange extracts from/to from query params, defaulting to last 24h.
func parseTimeRange(c *fiber.Ctx) (time.Time, time.Time) {
	now := time.Now().UTC()
	defaultFrom := now.Add(-24 * time.Hour)

	fromStr := c.Query("from")
	toStr := c.Query("to")

	from, err := time.Parse(time.RFC3339, fromStr)
	if err != nil {
		from = defaultFrom
	}

	to, err := time.Parse(time.RFC3339, toStr)
	if err != nil {
		to = now
	}

	// Sanity: if from > to, swap them
	if from.After(to) {
		from, to = to, from
	}

	// Cap maximum range to 90 days
	maxRange := 90 * 24 * time.Hour
	if to.Sub(from) > maxRange {
		from = to.Add(-maxRange)
	}

	return from, to
}
