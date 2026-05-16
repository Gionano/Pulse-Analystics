// =============================================================================
// Pulse Analytics — TopPages Component
// =============================================================================
// Ranked list of most visited paths with animated progress bars.
// =============================================================================

import type { PathCount } from "../types";

interface TopPagesProps {
  paths: PathCount[];
  loading: boolean;
}

export default function TopPages({ paths, loading }: TopPagesProps) {
  if (loading) {
    return (
      <div className="glass-card p-6">
        <div className="skeleton h-4 w-32 rounded mb-5" />
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="mb-4 last:mb-0">
            <div className="skeleton h-3 w-40 rounded mb-2" />
            <div className="skeleton h-2 w-full rounded" />
          </div>
        ))}
      </div>
    );
  }

  const maxCount = paths.length > 0 ? paths[0].count : 1;

  return (
    <div id="top-pages" className="glass-card p-6 animate-fade-in">
      <h2 className="text-lg font-semibold text-white mb-5">Top Pages</h2>

      {paths.length === 0 ? (
        <p className="text-sm text-surface-200/40 text-center py-8">
          No data available for this period
        </p>
      ) : (
        <div className="space-y-4">
          {paths.map((item, i) => {
            const pct = (item.count / maxCount) * 100;
            return (
              <div
                key={item.path}
                className="group"
                style={{
                  animationDelay: `${i * 80}ms`,
                  animation: "slideUp 0.5s ease-out both",
                }}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-sm text-surface-200/80 font-mono truncate max-w-[70%] group-hover:text-white transition-colors">
                    {item.path}
                  </span>
                  <span className="text-sm font-semibold text-surface-200/60 tabular-nums">
                    {item.count.toLocaleString()}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/[0.04] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-1000 ease-out"
                    style={{
                      width: `${pct}%`,
                      background: `linear-gradient(90deg, #6366f1 0%, #818cf8 ${pct}%, #a78bfa 100%)`,
                      boxShadow: "0 0 12px rgba(99, 102, 241, 0.3)",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
