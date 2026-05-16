// =============================================================================
// Pulse Analytics — Go Backend: Application Entry Point
// =============================================================================
// Bootstraps the Fiber server, ClickHouse client, and batch processor.
// Implements OS signal-based graceful shutdown.
// =============================================================================

package main

import (
	"fmt"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/recover"

	"github.com/pulse-analytics/backend/internal/batch"
	"github.com/pulse-analytics/backend/internal/config"
	"github.com/pulse-analytics/backend/internal/db"
	"github.com/pulse-analytics/backend/internal/handlers"
	"github.com/pulse-analytics/backend/internal/logger"
)

func main() {
	log := logger.New("main")
	log.Info("starting Pulse Analytics API server")

	// ── Load configuration ────────────────────────────────────────────────
	cfg := config.Load()

	// ── Initialize ClickHouse ─────────────────────────────────────────────
	chClient, err := db.New(cfg)
	if err != nil {
		log.Error("failed to connect to ClickHouse", map[string]any{"error": err.Error()})
		os.Exit(1)
	}
	defer func() {
		if err := chClient.Close(); err != nil {
			log.Error("error closing ClickHouse connection", map[string]any{"error": err.Error()})
		}
	}()

	// ── Initialize Batch Processor (3 workers) ────────────────────────────
	processor := batch.New(chClient, cfg.BatchSize, cfg.BatchInterval, 3)
	defer processor.Shutdown()

	// ── Initialize Fiber ──────────────────────────────────────────────────
	app := fiber.New(fiber.Config{
		AppName:               "Pulse Analytics API",
		ReadTimeout:           cfg.ServerTimeout,
		WriteTimeout:          cfg.ServerTimeout,
		IdleTimeout:           120 * time.Second,
		DisableStartupMessage: true,
		// Limit request body to 1MB
		BodyLimit: 1 * 1024 * 1024,
	})

	// ── Middleware ────────────────────────────────────────────────────────
	app.Use(recover.New(recover.Config{
		EnableStackTrace: true,
	}))

	app.Use(cors.New(cors.Config{
		AllowOrigins: cfg.CORSOrigins,
		AllowMethods: "GET,POST,OPTIONS",
		AllowHeaders: "Content-Type,Authorization",
		MaxAge:       86400,
	}))

	// ── Request logging middleware ─────────────────────────────────────────
	app.Use(func(c *fiber.Ctx) error {
		start := time.Now()
		err := c.Next()
		log.Info("request", map[string]any{
			"method":   c.Method(),
			"path":     c.Path(),
			"status":   c.Response().StatusCode(),
			"duration": time.Since(start).String(),
			"ip":       c.IP(),
		})
		return err
	})

	// ── Register routes ───────────────────────────────────────────────────
	h := handlers.New(chClient, processor)
	h.RegisterRoutes(app)

	// ── Graceful shutdown ─────────────────────────────────────────────────
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, os.Interrupt, syscall.SIGTERM)

	go func() {
		addr := fmt.Sprintf(":%s", cfg.ServerPort)
		log.Info("listening", map[string]any{"address": addr})
		if err := app.Listen(addr); err != nil {
			log.Error("server listen error", map[string]any{"error": err.Error()})
			os.Exit(1)
		}
	}()

	// Block until shutdown signal
	sig := <-quit
	log.Info("received shutdown signal", map[string]any{"signal": sig.String()})

	// Give in-flight requests 15 seconds to finish
	if err := app.ShutdownWithTimeout(15 * time.Second); err != nil {
		log.Error("server forced shutdown", map[string]any{"error": err.Error()})
	}

	log.Info("server stopped gracefully")
}
