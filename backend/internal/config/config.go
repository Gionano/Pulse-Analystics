// =============================================================================
// Pulse Analytics — Go Backend: Configuration
// =============================================================================
// Loads all configuration from environment variables with sensible defaults.
// =============================================================================

package config

import (
	"os"
	"strconv"
	"time"
)

type Config struct {
	// Server
	ServerPort    string
	ServerTimeout time.Duration

	// ClickHouse
	CHHost     string
	CHPort     string
	CHDatabase string
	CHUser     string
	CHPassword string

	// Batch processing
	BatchSize     int
	BatchInterval time.Duration

	// CORS
	CORSOrigins string
}

func Load() *Config {
	return &Config{
		ServerPort:    envOrDefault("SERVER_PORT", "8080"),
		ServerTimeout: parseDuration(envOrDefault("SERVER_TIMEOUT", "30s")),

		CHHost:     envOrDefault("CLICKHOUSE_HOST", "localhost"),
		CHPort:     envOrDefault("CLICKHOUSE_PORT", "9000"),
		CHDatabase: envOrDefault("CLICKHOUSE_DATABASE", "pulse_analytics"),
		CHUser:     envOrDefault("CLICKHOUSE_USER", "default"),
		CHPassword: envOrDefault("CLICKHOUSE_PASSWORD", ""),

		BatchSize:     parseInt(envOrDefault("BATCH_SIZE", "1000")),
		BatchInterval: parseDuration(envOrDefault("BATCH_INTERVAL", "2s")),

		CORSOrigins: envOrDefault("CORS_ORIGINS", "*"),
	}
}

func envOrDefault(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func parseInt(s string) int {
	v, err := strconv.Atoi(s)
	if err != nil {
		return 1000
	}
	return v
}

func parseDuration(s string) time.Duration {
	d, err := time.ParseDuration(s)
	if err != nil {
		return 30 * time.Second
	}
	return d
}
