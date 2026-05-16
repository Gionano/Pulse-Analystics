// =============================================================================
// Pulse Analytics — Domain Selector Dropdown
// =============================================================================

import { useState, useRef, useEffect } from "react";

interface Props {
  domains: string[];
  selected: string;
  onChange: (domain: string) => void;
  loading?: boolean;
}

export default function DomainSelector({ domains, selected, onChange, loading }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const label = selected === "" ? "All Domains" : selected;
  const options = ["", ...domains];

  return (
    <div ref={ref} style={{ position: "relative", display: "inline-block" }}>
      {/* Trigger Button */}
      <button
        id="domain-selector-btn"
        onClick={() => setOpen((v) => !v)}
        disabled={loading}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          padding: "6px 12px",
          borderRadius: "10px",
          border: "1px solid rgba(255,255,255,0.08)",
          background: open
            ? "rgba(139,92,246,0.15)"
            : "rgba(255,255,255,0.04)",
          color: open ? "#a78bfa" : "rgba(255,255,255,0.7)",
          fontSize: "13px",
          fontWeight: 500,
          cursor: loading ? "not-allowed" : "pointer",
          transition: "all 0.2s ease",
          backdropFilter: "blur(8px)",
          whiteSpace: "nowrap",
          minWidth: "160px",
          justifyContent: "space-between",
        }}
      >
        {/* Globe icon */}
        <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="2" y1="12" x2="22" y2="12" />
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
          </svg>
          {loading ? "Loading..." : label}
        </span>
        {/* Chevron */}
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s" }}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {/* Dropdown Panel */}
      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 8px)",
            left: 0,
            zIndex: 100,
            minWidth: "200px",
            background: "rgba(15,12,28,0.95)",
            border: "1px solid rgba(255,255,255,0.08)",
            borderRadius: "12px",
            boxShadow: "0 20px 40px rgba(0,0,0,0.5), 0 0 0 1px rgba(139,92,246,0.1)",
            backdropFilter: "blur(20px)",
            overflow: "hidden",
            animation: "fadeSlideDown 0.15s ease",
          }}
        >
          {options.length === 1 && !loading && (
            <div style={{ padding: "12px 16px", color: "rgba(255,255,255,0.3)", fontSize: "12px" }}>
              No domains tracked yet
            </div>
          )}
          {options.map((d) => {
            const isActive = d === selected;
            const optLabel = d === "" ? "All Domains" : d;
            return (
              <button
                key={d || "__all__"}
                onClick={() => { onChange(d); setOpen(false); }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  width: "100%",
                  padding: "10px 16px",
                  background: isActive ? "rgba(139,92,246,0.15)" : "transparent",
                  color: isActive ? "#a78bfa" : "rgba(255,255,255,0.65)",
                  fontSize: "13px",
                  fontWeight: isActive ? 600 : 400,
                  border: "none",
                  cursor: "pointer",
                  textAlign: "left",
                  transition: "background 0.15s",
                }}
                onMouseEnter={(e) => {
                  if (!isActive) (e.currentTarget as HTMLButtonElement).style.background = "rgba(255,255,255,0.04)";
                }}
                onMouseLeave={(e) => {
                  if (!isActive) (e.currentTarget as HTMLButtonElement).style.background = "transparent";
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  {d === "" ? (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="2" y="3" width="20" height="14" rx="2" /><line x1="8" y1="21" x2="16" y2="21" /><line x1="12" y1="17" x2="12" y2="21" />
                    </svg>
                  ) : (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                    </svg>
                  )}
                  {optLabel}
                </span>
                {isActive && (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#a78bfa" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      )}

      <style>{`
        @keyframes fadeSlideDown {
          from { opacity: 0; transform: translateY(-6px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}
