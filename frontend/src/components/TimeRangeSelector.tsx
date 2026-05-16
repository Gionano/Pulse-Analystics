// =============================================================================
// Pulse Analytics — TimeRangeSelector Component
// =============================================================================
// Preset time range buttons with active state styling.
// =============================================================================

import type { TimeRange } from "../types";

interface TimeRangeSelectorProps {
  ranges: TimeRange[];
  activeLabel: string;
  onChange: (range: TimeRange) => void;
}

export default function TimeRangeSelector({
  ranges,
  activeLabel,
  onChange,
}: TimeRangeSelectorProps) {
  return (
    <div id="time-range-selector" className="flex items-center gap-1.5 p-1 rounded-xl bg-white/[0.03] border border-white/[0.05]">
      {ranges.map((range) => {
        const isActive = range.label === activeLabel;
        return (
          <button
            key={range.label}
            onClick={() => onChange(range)}
            className={`
              px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-200
              ${
                isActive
                  ? "bg-pulse-600 text-white shadow-lg shadow-pulse-600/30"
                  : "text-surface-200/50 hover:text-surface-200/80 hover:bg-white/[0.04]"
              }
            `}
          >
            {range.label}
          </button>
        );
      })}
    </div>
  );
}
