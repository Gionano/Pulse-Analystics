-- =============================================================================
-- Pulse Analytics — ClickHouse Initialization Script
-- =============================================================================
-- Creates the OLAP database and pageviews table optimized for analytical queries.
-- Engine: MergeTree with monthly partitioning for efficient time-range pruning.
-- =============================================================================

CREATE DATABASE IF NOT EXISTS pulse_analytics;

USE pulse_analytics;

CREATE TABLE IF NOT EXISTS pageviews
(
    id          UUID           DEFAULT generateUUIDv4(),
    timestamp   DateTime       DEFAULT now(),
    session_id  String,
    url         String,
    path        String,
    referrer    String         DEFAULT '',
    browser     String         DEFAULT '',
    os          String         DEFAULT '',
    device_type Enum8(
                    'Desktop' = 1,
                    'Mobile'  = 2,
                    'Tablet'  = 3
                )              DEFAULT 'Desktop',
    load_time_ms UInt32        DEFAULT 0,
    country     String         DEFAULT ''
)
ENGINE = MergeTree()
PARTITION BY toYYYYMM(timestamp)
ORDER BY (timestamp, path)
TTL timestamp + INTERVAL 24 MONTH
SETTINGS index_granularity = 8192;

-- Materialized view: hourly aggregates for fast timeseries queries
CREATE TABLE IF NOT EXISTS pageviews_hourly
(
    hour          DateTime,
    path          String,
    country       String,
    total_events  UInt64,
    unique_sessions UInt64,
    avg_load_time Float64,
    min_load_time UInt32,
    max_load_time UInt32
)
ENGINE = SummingMergeTree()
PARTITION BY toYYYYMM(hour)
ORDER BY (hour, path, country);

CREATE MATERIALIZED VIEW IF NOT EXISTS pageviews_hourly_mv
TO pageviews_hourly
AS
SELECT
    toStartOfHour(timestamp)           AS hour,
    path,
    country,
    count()                            AS total_events,
    uniq(session_id)                   AS unique_sessions,
    avg(load_time_ms)                  AS avg_load_time,
    min(load_time_ms)                  AS min_load_time,
    max(load_time_ms)                  AS max_load_time
FROM pageviews
GROUP BY hour, path, country;

-- Materialized view: daily aggregates for dashboard summary
CREATE TABLE IF NOT EXISTS pageviews_daily
(
    day             DateTime,
    total_events    UInt64,
    unique_sessions UInt64,
    avg_load_time   Float64,
    bounce_sessions UInt64
)
ENGINE = SummingMergeTree()
PARTITION BY toYYYYMM(day)
ORDER BY (day);

CREATE MATERIALIZED VIEW IF NOT EXISTS pageviews_daily_mv
TO pageviews_daily
AS
SELECT
    toStartOfDay(timestamp)            AS day,
    count()                            AS total_events,
    uniq(session_id)                   AS unique_sessions,
    avg(load_time_ms)                  AS avg_load_time,
    -- Bounce: sessions with only a single pageview (approximated here)
    uniqIf(session_id, 1 = 1)          AS bounce_sessions
FROM pageviews
GROUP BY day;
