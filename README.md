# 📊 Pulse Analytics

**Privacy-first, real-time web analytics platform. GDPR-compliant tracking with zero third-party cookies.**

---

## Architecture

```
┌─────────────┐     ┌──────────────────┐     ┌──────────────┐     ┌────────────┐
│  Website    │────▶│  Cloudflare      │────▶│  Go Backend  │────▶│ ClickHouse │
│  (tracker)  │     │  Worker (Edge)   │     │  (Fiber API) │     │  (OLAP)    │
└─────────────┘     └──────────────────┘     └──────┬───────┘     └────────────┘
                                                    │
                                               ┌────▼────┐
                                               │  React  │
                                               │ Dashboard│
                                               └─────────┘
```

## Tech Stack

| Layer            | Technology                          |
|------------------|-------------------------------------|
| Edge Ingestion   | Cloudflare Workers (TypeScript)     |
| Processing API   | Go 1.21+ / Fiber v2                 |
| OLAP Database    | ClickHouse (MergeTree engine)       |
| Frontend         | React 18, TypeScript, Vite, D3.js   |
| Styling          | TailwindCSS                         |
| Infrastructure   | Docker, Docker Compose, Kubernetes  |

## Quick Start (Docker Compose)

The easiest way to get the entire stack running is via Docker Compose:

```bash
# Clone and start all services
git clone https://github.com/your-org/pulse-analytics.git
cd pulse-analytics
docker compose up --build -d

# Services:
#   Dashboard  → http://localhost:3000
#   Backend    → http://localhost:8080
#   ClickHouse → http://localhost:8123
```

## Usage Guide

### 1. Local Development (Without Docker)

If you prefer to run the services directly on your host machine:

**Backend (Go API):**
```bash
cd backend
go mod tidy
go run ./cmd/api
```
*(Requires ClickHouse running locally on port 9000)*

**Frontend (React Dashboard):**
```bash
cd frontend
npm install
npm run dev
```

### 2. Deploying the Cloudflare Worker (Edge Ingestion)

The edge script (`worker/src/index.ts`) is designed to run on Cloudflare Workers. It intercepts analytics requests, anonymizes the user's IP address (GDPR compliance), and forwards the payload asynchronously to your Go backend.

**Prerequisites:** You need a free [Cloudflare Account](https://dash.cloudflare.com/sign-up).

**Step-by-step Deployment:**

1. **Install Wrangler CLI globally:**
   ```bash
   npm install -g wrangler
   ```

2. **Authenticate with Cloudflare:**
   ```bash
   wrangler login
   ```
   *This will open a browser window asking you to authorize Wrangler.*

3. **Configure your Worker:**
   Open `worker/wrangler.toml` and update the configurations:
   - Change `BACKEND_URL` in the `[vars]` block to point to your publicly accessible Go API (e.g., `https://api.yourdomain.com`).
   - (Optional) Under `[env.production]`, set up your custom domain routing if you want to serve the worker from a custom domain (e.g., `analytics.yourdomain.com/*`).

4. **Install Worker Dependencies:**
   ```bash
   cd worker
   npm install
   ```

5. **Deploy to Cloudflare:**
   ```bash
   npm run deploy
   ```
   *Wrangler will output the URL of your newly deployed worker (e.g., `https://pulse-analytics-worker.<your-subdomain>.workers.dev`).*

### 3. Embedding the Tracker

Once the Cloudflare Worker is deployed, add this snippet to the `<head>` or before the closing `</body>` tag of any website you want to track. Replace `YOUR_WORKER_DOMAIN` with your actual Cloudflare Worker URL.

```html
<script defer src="https://YOUR_WORKER_DOMAIN/tracker.js"></script>
```

## Project Structure

```
pulse-analytics/
├── clickhouse/
│   └── init.sql                 # Database schema + materialized views
├── worker/
│   ├── src/index.ts             # Cloudflare Worker (edge ingestion)
│   ├── wrangler.toml            # Worker configuration
│   └── embed-snippet.html       # Website embed code
├── backend/
│   ├── cmd/api/main.go          # Application entry point
│   └── internal/
│       ├── config/config.go     # Environment-based configuration
│       ├── logger/logger.go     # Structured JSON logging
│       ├── models/models.go     # Domain models & types
│       ├── db/clickhouse.go     # ClickHouse client & queries
│       ├── batch/processor.go   # Worker-pool batch insert processor
│       └── handlers/handlers.go # HTTP route handlers
├── frontend/
│   ├── src/
│   │   ├── App.tsx              # Main dashboard layout
│   │   ├── api.ts               # Typed API client
│   │   ├── hooks.ts             # Data fetching hooks
│   │   ├── types.ts             # Shared TypeScript types
│   │   └── components/
│   │       ├── MetricCards.tsx   # KPI cards with animated counters
│   │       ├── TrafficChart.tsx  # Pure D3.js interactive chart
│   │       ├── TopPages.tsx     # Top pages ranking
│   │       └── TimeRangeSelector.tsx
│   ├── nginx.conf               # Production Nginx config
│   └── tailwind.config.js       # Custom Pulse design system
├── k8s/                         # Kubernetes manifests
│   ├── namespace.yaml
│   ├── clickhouse-statefulset.yaml
│   ├── backend-deployment.yaml
│   ├── backend-service.yaml
│   ├── frontend-deployment.yaml
│   ├── frontend-service.yaml
│   └── ingress.yaml
├── backend.Dockerfile           # Multi-stage Go build
├── frontend.Dockerfile          # Multi-stage Vite + Nginx build
└── docker-compose.yml           # Local dev orchestration
```

## API Endpoints

| Method | Endpoint              | Description                         |
|--------|-----------------------|-------------------------------------|
| POST   | `/ingest`             | Receive events from CF Worker       |
| GET    | `/api/stats/summary`  | Aggregated KPIs for time range      |
| GET    | `/api/stats/timeseries` | Bucketed data for charting        |
| GET    | `/health`             | Liveness/readiness probe            |

**Query Parameters** (summary & timeseries):
- `from` — RFC3339 timestamp (default: 24h ago)
- `to` — RFC3339 timestamp (default: now)
- `granularity` — `hour` or `day` (timeseries only, default: `hour`)

## Kubernetes Deployment

```bash
# Apply all manifests
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/

# Check status
kubectl -n pulse-system get pods
```

## Environment Variables (Backend)

| Variable             | Default           | Description              |
|----------------------|-------------------|--------------------------|
| `SERVER_PORT`        | `8080`            | API listen port          |
| `SERVER_TIMEOUT`     | `30s`             | Read/write timeout       |
| `CLICKHOUSE_HOST`    | `localhost`       | ClickHouse hostname      |
| `CLICKHOUSE_PORT`    | `9000`            | ClickHouse native port   |
| `CLICKHOUSE_DATABASE`| `pulse_analytics` | Database name            |
| `CLICKHOUSE_USER`    | `default`         | Database user            |
| `CLICKHOUSE_PASSWORD`| (empty)           | Database password        |
| `BATCH_SIZE`         | `1000`            | Records per batch flush  |
| `BATCH_INTERVAL`     | `2s`              | Max time between flushes |
| `CORS_ORIGINS`       | `*`               | Allowed CORS origins     |

## License

MIT
