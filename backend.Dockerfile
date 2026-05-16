# =============================================================================
# Pulse Analytics — Go Backend: Multi-Stage Dockerfile
# =============================================================================
# Stage 1: Build the Go binary with CGO disabled for a static binary.
# Stage 2: Run on a minimal Alpine image (~5MB base).
# =============================================================================

# ── Build Stage ──────────────────────────────────────────────────────────────
FROM golang:1.21-alpine AS builder

RUN apk add --no-cache git ca-certificates tzdata

WORKDIR /build

# Cache dependency downloads
COPY go.mod go.sum* ./
RUN go mod download

# Copy source and build
COPY . .
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build \
    -ldflags="-w -s -X main.version=$(date +%Y%m%d)" \
    -trimpath \
    -o /build/pulse-api \
    ./cmd/api

# ── Runtime Stage ────────────────────────────────────────────────────────────
FROM alpine:3.19

RUN apk add --no-cache ca-certificates tzdata \
    && addgroup -g 1001 -S appgroup \
    && adduser -u 1001 -S appuser -G appgroup

WORKDIR /app

COPY --from=builder /build/pulse-api .

# Run as non-root
USER appuser:appgroup

# Expose API port
EXPOSE 8080

# Health check
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -qO- http://localhost:8080/health || exit 1

ENTRYPOINT ["./pulse-api"]
