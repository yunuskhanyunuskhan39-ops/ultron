"use client";

import React from "react";
import type { CoreState } from "@/lib/types";

interface CommandDockProps {
  coreState: CoreState;
  input: string;
  busy: boolean;
  onInputChange: (val: string) => void;
  onSubmit: (text?: string) => void;
  onPushToTalk: () => void;
  onStopSpeaking: () => void;
}

const QUICK_PROMPTS = [
  { label: "Morning Briefing", prompt: "Give me my morning briefing" },
  { label: "YouTube Stats", prompt: "Show my YouTube channel stats" },
  { label: "Latest Comments", prompt: "Read my latest YouTube comments" },
  { label: "Upload Ideas", prompt: "Suggest 3 YouTube upload ideas" },
  { label: "Meetings", prompt: "List my upcoming meetings" },
  { label: "NVDA Quote", prompt: "Analyze NVDA stock quote" },
];

export function CommandDock({
  coreState,
  input,
  busy,
  onInputChange,
  onSubmit,
  onPushToTalk,
  onStopSpeaking,
}: CommandDockProps) {
  const isListening = coreState === "listening";
  const isSpeaking = coreState === "speaking";

  return (
    <div className="dock">
      <div className="quick-prompts" aria-label="Quick commands">
        {QUICK_PROMPTS.map((item) => (
          <button
            key={item.label}
            type="button"
            className="prompt-chip"
            disabled={busy}
            onClick={() => onSubmit(item.prompt)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <form
        className="dock-bar"
        onSubmit={(e) => {
          e.preventDefault();
          if (input.trim() && !busy) {
            onSubmit();
          }
        }}
      >
        <button
          id="btn-push-to-talk"
          type="button"
          className={`ptt-btn ${isListening ? "is-listening" : ""}`}
          onClick={onPushToTalk}
          title={isListening ? "Stop listening" : "Push to talk"}
          aria-label={isListening ? "Stop listening" : "Push to talk"}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
            <line x1="12" y1="19" x2="12" y2="23" />
            <line x1="8" y1="23" x2="16" y2="23" />
          </svg>
        </button>

        <input
          id="input-command"
          type="text"
          className="dock-input"
          value={input}
          onChange={(e) => onInputChange(e.target.value)}
          placeholder='Speak "Hey Ultron" or type a command...'
          autoComplete="off"
        />

        {isSpeaking ? (
          <button
            id="btn-stop-speaking"
            type="button"
            className="stop-btn"
            onClick={onStopSpeaking}
          >
            Stop
          </button>
        ) : (
          <button
            id="btn-send-command"
            type="submit"
            className="send-btn"
            disabled={!input.trim() || busy}
          >
            {busy ? "..." : "Send"}
          </button>
        )}
      </form>

      <div className="dock-hint">
        Click core or press <kbd>Space</kbd> for Push-to-Talk &middot; Say{" "}
        <strong>&ldquo;Hey Ultron&rdquo;</strong> when Wake is ON
      </div>
    </div>
  );
}
