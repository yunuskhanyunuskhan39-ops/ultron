import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { getServerConfig } from "./env";
import type {
  CalendarMeeting,
  MemoryBackend,
  MemoryCategory,
  MemoryFact,
} from "./types";

const KV_MEMORIES_KEY = "ultron:memories:v1";
const KV_DEMO_CALENDAR_KEY = "ultron:demo-calendar:v1";

const DEFAULT_FACTS: Array<{ fact: string; category: MemoryCategory }> = [
  {
    fact: "Primary daily routine includes a morning briefing covering schedule, pending calls, YouTube updates, stock highlights, and top 3 priorities.",
    category: "routine",
  },
  {
    fact: "User wants help managing their YouTube channel: tracking video ideas, upload schedules, comments, and analytics.",
    category: "project",
  },
  {
    fact: "User expects meeting notes with key decisions, action items, and deadlines after every meeting.",
    category: "preference",
  },
  {
    fact: "Prefers concise, direct answers in English or Hinglish suitable for voice playback.",
    category: "preference",
  },
];

function getDefaultDemoMeetings(): CalendarMeeting[] {
  const now = new Date();
  const slot = (daysFromNow: number, hour: number, minute = 0) => {
    const d = new Date(now);
    d.setDate(d.getDate() + daysFromNow);
    d.setHours(hour, minute, 0, 0);
    return d;
  };
  const make = (
    id: string,
    title: string,
    start: Date,
    durationMin: number,
    description: string,
    location?: string
  ): CalendarMeeting => ({
    id,
    title,
    start: start.toISOString(),
    end: new Date(start.getTime() + durationMin * 60_000).toISOString(),
    description,
    location,
    source: "demo",
  });

  return [
    make(
      "demo-mtg-1",
      "YouTube Content & Thumbnail Sync",
      slot(0, 11, 0),
      45,
      "Review script hook, title options, and upcoming upload schedule.",
      "Google Meet"
    ),
    make(
      "demo-mtg-2",
      "Sponsor Call — Follow-up Details",
      slot(0, 15, 30),
      30,
      "Collect deliverable scope, timeline, and budget details.",
      "Phone / Meet"
    ),
    make(
      "demo-mtg-3",
      "Weekly Stock Watchlist Review",
      slot(1, 10, 0),
      40,
      "Informational review of core watchlist price levels and earnings dates.",
      "Desk"
    ),
  ];
}

function getStorageFile(filename: string): string {
  const { memoryBackend } = getServerConfig();
  if (memoryBackend === "tmp-file") {
    return path.join("/tmp", `ultron-${filename}`);
  }
  return path.join(process.cwd(), "data", filename);
}

async function kvGet<T>(key: string): Promise<T | null> {
  const { kvUrl, kvToken } = getServerConfig();
  if (!kvUrl || !kvToken) return null;
  const res = await fetch(`${kvUrl.replace(/\/$/, "")}/get/${encodeURIComponent(key)}`, {
    headers: { Authorization: `Bearer ${kvToken}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`KV read failed (${res.status})`);
  const data = (await res.json()) as { result: string | null };
  if (!data.result) return null;
  return JSON.parse(data.result) as T;
}

async function kvSet<T>(key: string, value: T): Promise<void> {
  const { kvUrl, kvToken } = getServerConfig();
  if (!kvUrl || !kvToken) return;
  const encoded = encodeURIComponent(JSON.stringify(value));
  const res = await fetch(`${kvUrl.replace(/\/$/, "")}/set/${encodeURIComponent(key)}/${encoded}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${kvToken}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`KV write failed (${res.status})`);
}

async function readJsonFile<T>(filename: string): Promise<T | null> {
  const filePath = getStorageFile(filename);
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw) as T;
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") return null;
    throw err;
  }
}

async function writeJsonFile<T>(filename: string, data: T): Promise<void> {
  const filePath = getStorageFile(filename);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tempPath, filePath);
}

function seedMemories(): MemoryFact[] {
  const now = new Date().toISOString();
  return DEFAULT_FACTS.map((item) => ({
    id: crypto.randomUUID(),
    fact: item.fact,
    category: item.category,
    createdAt: now,
    updatedAt: now,
  }));
}

export async function getMemories(): Promise<{
  memories: MemoryFact[];
  backend: MemoryBackend;
}> {
  const { memoryBackend } = getServerConfig();
  if (memoryBackend === "kv") {
    const existing = await kvGet<MemoryFact[]>(KV_MEMORIES_KEY);
    if (existing) return { memories: existing, backend: memoryBackend };
    const seeded = seedMemories();
    await kvSet(KV_MEMORIES_KEY, seeded);
    return { memories: seeded, backend: memoryBackend };
  }

  const existing = await readJsonFile<MemoryFact[]>("memory.json");
  if (existing) return { memories: existing, backend: memoryBackend };
  const seeded = seedMemories();
  await writeJsonFile("memory.json", seeded);
  return { memories: seeded, backend: memoryBackend };
}

