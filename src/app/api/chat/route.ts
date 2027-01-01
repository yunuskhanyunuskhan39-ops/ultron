import { NextResponse } from "next/server";
import { runUltronChat } from "@/lib/gemini";

interface ChatRequestBody {
  message?: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ChatRequestBody;
    const message = typeof body.message === "string" ? body.message.trim() : "";

    if (!message) {
      return NextResponse.json(
        { error: "Message text is required." },
        { status: 400 }
      );
    }

    if (message.length > 4000) {
      return NextResponse.json(
        { error: "Message is too long (max 4000 characters)." },
        { status: 400 }
      );
    }

    const history = Array.isArray(body.history)
      ? body.history.filter(
          (item): item is { role: "user" | "assistant"; content: string } =>
            Boolean(
              item &&
                (item.role === "user" || item.role === "assistant") &&
                typeof item.content === "string"
            )
        )
      : [];

    const result = await runUltronChat({ message, history });
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to process chat request.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
