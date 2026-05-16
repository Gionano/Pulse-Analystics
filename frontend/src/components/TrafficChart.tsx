// =============================================================================
// Pulse Analytics — TrafficChart Component (Pure D3.js)
// =============================================================================
// A fully custom, interactive area/line chart built with D3.js directly.
// No wrapper libraries. Features: responsive resize, tooltip, gradient fill,
// smooth transitions, and axis formatting.
// =============================================================================

import { useEffect, useRef, useCallback } from "react";
import * as d3 from "d3";
import type { TimeseriesPoint } from "../types";

interface TrafficChartProps {
  data: TimeseriesPoint[];
  granularity: string;
  loading: boolean;
}

const MARGIN = { top: 20, right: 30, bottom: 40, left: 60 };
const TRANSITION_MS = 750;

export default function TrafficChart({ data, granularity, loading }: TrafficChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const resizeObserverRef = useRef<ResizeObserver | null>(null);

  const renderChart = useCallback(() => {
    const container = containerRef.current;
    const svgEl = svgRef.current;
    const tooltipEl = tooltipRef.current;
    if (!container || !svgEl || !tooltipEl || data.length === 0) return;

    const width = container.clientWidth;
    const height = Math.max(300, Math.min(420, width * 0.4));
    const innerW = width - MARGIN.left - MARGIN.right;
    const innerH = height - MARGIN.top - MARGIN.bottom;

    const svg = d3.select(svgEl);
    svg.attr("width", width).attr("height", height);

    // ── Parse data ──────────────────────────────────────────────────────
    const parsed = data.map((d) => ({
      date: new Date(d.timestamp),
      events: d.total_events,
      visitors: d.unique_visitors,
      loadTime: d.avg_load_time_ms,
    }));

    // ── Scales ──────────────────────────────────────────────────────────
    const xScale = d3
      .scaleTime()
      .domain(d3.extent(parsed, (d) => d.date) as [Date, Date])
      .range([0, innerW]);

    const yMaxEvents = d3.max(parsed, (d) => d.events) || 1;
    const yScale = d3
      .scaleLinear()
      .domain([0, yMaxEvents * 1.15])
      .nice()
      .range([innerH, 0]);

    // ── Clear & setup group ─────────────────────────────────────────────
    svg.selectAll("g.chart-content").remove();
    const g = svg
      .append("g")
      .attr("class", "chart-content")
      .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

    // ── Gradient definitions ────────────────────────────────────────────
    svg.select("defs").remove();
    const defs = svg.append("defs");

    // Events area gradient
    const eventsGrad = defs
      .append("linearGradient")
      .attr("id", "events-gradient")
      .attr("x1", "0%").attr("y1", "0%")
      .attr("x2", "0%").attr("y2", "100%");
    eventsGrad.append("stop").attr("offset", "0%").attr("stop-color", "#6366f1").attr("stop-opacity", 0.4);
    eventsGrad.append("stop").attr("offset", "100%").attr("stop-color", "#6366f1").attr("stop-opacity", 0.02);

    // Visitors area gradient
    const visitorsGrad = defs
      .append("linearGradient")
      .attr("id", "visitors-gradient")
      .attr("x1", "0%").attr("y1", "0%")
      .attr("x2", "0%").attr("y2", "100%");
    visitorsGrad.append("stop").attr("offset", "0%").attr("stop-color", "#22d3ee").attr("stop-opacity", 0.3);
    visitorsGrad.append("stop").attr("offset", "100%").attr("stop-color", "#22d3ee").attr("stop-opacity", 0.01);

    // ── Grid lines ──────────────────────────────────────────────────────
    g.append("g")
      .attr("class", "grid-lines")
      .selectAll("line")
      .data(yScale.ticks(5))
      .join("line")
      .attr("x1", 0)
      .attr("x2", innerW)
      .attr("y1", (d) => yScale(d))
      .attr("y2", (d) => yScale(d))
      .attr("stroke", "rgba(148, 163, 184, 0.06)")
      .attr("stroke-dasharray", "4,6");

    // ── Axes ────────────────────────────────────────────────────────────
    const xAxis = d3
      .axisBottom(xScale)
      .ticks(granularity === "hour" ? d3.timeHour.every(4) : d3.timeDay.every(1))
      .tickFormat((d) => {
        const date = d as Date;
        return granularity === "hour"
          ? d3.timeFormat("%H:%M")(date)
          : d3.timeFormat("%b %d")(date);
      })
      .tickSize(0)
      .tickPadding(12);

    g.append("g")
      .attr("transform", `translate(0,${innerH})`)
      .call(xAxis)
      .call((g) => g.select(".domain").remove())
      .selectAll("text")
      .attr("fill", "rgba(148, 163, 184, 0.5)")
      .attr("font-size", "11px")
      .attr("font-family", "'Inter', sans-serif");

    const yAxis = d3
      .axisLeft(yScale)
      .ticks(5)
      .tickFormat((d) => {
        const num = d as number;
        if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
        if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
        return `${num}`;
      })
      .tickSize(0)
      .tickPadding(12);

    g.append("g")
      .call(yAxis)
      .call((g) => g.select(".domain").remove())
      .selectAll("text")
      .attr("fill", "rgba(148, 163, 184, 0.5)")
      .attr("font-size", "11px")
      .attr("font-family", "'Inter', sans-serif");

    // ── Area + Line: Events ─────────────────────────────────────────────
    const eventsArea = d3
      .area<(typeof parsed)[0]>()
      .x((d) => xScale(d.date))
      .y0(innerH)
      .y1((d) => yScale(d.events))
      .curve(d3.curveMonotoneX);

    const eventsLine = d3
      .line<(typeof parsed)[0]>()
      .x((d) => xScale(d.date))
      .y((d) => yScale(d.events))
      .curve(d3.curveMonotoneX);

    // Area fill
    g.append("path")
      .datum(parsed)
      .attr("fill", "url(#events-gradient)")
      .attr("d", eventsArea)
      .attr("opacity", 0)
      .transition()
      .duration(TRANSITION_MS)
      .attr("opacity", 1);

    // Line stroke
    g.append("path")
      .datum(parsed)
      .attr("fill", "none")
      .attr("stroke", "#6366f1")
      .attr("stroke-width", 2.5)
      .attr("stroke-linecap", "round")
      .attr("d", eventsLine)
      .attr("filter", "drop-shadow(0 0 6px rgba(99, 102, 241, 0.5))")
      .attr("stroke-dasharray", function () {
        return (this as SVGPathElement).getTotalLength();
      })
      .attr("stroke-dashoffset", function () {
        return (this as SVGPathElement).getTotalLength();
      })
      .transition()
      .duration(TRANSITION_MS * 1.5)
      .ease(d3.easeQuadOut)
      .attr("stroke-dashoffset", 0);

    // ── Area + Line: Visitors ───────────────────────────────────────────
    const visitorsArea = d3
      .area<(typeof parsed)[0]>()
      .x((d) => xScale(d.date))
      .y0(innerH)
      .y1((d) => yScale(d.visitors))
      .curve(d3.curveMonotoneX);

    const visitorsLine = d3
      .line<(typeof parsed)[0]>()
      .x((d) => xScale(d.date))
      .y((d) => yScale(d.visitors))
      .curve(d3.curveMonotoneX);

    g.append("path")
      .datum(parsed)
      .attr("fill", "url(#visitors-gradient)")
      .attr("d", visitorsArea)
      .attr("opacity", 0)
      .transition()
      .duration(TRANSITION_MS)
      .attr("opacity", 1);

    g.append("path")
      .datum(parsed)
      .attr("fill", "none")
      .attr("stroke", "#22d3ee")
      .attr("stroke-width", 2)
      .attr("stroke-linecap", "round")
      .attr("d", visitorsLine)
      .attr("filter", "drop-shadow(0 0 4px rgba(34, 211, 238, 0.4))")
      .attr("stroke-dasharray", function () {
        return (this as SVGPathElement).getTotalLength();
      })
      .attr("stroke-dashoffset", function () {
        return (this as SVGPathElement).getTotalLength();
      })
      .transition()
      .duration(TRANSITION_MS * 1.5)
      .ease(d3.easeQuadOut)
      .attr("stroke-dashoffset", 0);

    // ── Interactive overlay (tooltip) ───────────────────────────────────
    const bisect = d3.bisector<(typeof parsed)[0], Date>((d) => d.date).center;

    const focusLine = g
      .append("line")
      .attr("stroke", "rgba(148, 163, 184, 0.2)")
      .attr("stroke-width", 1)
      .attr("y1", 0)
      .attr("y2", innerH)
      .style("display", "none");

    const focusDotEvents = g
      .append("circle")
      .attr("r", 5)
      .attr("fill", "#6366f1")
      .attr("stroke", "#1e1b4b")
      .attr("stroke-width", 2)
      .style("display", "none")
      .attr("filter", "drop-shadow(0 0 8px rgba(99, 102, 241, 0.6))");

    const focusDotVisitors = g
      .append("circle")
      .attr("r", 4)
      .attr("fill", "#22d3ee")
      .attr("stroke", "#0c4a6e")
      .attr("stroke-width", 2)
      .style("display", "none")
      .attr("filter", "drop-shadow(0 0 6px rgba(34, 211, 238, 0.5))");

    const tooltip = d3.select(tooltipEl);

    g.append("rect")
      .attr("width", innerW)
      .attr("height", innerH)
      .attr("fill", "transparent")
      .on("mouseenter", () => {
        focusLine.style("display", null);
        focusDotEvents.style("display", null);
        focusDotVisitors.style("display", null);
        tooltip.style("opacity", "1").style("visibility", "visible");
      })
      .on("mouseleave", () => {
        focusLine.style("display", "none");
        focusDotEvents.style("display", "none");
        focusDotVisitors.style("display", "none");
        tooltip.style("opacity", "0").style("visibility", "hidden");
      })
      .on("mousemove", (event: MouseEvent) => {
        const [mx] = d3.pointer(event);
        const x0 = xScale.invert(mx);
        const i = bisect(parsed, x0);
        const d = parsed[i];
        if (!d) return;

        const xPos = xScale(d.date);
        focusLine.attr("x1", xPos).attr("x2", xPos);
        focusDotEvents.attr("cx", xPos).attr("cy", yScale(d.events));
        focusDotVisitors.attr("cx", xPos).attr("cy", yScale(d.visitors));

        const timeLabel =
          granularity === "hour"
            ? d3.timeFormat("%b %d, %H:%M")(d.date)
            : d3.timeFormat("%b %d, %Y")(d.date);

        tooltip.html(`
          <div class="text-xs text-surface-200/60 mb-1.5">${timeLabel}</div>
          <div class="flex items-center gap-2 mb-1">
            <span class="w-2 h-2 rounded-full bg-indigo-500"></span>
            <span class="text-sm text-surface-200/80">Events:</span>
            <span class="text-sm font-semibold text-white">${d.events.toLocaleString()}</span>
          </div>
          <div class="flex items-center gap-2 mb-1">
            <span class="w-2 h-2 rounded-full bg-cyan-400"></span>
            <span class="text-sm text-surface-200/80">Visitors:</span>
            <span class="text-sm font-semibold text-white">${d.visitors.toLocaleString()}</span>
          </div>
          <div class="flex items-center gap-2">
            <span class="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span class="text-sm text-surface-200/80">Load:</span>
            <span class="text-sm font-semibold text-white">${d.loadTime.toFixed(0)}ms</span>
          </div>
        `);

        // Position tooltip
        const containerRect = container.getBoundingClientRect();
        const svgRect = svgEl.getBoundingClientRect();
        const tooltipWidth = tooltipEl.offsetWidth;
        let left = xPos + MARGIN.left + (svgRect.left - containerRect.left) + 16;
        if (left + tooltipWidth > containerRect.width) {
          left = xPos + MARGIN.left + (svgRect.left - containerRect.left) - tooltipWidth - 16;
        }
        tooltip.style("left", `${left}px`).style("top", `${MARGIN.top + yScale(d.events) - 20}px`);
      });
  }, [data, granularity]);

  // ── Responsive resize ─────────────────────────────────────────────────
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    resizeObserverRef.current = new ResizeObserver(() => {
      renderChart();
    });
    resizeObserverRef.current.observe(container);

    return () => {
      resizeObserverRef.current?.disconnect();
    };
  }, [renderChart]);

  useEffect(() => {
    renderChart();
  }, [renderChart]);

  if (loading) {
    return (
      <div className="glass-card p-6">
        <div className="skeleton h-4 w-40 rounded mb-6" />
        <div className="skeleton h-[350px] w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div id="traffic-chart" className="glass-card p-6 animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-semibold text-white">Traffic Overview</h2>
          <p className="text-sm text-surface-200/50 mt-0.5">
            Events & visitors over time
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 rounded bg-indigo-500" />
            <span className="text-surface-200/60">Events</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 rounded bg-cyan-400" />
            <span className="text-surface-200/60">Visitors</span>
          </div>
        </div>
      </div>

      <div ref={containerRef} className="relative w-full">
        <svg ref={svgRef} className="w-full" />
        <div
          ref={tooltipRef}
          className="absolute pointer-events-none z-50 rounded-xl border border-white/[0.08] px-4 py-3 transition-opacity duration-150"
          style={{
            background: "rgba(15, 23, 42, 0.95)",
            backdropFilter: "blur(12px)",
            boxShadow: "0 8px 32px rgba(0, 0, 0, 0.5)",
            opacity: 0,
            visibility: "hidden",
          }}
        />
      </div>
    </div>
  );
}