async function persistMemories(memories: MemoryFact[]): Promise<MemoryBackend> {
  const { memoryBackend } = getServerConfig();
  if (memoryBackend === "kv") {
    await kvSet(KV_MEMORIES_KEY, memories);
  } else {
    await writeJsonFile("memory.json", memories);
  }
  return memoryBackend;
}

export async function addMemory(
  fact: string,
  category: MemoryCategory = "note"
): Promise<{ memory: MemoryFact; memories: MemoryFact[]; backend: MemoryBackend; deduplicated: boolean }> {
  const trimmed = fact.trim();
  if (!trimmed) {
    throw new Error("Memory fact cannot be empty.");
  }
  const { memories, backend } = await getMemories();
  const normalized = trimmed.toLowerCase();
  const duplicate = memories.find((m) => m.fact.trim().toLowerCase() === normalized);
  if (duplicate) {
    return { memory: duplicate, memories, backend, deduplicated: true };
  }
  const now = new Date().toISOString();
  const memory: MemoryFact = {
    id: crypto.randomUUID(),
    fact: trimmed,
    category,
    createdAt: now,
    updatedAt: now,
  };
  const updated = [memory, ...memories];
  await persistMemories(updated);
  return { memory, memories: updated, backend, deduplicated: false };
}

export async function updateMemory(
  id: string,
  updates: { fact?: string; category?: MemoryCategory }
): Promise<{ memory: MemoryFact | null; memories: MemoryFact[]; backend: MemoryBackend }> {
  const { memories, backend } = await getMemories();
  const idx = memories.findIndex((m) => m.id === id);
  if (idx === -1) return { memory: null, memories, backend };
  const nextFact = updates.fact?.trim();
  const updatedItem: MemoryFact = {
    ...memories[idx],
    fact: nextFact || memories[idx].fact,
    category: updates.category || memories[idx].category,
    updatedAt: new Date().toISOString(),
  };
  const next = [...memories];
  next[idx] = updatedItem;
  await persistMemories(next);
  return { memory: updatedItem, memories: next, backend };
}

export async function deleteMemory(
  idOrKeyword: string
): Promise<{ deleted: MemoryFact[]; memories: MemoryFact[]; backend: MemoryBackend }> {
  const query = idOrKeyword.trim().toLowerCase();
  const { memories, backend } = await getMemories();
  if (!query) return { deleted: [], memories, backend };

  const exact = memories.filter((m) => m.id.toLowerCase() === query);
  const targets =
    exact.length > 0
      ? exact
      : memories.filter((m) => m.fact.toLowerCase().includes(query));

  if (targets.length === 0) return { deleted: [], memories, backend };
  const targetIds = new Set(targets.map((t) => t.id));
  const remaining = memories.filter((m) => !targetIds.has(m.id));
  await persistMemories(remaining);
  return { deleted: targets, memories: remaining, backend };
}

export async function searchMemories(query?: string): Promise<MemoryFact[]> {
  const { memories } = await getMemories();
  if (!query?.trim()) return memories;
  const q = query.trim().toLowerCase();
  return memories.filter(
    (m) => m.fact.toLowerCase().includes(q) || m.category.toLowerCase().includes(q)
  );
}

export async function getDemoMeetings(): Promise<CalendarMeeting[]> {
  const { memoryBackend } = getServerConfig();
  if (memoryBackend === "kv") {
    const existing = await kvGet<CalendarMeeting[]>(KV_DEMO_CALENDAR_KEY);
    if (existing) return existing;
    const seeded = getDefaultDemoMeetings();
    await kvSet(KV_DEMO_CALENDAR_KEY, seeded);
    return seeded;
  }
  const existing = await readJsonFile<CalendarMeeting[]>("calendar_demo.json");
  if (existing) return existing;
  const seeded = getDefaultDemoMeetings();
  await writeJsonFile("calendar_demo.json", seeded);
  return seeded;
}

export async function addDemoMeeting(meeting: CalendarMeeting): Promise<CalendarMeeting[]> {
  const current = await getDemoMeetings();
  const updated = [...current, meeting].sort(
    (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime()
  );
  const { memoryBackend } = getServerConfig();
  if (memoryBackend === "kv") {
    await kvSet(KV_DEMO_CALENDAR_KEY, updated);
  } else {
    await writeJsonFile("calendar_demo.json", updated);
  }
  return updated;
}

export function formatMemoriesForPrompt(memories: MemoryFact[]): string {
  if (memories.length === 0) {
    return "No long-term facts stored about the user yet.";
  }
  return memories
    .map((m, i) => `${i + 1}. [${m.category}] ${m.fact}`)
    .join("\n");
}
