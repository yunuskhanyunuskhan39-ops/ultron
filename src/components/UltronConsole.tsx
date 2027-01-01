"use client";

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { audioEngine } from "@/lib/audioEngine";
import type {
  CalendarMeeting,
  ChatMessage,
  CoreState,
  MemoryBackend,
  MemoryCategory,
  MemoryFact,
  ServiceStatus,
  StockQuote,
  YouTubePayload,
} from "@/lib/types";
import { CommandDock } from "./CommandDock";
import { MemoryView } from "./MemoryView";
import { StatusModal } from "./StatusModal";
import { ToolsView } from "./ToolsView";
import { TopBar } from "./TopBar";
import { UltronCore } from "./UltronCore";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function UltronConsole() {
  const [coreState, setCoreState] = useState<CoreState>("idle");
  const [statusText, setStatusText] = useState("STANDBY");
  const [readoutText, setReadoutText] = useState(
    'Systems ready. Click the core or say "Hey Ultron" to begin.'
  );
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);

  const [activeTab, setActiveTab] = useState<"transcript" | "tools" | "memory">(
    "transcript"
  );
  const [mobileView, setMobileView] = useState<"core" | "panel">("core");

  const [wakeEnabled, setWakeEnabled] = useState(false);
  const wakeSupported = useSyncExternalStore(
    () => () => {},
    () => Boolean(getSpeechCtor()),
    () => false
  );
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [health, setHealth] = useState<ServiceStatus | null>(null);
  const [memories, setMemories] = useState<MemoryFact[]>([]);
  const [memoryBackend, setMemoryBackend] = useState<MemoryBackend>("local-file");

  const [youtube, setYoutube] = useState<YouTubePayload | null>(null);
  const [meetings, setMeetings] = useState<CalendarMeeting[]>([]);
  const [calendarSource, setCalendarSource] = useState<"live" | "demo">("demo");
  const [stock, setStock] = useState<StockQuote | null>(null);

  const [loadingYt, setLoadingYt] = useState(false);
  const [loadingCal, setLoadingCal] = useState(false);
  const [loadingStock, setLoadingStock] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const pttRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeActiveRef = useRef(false);
  const busyRef = useRef(false);
  const coreStateRef = useRef<CoreState>("idle");
  const messagesRef = useRef<ChatMessage[]>([]);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wakeRestartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  useEffect(() => {
    coreStateRef.current = coreState;
  }, [coreState]);

  useEffect(() => {
    messagesRef.current = messages;
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const loadHealth = useCallback(async () => {
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (res.ok) setHealth(await res.json());
    } catch {
      // ignore initial failure
    }
  }, []);

  const loadYouTube = useCallback(async (topic?: string) => {
    setLoadingYt(true);
    try {
      const qs = topic ? `?topic=${encodeURIComponent(topic)}` : "";
      const res = await fetch(`/api/tools/youtube${qs}`, { cache: "no-store" });
      if (res.ok) setYoutube(await res.json());
    } finally {
      setLoadingYt(false);
    }
  }, []);

  const loadCalendar = useCallback(async () => {
    setLoadingCal(true);
    try {
      const res = await fetch("/api/tools/calendar?days=14", {
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as {
          meetings: CalendarMeeting[];
          source: "live" | "demo";
        };
        setMeetings(data.meetings);
        setCalendarSource(data.source);
      }
    } finally {
      setLoadingCal(false);
    }
  }, []);

  const loadStock = useCallback(async (symbol = "NVDA") => {
    setLoadingStock(true);
    try {
      const res = await fetch(
        `/api/tools/stocks?symbol=${encodeURIComponent(symbol)}`,
        { cache: "no-store" }
      );
      if (res.ok) setStock(await res.json());
    } finally {
      setLoadingStock(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [hRes, mRes, yRes, cRes, sRes] = await Promise.allSettled([
          fetch("/api/health", { cache: "no-store" }),
          fetch("/api/memory", { cache: "no-store" }),
          fetch("/api/tools/youtube", { cache: "no-store" }),
          fetch("/api/tools/calendar?days=14", { cache: "no-store" }),
          fetch("/api/tools/stocks?symbol=NVDA", { cache: "no-store" }),
        ]);
        if (cancelled) return;
        if (hRes.status === "fulfilled" && hRes.value.ok) {
          setHealth(await hRes.value.json());
        }
        if (mRes.status === "fulfilled" && mRes.value.ok) {
          const data = (await mRes.value.json()) as {
            memories: MemoryFact[];
            backend: MemoryBackend;
          };
          setMemories(data.memories);
          setMemoryBackend(data.backend);
        }
        if (yRes.status === "fulfilled" && yRes.value.ok) {
          setYoutube(await yRes.value.json());
        }
        if (cRes.status === "fulfilled" && cRes.value.ok) {
          const data = (await cRes.value.json()) as {
            meetings: CalendarMeeting[];
            source: "live" | "demo";
          };
          setMeetings(data.meetings);
          setCalendarSource(data.source);
        }
        if (sRes.status === "fulfilled" && sRes.value.ok) {
          setStock(await sRes.value.json());
        }
      } catch {
        // ignore transient mount fetch errors
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const stopSpeaking = useCallback(() => {
    audioEngine.stop();
    if (coreStateRef.current === "speaking") {
      setCoreState("idle");
      setStatusText(wakeActiveRef.current ? 'AWAITING "HEY ULTRON"' : "STANDBY");
    }
  }, []);

  const sendCommand = useCallback(
    async (explicitText?: string) => {
      const text = (explicitText ?? input).trim();
      if (!text || busyRef.current) return;

      audioEngine.stop();
      setInput("");
      setBusy(true);
      setCoreState("thinking");
      setStatusText("PROCESSING");
      setReadoutText(text);

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: "user",
        content: text,
        timestamp: new Date().toISOString(),
      };
      const nextHistory = [...messagesRef.current, userMsg];
      setMessages(nextHistory);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            history: nextHistory.slice(-10).map((m) => ({
              role: m.role,
              content: m.content,
            })),
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || `Request failed (${res.status})`);
        }

        const assistantMsg: ChatMessage = {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: data.reply,
          timestamp: new Date().toISOString(),
          mode: data.mode,
          model: data.model,
          toolCalls: data.toolCalls ?? [],
        };

        setMessages((prev) => [...prev, assistantMsg]);
        if (Array.isArray(data.memories)) {
          setMemories(data.memories);
        }

        // Refresh relevant tool panels if invoked
        const toolNames: string[] = (data.toolCalls ?? []).map(
          (t: { name: string }) => t.name
        );
        if (toolNames.some((n) => n.startsWith("get_youtube") || n.startsWith("generate_upload"))) {
          void loadYouTube();
        }
        if (toolNames.some((n) => n.includes("meeting"))) {
          void loadCalendar();
        }
        if (toolNames.includes("get_stock_quote")) {
          const stkCall = (data.toolCalls ?? []).find(
            (t: { name: string; args?: { symbol?: string } }) =>
              t.name === "get_stock_quote"
          );
          if (stkCall?.args?.symbol) {
            void loadStock(String(stkCall.args.symbol));
          }
        }
        if (toolNames.some((n) => n.includes("memory"))) {
          void loadHealth();
        }

        setReadoutText(data.reply);

        if (!voiceMuted) {
          setCoreState("speaking");
          setStatusText("SPEAKING");
          await audioEngine.speak(data.reply, {
            muted: voiceMuted,
            preferElevenLabs: health?.elevenlabs.configured ?? true,
          });
        }

        setCoreState("idle");
        setStatusText(
          wakeActiveRef.current ? 'AWAITING "HEY ULTRON"' : "STANDBY"
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Something went wrong.";
        setCoreState("error");
        setStatusText("SIGNAL ERROR");
        setReadoutText(msg);
        showToast(msg);
      } finally {
        setBusy(false);
      }
    },
    [input, voiceMuted, health, loadYouTube, loadCalendar, loadStock, loadHealth, showToast]
  );

  const stopPtt = useCallback(() => {
    if (pttRef.current) {
      try {
        pttRef.current.stop();
      } catch {
        // ignore
      }
      pttRef.current = null;
    }
    if (coreStateRef.current === "listening") {
      setCoreState("idle");
      setStatusText(wakeActiveRef.current ? 'AWAITING "HEY ULTRON"' : "STANDBY");
    }
  }, []);

  const startPushToTalk = useCallback(() => {
    if (coreStateRef.current === "speaking") {
      stopSpeaking();
      return;
    }
    if (coreStateRef.current === "listening") {
      stopPtt();
      return;
    }
    if (busyRef.current) return;

    const Ctor = getSpeechCtor();
    if (!Ctor) {
      showToast(
        "Voice recognition requires Chrome, Edge, or Safari. Use the command box below."
      );
      return;
    }

    // Temporarily pause continuous wake listener to avoid mic contention
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }

    audioEngine.playWakeChime();
    const rec = new Ctor();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = "en-IN";
    pttRef.current = rec;

    let finalTranscript = "";
    setCoreState("listening");
    setStatusText("LISTENING");
    setReadoutText("Speak your command now...");

    rec.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const phrase = res[0]?.transcript ?? "";
        if (res.isFinal) {
          finalTranscript += `${phrase} `;
        } else {
          interim += phrase;
        }
      }
      const display = (finalTranscript + interim).trim();
      if (display) {
        setReadoutText(display);
      }
    };

    rec.onerror = (event) => {
      if (event.error === "not-allowed") {
        showToast("Microphone permission denied.");
      } else if (event.error && event.error !== "aborted" && event.error !== "no-speech") {
        showToast(`Speech error: ${event.error}`);
      }
      pttRef.current = null;
      if (coreStateRef.current === "listening") {
        setCoreState("idle");
        setStatusText(wakeActiveRef.current ? 'AWAITING "HEY ULTRON"' : "STANDBY");
      }
    };

    rec.onend = () => {
      pttRef.current = null;
      const cmd = finalTranscript.trim();
      if (cmd) {
        void sendCommand(cmd);
      } else if (coreStateRef.current === "listening") {
        setCoreState("idle");
        setStatusText(wakeActiveRef.current ? 'AWAITING "HEY ULTRON"' : "STANDBY");
      }
    };

    try {
      rec.start();
    } catch {
      pttRef.current = null;
      setCoreState("idle");
      showToast("Unable to access microphone.");
    }
  }, [sendCommand, stopPtt, stopSpeaking, showToast]);

  // Continuous "Hey Ultron" wake phrase detector
  useEffect(() => {
    wakeActiveRef.current = wakeEnabled;
    if (!wakeEnabled) {
      if (wakeRestartTimerRef.current) clearTimeout(wakeRestartTimerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
      if (coreStateRef.current === "idle") {
        setStatusText("STANDBY");
      }
      return;
    }

    const Ctor = getSpeechCtor();
    if (!Ctor) {
      return;
    }

    let cancelled = false;

    const launchWakeListener = () => {
      if (cancelled || !wakeActiveRef.current || pttRef.current) return;
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-IN";
      recognitionRef.current = rec;

      let armed = false;

      rec.onresult = (event) => {
        if (busyRef.current || coreStateRef.current === "speaking") return;

        let transcript = "";
        let isFinalChunk = false;
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const r = event.results[i];
          transcript += `${r[0]?.transcript ?? ""} `;
          if (r.isFinal) isFinalChunk = true;
        }
        const cleaned = transcript.trim();
        const wakeMatch = cleaned.match(/\b(?:hey|hi|ok|hello)\s+ultron\b[,:\s]*(.*)/i);

        if (wakeMatch) {
          if (!armed) {
            armed = true;
            audioEngine.playWakeChime();
            setCoreState("listening");
            setStatusText("WAKE DETECTED");
          }
          const trailing = wakeMatch[1]?.trim() ?? "";
          setReadoutText(trailing || "Yes? Listening...");

          if (isFinalChunk && trailing.length > 1) {
            armed = false;
            try {
              rec.stop();
            } catch {
              // ignore
            }
            void sendCommand(trailing);
          }
        } else if (armed && isFinalChunk && cleaned.length > 1) {
          armed = false;
          try {
            rec.stop();
          } catch {
            // ignore
          }
          void sendCommand(cleaned);
        }
      };

      rec.onerror = (event) => {
        if (event.error === "not-allowed") {
          cancelled = true;
          setWakeEnabled(false);
          showToast("Microphone permission required for Hey Ultron wake word.");
        }
      };

      rec.onend = () => {
        recognitionRef.current = null;
        if (!cancelled && wakeActiveRef.current) {
          wakeRestartTimerRef.current = setTimeout(launchWakeListener, 700);
        }
      };

      try {
        rec.start();
        if (coreStateRef.current === "idle") {
          setStatusText('AWAITING "HEY ULTRON"');
        }
      } catch {
        wakeRestartTimerRef.current = setTimeout(launchWakeListener, 1200);
      }
    };

    launchWakeListener();

    return () => {
      cancelled = true;
      if (wakeRestartTimerRef.current) clearTimeout(wakeRestartTimerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
    };
  }, [wakeEnabled, sendCommand, showToast]);

  // Space shortcut for Push-to-Talk when not focused in a form field
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (statusOpen) {
        if (e.key === "Escape") setStatusOpen(false);
        return;
      }
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        startPushToTalk();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [startPushToTalk, statusOpen]);

  const handleAddMemory = async (fact: string, category: MemoryCategory) => {
    try {
      const res = await fetch("/api/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fact, category }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save memory.");
      setMemories(data.memories);
      setMemoryBackend(data.backend);
      showToast(data.deduplicated ? "Fact already remembered." : "Memory saved.");
      void loadHealth();
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Memory save failed.");
      return false;
    }
  };

  const handleDeleteMemory = async (id: string) => {
    try {
      const res = await fetch(`/api/memory?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete memory.");
      const data = await res.json();
      setMemories(data.memories);
      showToast("Memory removed.");
      void loadHealth();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  const handleCreateMeeting = async (payload: {
    title: string;
    startIso: string;
    durationMinutes: number;
    description?: string;
  }) => {
    try {
      const res = await fetch("/api/tools/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create meeting.");
      await loadCalendar();
      showToast(
        data.source === "live"
          ? "Meeting added to Google Calendar."
          : "Meeting saved to local calendar."
      );
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Calendar error.");
      return false;
    }
  };

  return (
    <div className="console-shell">
      <TopBar
        coreState={coreState}
        wakeEnabled={wakeEnabled}
        wakeSupported={wakeSupported}
        voiceMuted={voiceMuted}
        onToggleWake={() => {
          if (!wakeEnabled && !getSpeechCtor()) {
            showToast("Web Speech API is not supported in this browser. Use Chrome or Edge.");
            return;
          }
          setWakeEnabled((prev) => !prev);
        }}
        onToggleMute={() => {
          setVoiceMuted((prev) => {
            if (!prev) stopSpeaking();
            return !prev;
          });
        }}
        onOpenStatus={() => {
          void loadHealth();
          setStatusOpen(true);
        }}
      />

      <main className="console-main" data-mobile-view={mobileView}>
        {/* Left/Center Core Stage */}
        <section className="stage" aria-label="Ultron voice console">
          <div className="stage-top-meta">
            <span
              className={`stage-badge ${
                health?.gemini.configured ? "live" : "demo"
              }`}
            >
              <span
                className={`status-dot ${
                  health?.gemini.configured ? "live" : "warn"
                }`}
              />
              {health?.gemini.configured
                ? `Brain: ${health.gemini.model}`
                : "Brain: Demo Router"}
            </span>
            <span className="stage-badge">
              {health?.elevenlabs.configured
                ? "Voice: ElevenLabs"
                : "Voice: Web Speech"}
            </span>
          </div>

          <UltronCore
            state={coreState}
            statusText={statusText}
            readoutText={readoutText}
            onCoreClick={startPushToTalk}
          />

          <CommandDock
            coreState={coreState}
            input={input}
            busy={busy}
            onInputChange={setInput}
            onSubmit={sendCommand}
            onPushToTalk={startPushToTalk}
            onStopSpeaking={stopSpeaking}
          />
        </section>

        {/* Right Telemetry Rail */}
        <aside className="rail" aria-label="Telemetry panel">
          <nav className="rail-tabs" aria-label="Panel tabs">
            <button
              id="tab-transcript"
              type="button"
              className={`rail-tab ${activeTab === "transcript" ? "active" : ""}`}
              onClick={() => setActiveTab("transcript")}
            >
              Log
              {messages.length > 0 && (
                <span className="tab-count">{messages.length}</span>
              )}
            </button>
            <button
              id="tab-tools"
              type="button"
              className={`rail-tab ${activeTab === "tools" ? "active" : ""}`}
              onClick={() => setActiveTab("tools")}
            >
              Tools
            </button>
            <button
              id="tab-memory"
              type="button"
              className={`rail-tab ${activeTab === "memory" ? "active" : ""}`}
              onClick={() => setActiveTab("memory")}
            >
              Memory
              <span className="tab-count">{memories.length}</span>
            </button>
          </nav>

          <div className="rail-body">
            {activeTab === "transcript" && (
              <div className="msg-list">
                {messages.length === 0 ? (
                  <div className="msg-empty">
                    No commands yet. Try asking for your{" "}
                    <strong>morning briefing</strong>,{" "}
                    <strong>YouTube stats</strong>,{" "}
                    <strong>upcoming meetings</strong>, or{" "}
                    <strong>&ldquo;remember that...&rdquo;</strong>.
                  </div>
                ) : (
                  messages.map((msg) => (
                    <article key={msg.id} className={`msg-item ${msg.role}`}>
                      <div className="msg-head">
                        <span className="msg-role">
                          {msg.role === "assistant"
                            ? `Ultron${msg.mode === "demo" ? " · Demo" : ""}`
                            : "You"}
                        </span>
                        <time>
                          {new Date(msg.timestamp).toLocaleTimeString("en-IN", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </time>
                      </div>
                      <p className="msg-text">{msg.content}</p>
                      {msg.toolCalls && msg.toolCalls.length > 0 && (
                        <div className="tool-traces">
                          {msg.toolCalls.map((t) => (
                            <span
                              key={t.id}
                              className={`tool-tag ${
                                !t.ok
                                  ? "fail"
                                  : t.source === "demo"
                                  ? "demo"
                                  : "ok"
                              }`}
                              title={t.resultPreview}
                            >
                              {t.name}: {t.resultPreview}
                            </span>
                          ))}
                        </div>
                      )}
                    </article>
                  ))
                )}
                <div ref={transcriptEndRef} />
              </div>
            )}

            {activeTab === "tools" && (
              <ToolsView
                youtube={youtube}
                meetings={meetings}
                calendarSource={calendarSource}
                stock={stock}
                loadingYt={loadingYt}
                loadingCal={loadingCal}
                loadingStock={loadingStock}
                onRefreshYouTube={(topic) => void loadYouTube(topic)}
                onRefreshCalendar={() => void loadCalendar()}
                onCreateMeeting={handleCreateMeeting}
                onLookupStock={(sym) => void loadStock(sym)}
              />
            )}

            {activeTab === "memory" && (
              <MemoryView
                memories={memories}
                backend={memoryBackend}
                onAdd={handleAddMemory}
                onDelete={handleDeleteMemory}
              />
            )}
          </div>
        </aside>
      </main>

      {/* Mobile Bottom Switcher */}
      <nav className="mobile-nav" aria-label="Mobile view switcher">
        <button
          type="button"
          className={`mobile-nav-btn ${mobileView === "core" ? "active" : ""}`}
          onClick={() => setMobileView("core")}
        >
          Core
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${mobileView === "panel" ? "active" : ""}`}
          onClick={() => setMobileView("panel")}
        >
          Console
        </button>
      </nav>

      <StatusModal
        open={statusOpen}
        status={health}
        onClose={() => setStatusOpen(false)}
      />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
