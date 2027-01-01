"use client";

import React, { useMemo, useState } from "react";
import type { MemoryBackend, MemoryCategory, MemoryFact } from "@/lib/types";

interface MemoryViewProps {
  memories: MemoryFact[];
  backend: MemoryBackend;
  onAdd: (fact: string, category: MemoryCategory) => Promise<boolean>;
  onDelete: (id: string) => Promise<void>;
}

const BACKEND_LABEL: Record<MemoryBackend, string> = {
  kv: "Upstash KV (Persistent)",
  "local-file": "data/memory.json",
  "tmp-file": "Vercel /tmp (Ephemeral)",
};

const CATEGORIES: MemoryCategory[] = [
  "profile",
  "preference",
  "goal",
  "project",
  "routine",
  "note",
];

export function MemoryView({
  memories,
  backend,
  onAdd,
  onDelete,
}: MemoryViewProps) {
  const [fact, setFact] = useState("");
  const [category, setCategory] = useState<MemoryCategory>("profile");
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return memories;
    return memories.filter(
      (m) =>
        m.fact.toLowerCase().includes(q) || m.category.toLowerCase().includes(q)
    );
  }, [memories, search]);

  return (
    <>
      <section className="section-card">
        <div className="section-header">
          <span className="section-title">Memory Vault</span>
          <span
            className={`source-pill ${
              backend === "tmp-file" ? "demo" : "live"
            }`}
          >
            {BACKEND_LABEL[backend]}
          </span>
        </div>

        <form
          className="inline-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!fact.trim()) return;
            setSaving(true);
            const ok = await onAdd(fact.trim(), category);
            setSaving(false);
            if (ok) setFact("");
          }}
        >
          <textarea
            id="input-memory-fact"
            className="field-textarea"
            placeholder='Add a lasting fact about yourself (e.g. "My YouTube niche is AI tutorials")'
            value={fact}
            onChange={(e) => setFact(e.target.value)}
          />
          <div className="form-row">
            <select
              className="field-select"
              value={category}
              onChange={(e) => setCategory(e.target.value as MemoryCategory)}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button
              id="btn-add-memory"
              type="submit"
              className="action-btn"
              disabled={!fact.trim() || saving}
            >
              {saving ? "Saving..." : "Save Fact"}
            </button>
          </div>
        </form>
      </section>

      <input
        type="text"
        className="field-input"
        placeholder="Filter stored memories..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <div className="list-stack">
        {filtered.length === 0 ? (
          <div className="msg-empty">No matching memories saved yet.</div>
        ) : (
          filtered.map((m) => (
            <div key={m.id} className="memory-card">
              <div className="memory-body">
                <span className="memory-cat">{m.category}</span>
                <p className="memory-text">{m.fact}</p>
              </div>
              <button
                type="button"
                className="icon-danger-btn"
                title="Delete memory"
                aria-label="Delete memory"
                onClick={() => onDelete(m.id)}
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6l-1 14H6L5 6" />
                  <path d="M10 11v6" />
                  <path d="M14 11v6" />
                </svg>
              </button>
            </div>
          ))
        )}
      </div>
    </>
  );
}
