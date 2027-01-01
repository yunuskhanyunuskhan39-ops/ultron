import { connection, NextResponse } from "next/server";
import {
  addMemory,
  deleteMemory,
  getMemories,
  updateMemory,
} from "@/lib/memoryStore";
import type { MemoryCategory } from "@/lib/types";

const VALID_CATEGORIES = new Set<MemoryCategory>([
  "profile",
  "preference",
  "goal",
  "project",
  "routine",
  "note",
]);

function parseCategory(value: unknown): MemoryCategory {
  const s = String(value ?? "note") as MemoryCategory;
  return VALID_CATEGORIES.has(s) ? s : "note";
}

export async function GET() {
  await connection();
  const data = await getMemories();
  return NextResponse.json(data, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      fact?: string;
      category?: string;
    };
    const fact = typeof body.fact === "string" ? body.fact.trim() : "";
    if (!fact) {
      return NextResponse.json(
        { error: "Memory fact is required." },
        { status: 400 }
      );
    }
    const saved = await addMemory(fact, parseCategory(body.category));
    return NextResponse.json(saved, {
      status: saved.deduplicated ? 200 : 201,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save memory." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      id?: string;
      fact?: string;
      category?: string;
    };
    if (!body.id) {
      return NextResponse.json({ error: "Memory id is required." }, { status: 400 });
    }
    const updated = await updateMemory(body.id, {
      fact: body.fact,
      category: body.category ? parseCategory(body.category) : undefined,
    });
    if (!updated.memory) {
      return NextResponse.json({ error: "Memory not found." }, { status: 404 });
    }
    return NextResponse.json(updated);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update memory." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const url = new URL(request.url);
    let target = url.searchParams.get("id") || url.searchParams.get("keyword") || "";
    if (!target) {
      const body = (await request.json().catch(() => ({}))) as { id?: string; keyword?: string };
      target = body.id || body.keyword || "";
    }
    if (!target) {
      return NextResponse.json(
        { error: "id or keyword is required." },
        { status: 400 }
      );
    }
    const removed = await deleteMemory(target);
    return NextResponse.json(removed);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete memory." },
      { status: 500 }
    );
  }
}
