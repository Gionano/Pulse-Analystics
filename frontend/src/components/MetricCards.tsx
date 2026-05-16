// =============================================================================
// Pulse Analytics — MetricCards Component
// =============================================================================
// Displays top-level KPIs with animated counters and glassmorphism cards.
// =============================================================================

import { useEffect, useRef, useState } from "react";
import type { SummaryData } from "../types";

interface MetricCardsProps {
  data: SummaryData | null;
  loading: boolean;
}

interface MetricCardDef {
  id: string;
  label: string;
  getValue: (d: SummaryData) => number;
  format: (v: number) => string;
  icon: string;
  color: string;
  glowColor: string;
}

const METRICS: MetricCardDef[] = [
  {
    id: "total-events",
    label: "Total Events",
    getValue: (d) => d.total_events,
    format: (v) => formatNumber(v),
    icon: "⚡",
    color: "from-indigo-500 to-purple-600",
    glowColor: "rgba(99, 102, 241, 0.4)",
  },
  {
    id: "unique-visitors",
    label: "Unique Visitors",
    getValue: (d) => d.unique_visitors,
    format: (v) => formatNumber(v),
    icon: "👤",
    color: "from-cyan-400 to-blue-500",
    glowColor: "rgba(34, 211, 238, 0.4)",
  },
  {
    id: "avg-load-time",
    label: "Avg Load Time",
    getValue: (d) => d.avg_load_time_ms,
    format: (v) => `${v.toFixed(0)}ms`,
    icon: "⏱",
    color: "from-emerald-400 to-teal-500",
    glowColor: "rgba(52, 211, 153, 0.4)",
  },
  {
    id: "bounce-rate",
    label: "Bounce Rate",
    getValue: (d) => d.bounce_rate,
    format: (v) => `${v.toFixed(1)}%`,
    icon: "📉",
    color: "from-amber-400 to-orange-500",
    glowColor: "rgba(251, 191, 36, 0.4)",
  },
];

function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

function AnimatedNumber({ target, format }: { target: number; format: (v: number) => string }) {
  const [current, setCurrent] = useState(0);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const startTime = performance.now();
    const startVal = current;
    const duration = 800;

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Ease-out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = startVal + (target - startVal) * eased;
      setCurrent(value);

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(animate);
      }
    };

    rafRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  return <span>{format(current)}</span>;
}

function SkeletonCard() {
  return (
    <div className="glass-card p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="skeleton h-4 w-24 rounded" />
        <div className="skeleton h-8 w-8 rounded-lg" />
      </div>
      <div className="skeleton h-10 w-32 rounded mb-2" />
      <div className="skeleton h-3 w-20 rounded" />
    </div>
  );
}

export default function MetricCards({ data, loading }: MetricCardsProps) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {METRICS.map((m) => (
          <SkeletonCard key={m.id} />
        ))}
      </div>
    );
  }

  return (
    <div id="metric-cards" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
      {METRICS.map((metric, i) => {
        const value = data ? metric.getValue(data) : 0;
        return (
          <div
            key={metric.id}
            id={metric.id}
            className="glass-card hover-lift p-6 group"
            style={{
              animationDelay: `${i * 100}ms`,
              animation: "slideUp 0.6s ease-out both",
            }}
          >
            {/* Ambient glow on hover */}
            <div
              className="absolute -inset-1 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 blur-xl -z-10"
              style={{ background: metric.glowColor }}
            />

            <div className="flex items-center justify-between mb-4">
              <span className="text-sm font-medium text-surface-200/70 uppercase tracking-wider">
                {metric.label}
              </span>
              <div
                className={`flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br ${metric.color} shadow-lg`}
              >
                <span className="text-lg">{metric.icon}</span>
              </div>
            </div>

            <div className="metric-value text-white mb-1">
              <AnimatedNumber target={value} format={metric.format} />
            </div>

            <div className="flex items-center gap-1.5 text-xs text-surface-200/50">
              <span className="pulse-dot" />
              <span>Live</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
