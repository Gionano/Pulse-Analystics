// =============================================================================
// Pulse Analytics — Go Backend: Batch Processor
// =============================================================================
// Implements a worker-pool pattern with buffered channels. Records are
// accumulated and flushed to ClickHouse either when the batch reaches
// BatchSize OR after BatchInterval — whichever comes first.
// =============================================================================

package batch

import (
	"context"
	"sync"
	"time"

	"github.com/pulse-analytics/backend/internal/db"
	"github.com/pulse-analytics/backend/internal/logger"
	"github.com/pulse-analytics/backend/internal/models"
)

// Processor accumulates Pageview records and flushes them in batches.
type Processor struct {
	ch       chan models.Pageview
	client   *db.Client
	log      *logger.Logger
	batchSz  int
	interval time.Duration
	wg       sync.WaitGroup
	cancel   context.CancelFunc
}

// New creates and starts the batch processor with the given concurrency.
func New(client *db.Client, batchSize int, interval time.Duration, workers int) *Processor {
	ctx, cancel := context.WithCancel(context.Background())

	p := &Processor{
		// Buffer channel at 4x batch size to absorb traffic spikes
		ch:       make(chan models.Pageview, batchSize*4),
		client:   client,
		log:      logger.New("batch-processor"),
		batchSz:  batchSize,
		interval: interval,
		cancel:   cancel,
	}

	// Spawn worker goroutines
	for i := 0; i < workers; i++ {
		p.wg.Add(1)
		go p.worker(ctx, i)
	}

	p.log.Info("batch processor started", map[string]any{
		"workers":    workers,
		"batch_size": batchSize,
		"interval":   interval.String(),
	})

	return p
}

// Enqueue adds a pageview record to the processing channel.
// Returns false if the channel is full (back-pressure signal).
func (p *Processor) Enqueue(record models.Pageview) bool {
	select {
	case p.ch <- record:
		return true
	default:
		p.log.Warn("batch channel full, dropping record", map[string]any{
			"session_id": record.SessionID,
			"path":       record.Path,
		})
		return false
	}
}

// Shutdown gracefully stops all workers, flushing remaining records.
func (p *Processor) Shutdown() {
	p.log.Info("shutting down batch processor...")
	p.cancel()
	close(p.ch)
	p.wg.Wait()
	p.log.Info("batch processor stopped")
}

// worker is a single goroutine that drains the channel and flushes batches.
func (p *Processor) worker(ctx context.Context, id int) {
	defer p.wg.Done()

	buffer := make([]models.Pageview, 0, p.batchSz)
	ticker := time.NewTicker(p.interval)
	defer ticker.Stop()

	flush := func(reason string) {
		if len(buffer) == 0 {
			return
		}

		// Copy buffer to avoid race conditions
		batch := make([]models.Pageview, len(buffer))
		copy(batch, buffer)
		buffer = buffer[:0]

		flushCtx, flushCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer flushCancel()

		start := time.Now()
		if err := p.client.InsertBatch(flushCtx, batch); err != nil {
			p.log.Error("batch insert failed", map[string]any{
				"worker":   id,
				"reason":   reason,
				"count":    len(batch),
				"error":    err.Error(),
				"duration": time.Since(start).String(),
			})
			return
		}

		p.log.Info("batch flushed", map[string]any{
			"worker":   id,
			"reason":   reason,
			"count":    len(batch),
			"duration": time.Since(start).String(),
		})
	}

	for {
		select {
		case record, ok := <-p.ch:
			if !ok {
				// Channel closed — flush remaining records
				flush("shutdown")
				return
			}
			buffer = append(buffer, record)
			if len(buffer) >= p.batchSz {
				flush("size_limit")
			}

		case <-ticker.C:
			flush("interval")

		case <-ctx.Done():
			// Drain remaining items from the channel
			for record := range p.ch {
				buffer = append(buffer, record)
				if len(buffer) >= p.batchSz {
					flush("shutdown_drain")
				}
			}
			flush("final_drain")
			return
		}
	}
}

// QueueLength returns the current number of items waiting in the channel.
func (p *Processor) QueueLength() int {
	return len(p.ch)
}
