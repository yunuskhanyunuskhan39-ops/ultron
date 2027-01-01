"use client";

import React from "react";
import type { ServiceStatus } from "@/lib/types";

interface StatusModalProps {
  open: boolean;
  status: ServiceStatus | null;
  onClose: () => void;
}

export function StatusModal({ open, status, onClose }: StatusModalProps) {
  if (!open) return null;

  const items = status
    ? [
        {
          name: `Gemini Brain (${status.gemini.model})`,
          env: status.gemini.envVars.join(", "),
          ok: status.gemini.configured,
          label: status.gemini.configured ? "LIVE" : "DEMO ROUTER",
        },
        {
          name: "ElevenLabs Voice TTS",
          env: status.elevenlabs.envVars.join(", "),
          ok: status.elevenlabs.configured,
          label: status.elevenlabs.configured
            ? "LIVE"
            : "WEB SPEECH",
        },
        {
          name: "YouTube Data API v3",
          env: status.youtube.envVars.join(", "),
          ok: status.youtube.configured,
          label: status.youtube.configured ? "LIVE" : "DEMO DATA",
        },
        {
          name: `Google Calendar (${status.calendar.calendarId})`,
          env: status.calendar.envVars.join(", "),
          ok: status.calendar.configured,
          label: status.calendar.configured ? "LIVE" : "LOCAL FALLBACK",
        },
        {
          name: `Stocks (${status.stocks.provider})`,
          env: status.stocks.envVars.join(", "),
          ok: true,
          label: "READY",
        },
        {
          name: `Long-Term Memory (${status.memory.factCount} facts)`,
          env:
            status.memory.backend === "kv"
              ? "KV_REST_API_URL / KV_REST_API_TOKEN"
              : status.memory.backend === "local-file"
              ? "data/memory.json (add Upstash KV for Vercel)"
              : "/tmp/ultron-memory.json (ephemeral — add Upstash KV)",
          ok: status.memory.backend !== "tmp-file",
          label:
            status.memory.backend === "kv"
              ? "CLOUD KV"
              : status.memory.backend === "local-file"
              ? "LOCAL JSON"
              : "EPHEMERAL",
        },
      ]
    : [];

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <h2 id="status-modal-title" className="modal-title">
            System Diagnostics
          </h2>
          <button
            id="btn-close-status"
            type="button"
            className="action-btn ghost small"
            onClick={onClose}
          >
            Close
          </button>
        </div>

        <p className="item-sub">
          Secrets are read strictly on the server from environment variables and
          are never sent to the browser. Unconfigured integrations run cleanly
          in fallback/demo mode.
        </p>

        <div className="status-grid">
          {items.map((item) => (
            <div key={item.name} className="status-item">
              <div className="status-info">
                <span className="status-name">{item.name}</span>
                <span className="status-env">{item.env}</span>
              </div>
              <span className={`source-pill ${item.ok ? "live" : "demo"}`}>
                {item.label}
              </span>
            </div>
          ))}
        </div>

        {status && (
          <div className="item-meta">Timezone: {status.timezone}</div>
        )}
      </div>
    </div>
  );
}
