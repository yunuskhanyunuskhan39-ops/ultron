"use client";

import React from "react";
import type { CoreState } from "@/lib/types";

interface TopBarProps {
  coreState: CoreState;
  wakeEnabled: boolean;
  wakeSupported: boolean;
  voiceMuted: boolean;
  onToggleWake: () => void;
  onToggleMute: () => void;
  onOpenStatus: () => void;
}

export function TopBar({
  coreState,
  wakeEnabled,
  wakeSupported,
  voiceMuted,
  onToggleWake,
  onToggleMute,
  onOpenStatus,
}: TopBarProps) {
  const stateLabel =
    coreState === "listening"
      ? "MIC ACTIVE"
      : coreState === "thinking"
      ? "NEURAL BUSY"
      : coreState === "speaking"
      ? "VOCAL OUTPUT"
      : coreState === "error"
      ? "ALERT"
      : wakeEnabled
      ? 'AWAITING "HEY ULTRON"'
      : "STANDBY";

  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true" />
        <h1 className="brand-title">ULTRON</h1>
        <span
          className={`brand-state ${
            coreState !== "idle" || wakeEnabled ? "active" : ""
          }`}
        >
          {stateLabel}
        </span>
      </div>

      <div className="topbar-controls">
        <button
          id="btn-wake-toggle"
          type="button"
          className={`ctrl-btn ${wakeEnabled ? "is-on" : ""}`}
          onClick={onToggleWake}
          title={
            wakeSupported
              ? 'Toggle continuous "Hey Ultron" wake phrase detection'
              : "Web Speech API not supported in this browser"
          }
        >
          <span
            className={`status-dot ${wakeEnabled ? "crimson" : ""}`}
            aria-hidden="true"
          />
          <span className="ctrl-btn-label">
            {wakeEnabled ? 'Wake: ON' : 'Hey Ultron'}
          </span>
        </button>

        <button
          id="btn-voice-toggle"
          type="button"
          className={`ctrl-btn ${voiceMuted ? "is-warn" : ""}`}
          onClick={onToggleMute}
          title={voiceMuted ? "Unmute Ultron voice" : "Mute Ultron voice"}
          aria-pressed={voiceMuted}
        >
          {voiceMuted ? (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <line x1="23" y1="9" x2="17" y2="15" />
              <line x1="17" y1="9" x2="23" y2="15" />
            </svg>
          ) : (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
          )}
          <span className="ctrl-btn-label">
            {voiceMuted ? "Muted" : "Voice"}
          </span>
        </button>

        <button
          id="btn-system-status"
          type="button"
          className="ctrl-btn"
          onClick={onOpenStatus}
          title="View integration and API key readiness"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
          <span className="ctrl-btn-label">System</span>
        </button>
      </div>
    </header>
  );
}
