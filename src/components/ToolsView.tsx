"use client";

import React, { useState } from "react";
import type { CalendarMeeting, StockQuote, YouTubePayload } from "@/lib/types";

interface ToolsViewProps {
  youtube: YouTubePayload | null;
  meetings: CalendarMeeting[];
  calendarSource: "live" | "demo";
  stock: StockQuote | null;
  loadingYt: boolean;
  loadingCal: boolean;
  loadingStock: boolean;
  onRefreshYouTube: (topic?: string) => void;
  onRefreshCalendar: () => void;
  onCreateMeeting: (input: {
    title: string;
    startIso: string;
    durationMinutes: number;
    description?: string;
  }) => Promise<boolean>;
  onLookupStock: (symbol: string) => void;
}

function formatCompact(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(num);
}

function StockSparkline({ values, positive }: { values: number[]; positive: boolean }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const width = 320;
  const height = 56;
  const pad = 4;

  const points = values
    .map((v, i) => {
      const x = pad + (i / (values.length - 1)) * (width - pad * 2);
      const y = height - pad - ((v - min) / span) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const stroke = positive ? "#34d399" : "#f87171";

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="sparkline" preserveAspectRatio="none">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={points}
      />
    </svg>
  );
}

function defaultStartValue(): string {
  const d = new Date(Date.now() + 3_600_000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

const TICKERS = ["NVDA", "AAPL", "TSLA", "RELIANCE.NS", "TCS.NS"];

export function ToolsView({
  youtube,
  meetings,
  calendarSource,
  stock,
  loadingYt,
  loadingCal,
  loadingStock,
  onRefreshYouTube,
  onRefreshCalendar,
  onCreateMeeting,
  onLookupStock,
}: ToolsViewProps) {
  const [subtab, setSubtab] = useState<"youtube" | "calendar" | "stocks">("youtube");
  const [topicHint, setTopicHint] = useState("");
  const [symbolInput, setSymbolInput] = useState("NVDA");
  const [mtgTitle, setMtgTitle] = useState("");
  const [mtgStart, setMtgStart] = useState(defaultStartValue);
  const [mtgDuration, setMtgDuration] = useState("30");
  const [mtgDesc, setMtgDesc] = useState("");
  const [creatingMtg, setCreatingMtg] = useState(false);

  return (
    <>
      <div className="subtab-bar" role="tablist" aria-label="Tool modules">
        <button
          id="subtab-youtube"
          type="button"
          className={`subtab ${subtab === "youtube" ? "active" : ""}`}
          onClick={() => setSubtab("youtube")}
        >
          YouTube
        </button>
        <button
          id="subtab-calendar"
          type="button"
          className={`subtab ${subtab === "calendar" ? "active" : ""}`}
          onClick={() => setSubtab("calendar")}
        >
          Calendar
        </button>
        <button
          id="subtab-stocks"
          type="button"
          className={`subtab ${subtab === "stocks" ? "active" : ""}`}
          onClick={() => setSubtab("stocks")}
        >
          Stocks
        </button>
      </div>

      {subtab === "youtube" && (
        <>
          <section className="section-card">
            <div className="section-header">
              <span className="section-title">Channel Stats</span>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span className={`source-pill ${youtube?.source === "live" ? "live" : "demo"}`}>
                  {youtube?.source === "live" ? "Live" : "Demo"}
                </span>
                <button
                  type="button"
                  className="action-btn ghost small"
                  disabled={loadingYt}
                  onClick={() => onRefreshYouTube(topicHint || undefined)}
                >
                  {loadingYt ? "..." : "Refresh"}
                </button>
              </div>
            </div>

            {youtube ? (
              <>
                <div className="item-sub" style={{ fontWeight: 500 }}>
                  {youtube.stats.channelTitle}
                </div>
                <div className="kpi-row">
                  <div className="kpi-box">
                    <div className="kpi-label">Subs</div>
                    <div className="kpi-val">{formatCompact(youtube.stats.subscribers)}</div>
                  </div>
                  <div className="kpi-box">
                    <div className="kpi-label">Views</div>
                    <div className="kpi-val">{formatCompact(youtube.stats.totalViews)}</div>
                  </div>
                  <div className="kpi-box">
                    <div className="kpi-label">Videos</div>
                    <div className="kpi-val">{youtube.stats.videoCount}</div>
                  </div>
                </div>
                {youtube.stats.note && (
                  <div className="item-meta">{youtube.stats.note}</div>
                )}
              </>
            ) : (
              <div className="item-sub">Loading channel overview...</div>
            )}
          </section>

          <section className="section-card">
            <div className="section-header">
              <span className="section-title">Latest Comments</span>
            </div>
            <div className="list-stack">
              {(youtube?.comments ?? []).length === 0 ? (
                <div className="item-sub">No comments loaded yet.</div>
              ) : (
                youtube?.comments.slice(0, 4).map((c) => (
                  <div key={c.id} className="item-row">
                    <div className="item-row-top">
                      <span className="item-title">{c.author}</span>
                      <span className="item-meta">{c.likeCount} likes</span>
                    </div>
                    <div className="item-sub">{c.text}</div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="section-card">
            <div className="section-header">
              <span className="section-title">Upload Ideas</span>
            </div>
            <form
              className="form-row"
              onSubmit={(e) => {
                e.preventDefault();
                onRefreshYouTube(topicHint || undefined);
              }}
            >
              <input
                type="text"
                className="field-input"
                placeholder="Topic hint (optional)..."
                value={topicHint}
                onChange={(e) => setTopicHint(e.target.value)}
              />
              <button type="submit" className="action-btn" disabled={loadingYt}>
                Generate
              </button>
            </form>
            <div className="list-stack">
              {youtube?.ideas.map((idea) => (
                <div key={idea.title} className="item-row">
                  <div className="item-row-top">
                    <span className="item-title">{idea.title}</span>
                    <span className="source-pill">{idea.format}</span>
                  </div>
                  <div className="item-sub">{idea.hook}</div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {subtab === "calendar" && (
        <>
          <section className="section-card">
            <div className="section-header">
              <span className="section-title">Upcoming Meetings</span>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span className={`source-pill ${calendarSource === "live" ? "live" : "demo"}`}>
                  {calendarSource === "live" ? "Live" : "Demo"}
                </span>
                <button
                  type="button"
                  className="action-btn ghost small"
                  disabled={loadingCal}
                  onClick={onRefreshCalendar}
                >
                  {loadingCal ? "..." : "Refresh"}
                </button>
              </div>
            </div>
            <div className="list-stack">
              {meetings.length === 0 ? (
                <div className="item-sub">No upcoming meetings scheduled.</div>
              ) : (
                meetings.map((m) => (
                  <div key={m.id} className="item-row">
                    <div className="item-row-top">
                      <span className="item-title">{m.title}</span>
                    </div>
                    <div className="item-meta">
                      {new Date(m.start).toLocaleString("en-IN", {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                      {m.location ? ` · ${m.location}` : ""}
                    </div>
                    {m.description && <div className="item-sub">{m.description}</div>}
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="section-card">
            <div className="section-header">
              <span className="section-title">Schedule Meeting</span>
            </div>
            <form
              className="inline-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!mtgTitle.trim() || !mtgStart) return;
                setCreatingMtg(true);
                const ok = await onCreateMeeting({
                  title: mtgTitle.trim(),
                  startIso: new Date(mtgStart).toISOString(),
                  durationMinutes: Number(mtgDuration) || 30,
                  description: mtgDesc.trim() || undefined,
                });
                setCreatingMtg(false);
                if (ok) {
                  setMtgTitle("");
                  setMtgDesc("");
                }
              }}
            >
              <input
                type="text"
                className="field-input"
                placeholder="Meeting title"
                value={mtgTitle}
                onChange={(e) => setMtgTitle(e.target.value)}
                required
              />
              <div className="form-row">
                <input
                  type="datetime-local"
                  className="field-input"
                  value={mtgStart}
                  onChange={(e) => setMtgStart(e.target.value)}
                  required
                />
                <select
                  className="field-select"
                  style={{ maxWidth: 96 }}
                  value={mtgDuration}
                  onChange={(e) => setMtgDuration(e.target.value)}
                >
                  <option value="15">15m</option>
                  <option value="30">30m</option>
                  <option value="45">45m</option>
                  <option value="60">60m</option>
                </select>
              </div>
              <input
                type="text"
                className="field-input"
                placeholder="Agenda / notes (optional)"
                value={mtgDesc}
                onChange={(e) => setMtgDesc(e.target.value)}
              />
              <button type="submit" className="action-btn" disabled={creatingMtg}>
                {creatingMtg ? "Scheduling..." : "Create Meeting"}
              </button>
            </form>
          </section>
        </>
      )}

      {subtab === "stocks" && (
        <section className="section-card">
          <div className="section-header">
            <span className="section-title">Market Lookup</span>
            {stock && (
              <span className={`source-pill ${stock.source === "live" ? "live" : "demo"}`}>
                {stock.source === "live" ? "Live" : "Demo"}
              </span>
            )}
          </div>

          <form
            className="form-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (symbolInput.trim()) onLookupStock(symbolInput.trim());
            }}
          >
            <input
              id="input-stock-symbol"
              type="text"
              className="field-input"
              placeholder="Ticker e.g. NVDA, RELIANCE.NS"
              value={symbolInput}
              onChange={(e) => setSymbolInput(e.target.value.toUpperCase())}
            />
            <button type="submit" className="action-btn" disabled={loadingStock}>
              {loadingStock ? "..." : "Fetch"}
            </button>
          </form>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {TICKERS.map((sym) => (
              <button
                key={sym}
                type="button"
                className="action-btn ghost small"
                onClick={() => {
                  setSymbolInput(sym);
                  onLookupStock(sym);
                }}
              >
                {sym}
              </button>
            ))}
          </div>

          {stock && (
            <>
              <div style={{ marginTop: 4 }}>
                <div className="item-title">{stock.name}</div>
                <div className="item-meta">{stock.symbol}</div>
              </div>

              <div className="stock-price-row">
                <span className="stock-price">
                  {stock.currency} {stock.price.toFixed(2)}
                </span>
                <span
                  className={`stock-delta ${stock.change >= 0 ? "up" : "down"}`}
                >
                  {stock.change >= 0 ? "+" : ""}
                  {stock.change.toFixed(2)} ({stock.changePercent >= 0 ? "+" : ""}
                  {stock.changePercent.toFixed(2)}%)
                </span>
              </div>

              <StockSparkline
                values={stock.history}
                positive={stock.change >= 0}
              />

              <div className="kpi-row">
                <div className="kpi-box">
                  <div className="kpi-label">Low</div>
                  <div className="kpi-val" style={{ fontSize: "0.96rem" }}>
                    {stock.dayLow?.toFixed(2) ?? "—"}
                  </div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">High</div>
                  <div className="kpi-val" style={{ fontSize: "0.96rem" }}>
                    {stock.dayHigh?.toFixed(2) ?? "—"}
                  </div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">52W Hi</div>
                  <div className="kpi-val" style={{ fontSize: "0.96rem" }}>
                    {stock.fiftyTwoWeekHigh?.toFixed(0) ?? "—"}
                  </div>
                </div>
              </div>

              <p className="item-sub">{stock.analysis}</p>
              <p className="disclaimer">{stock.disclaimer}</p>
            </>
          )}
        </section>
      )}
    </>
  );
}
