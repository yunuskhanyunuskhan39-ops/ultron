import { getServerConfig } from "./env";
import { formatMemoriesForPrompt, getMemories } from "./memoryStore";
import { executeTool, ULTRON_TOOL_DECLARATIONS } from "./tools";
import type { MemoryFact, ToolCallTrace } from "./types";

interface GeminiPart {
  text?: string;
  functionCall?: {
    name: string;
    args?: Record<string, unknown>;
  };
  functionResponse?: {
    name: string;
    response: Record<string, unknown>;
  };
}

interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}

export interface ChatTurnInput {
  message: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
}

export interface ChatTurnResult {
  reply: string;
  toolCalls: ToolCallTrace[];
  memories: MemoryFact[];
  mode: "live" | "demo";
  model: string;
}

function buildSystemPrompt(memories: MemoryFact[], timezone: string): string {
  const nowStr = new Date().toLocaleString("en-IN", {
    timeZone: timezone,
    dateStyle: "full",
    timeStyle: "short",
  });

  return [
    "You are ULTRON, a razor-sharp, composed, loyal personal voice AI assistant.",
    "Speak clearly, concisely, and naturally so your reply sounds great read aloud (avoid bulky markdown tables or excessive symbols).",
    "Match the user's language (English or Hinglish).",
    "Always consult your available tools when the user asks about YouTube stats/comments/ideas, calendar meetings, stock quotes, or personal memory.",
    "When the user shares a lasting personal fact, preference, name, goal, channel handle, stock watchlist, or routine, proactively call save_memory.",
    "Whenever you discuss a stock quote, briefly note it is informational only and not financial advice.",
    `Current local date/time (${timezone}): ${nowStr}`,
    "",
    "LONG-TERM MEMORY ABOUT THE USER:",
    formatMemoriesForPrompt(memories),
  ].join("\n");
}

function detectStockSymbol(text: string): string {
  const upper = text.toUpperCase();
  const known = ["NVDA", "AAPL", "TSLA", "MSFT", "GOOGL", "AMZN", "META", "RELIANCE.NS", "RELIANCE", "TCS.NS", "TCS", "INFY", "HDFCBANK", "BTC-USD"];
  for (const sym of known) {
    if (new RegExp(`\\b${sym.replace(".", "\\.")}\\b`).test(upper)) {
      return sym;
    }
  }
  const dollarMatch = upper.match(/\$([A-Z]{1,6}(?:\.[A-Z]{1,2})?)/);
  if (dollarMatch) return dollarMatch[1];
  return "NVDA";
}

async function runDemoBrain(
  message: string,
  memories: MemoryFact[]
): Promise<ChatTurnResult> {
  const lower = message.toLowerCase();
  const toolCalls: ToolCallTrace[] = [];
  const replyParts: string[] = [];

  // Remember facts
  const rememberMatch =
    message.match(/remember\s+(?:that\s+)?(.+)/i) ||
    message.match(/yaad\s+rakh(?:na|o)?\s+(?:ki\s+)?(.+)/i) ||
    message.match(/my name is\s+([^.,!?]+)/i);

  if (rememberMatch) {
    const factText = message.match(/my name is/i)
      ? `User's name is ${rememberMatch[1].trim()}.`
      : rememberMatch[1].trim();
    const res = await executeTool("save_memory", {
      fact: factText,
      category: /name/i.test(factText) ? "profile" : "note",
    });
    toolCalls.push(res.trace);
    replyParts.push(`Understood. Stored in long-term memory: "${factText}".`);
  }

  // Morning briefing combines multiple tools
  const isBriefing =
    /briefing|good morning|subah|overview|status report/i.test(lower);

  if (isBriefing) {
    const [yt, mtgs, stk] = await Promise.all([
      executeTool("get_youtube_stats", {}),
      executeTool("list_meetings", { days_ahead: 2 }),
      executeTool("get_stock_quote", { symbol: detectStockSymbol(message) }),
    ]);
    toolCalls.push(yt.trace, mtgs.trace, stk.trace);

    const ytData = yt.output as {
      channelTitle: string;
      subscribers: number;
      totalViews: number;
      source: string;
    };
    const mtgList = (mtgs.output.meetings as Array<{ title: string; start: string }>) ?? [];
    const stkData = stk.output as {
      symbol: string;
      currency: string;
      price: number;
      changePercent: number;
    };

    const nextMtg = mtgList[0]
      ? `Next meeting: ${mtgList[0].title} at ${new Date(mtgList[0].start).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}.`
      : "No upcoming meetings in the next 48 hours.";

    replyParts.push(
      `Good morning. Here is your Ultron briefing: ${ytData.channelTitle} is at ${ytData.subscribers.toLocaleString()} subscribers and ${ytData.totalViews.toLocaleString()} views (${ytData.source}). ${nextMtg} ${stkData.symbol} is trading at ${stkData.currency} ${stkData.price.toFixed(2)} (${stkData.changePercent >= 0 ? "+" : ""}${stkData.changePercent.toFixed(2)}%, info only — not financial advice). I also have ${memories.length} long-term memory facts loaded.`
    );
  } else {
    if (/youtube|channel|subscriber|views|stats/i.test(lower)) {
      const yt = await executeTool("get_youtube_stats", {});
      toolCalls.push(yt.trace);
      const d = yt.output as {
        channelTitle: string;
        subscribers: number;
        totalViews: number;
        videoCount: number;
        source: string;
      };
      replyParts.push(
        `${d.channelTitle} (${d.source}) has ${d.subscribers.toLocaleString()} subscribers, ${d.totalViews.toLocaleString()} total views across ${d.videoCount} videos.`
      );
    }

    if (/comment/i.test(lower)) {
      const c = await executeTool("get_youtube_comments", { max_results: 3 });
      toolCalls.push(c.trace);
      const list = (c.output.comments as Array<{ author: string; text: string }>) ?? [];
      if (list.length === 0) {
        replyParts.push("No recent YouTube comments found.");
      } else {
        const snippet = list
          .slice(0, 2)
          .map((item) => `${item.author}: "${item.text}"`)
          .join(" | ");
        replyParts.push(`Latest comments — ${snippet}`);
      }
    }

    if (/idea|upload|video topic|content/i.test(lower)) {
      const ideas = await executeTool("generate_upload_ideas", { count: 3 });
      toolCalls.push(ideas.trace);
      const list = (ideas.output.ideas as Array<{ title: string }>) ?? [];
      replyParts.push(
        `Top upload ideas: ${list.map((i, idx) => `${idx + 1}. ${i.title}`).join(" ")}`
      );
    }

    if (/schedule|book|create meeting|add meeting/i.test(lower)) {
      const tomorrow = new Date(Date.now() + 86_400_000);
      tomorrow.setHours(11, 0, 0, 0);
      const cleanTitle =
        message
          .replace(/.*?(schedule|book|create meeting|add meeting)\s*(called|named|for|a|an)?\s*/i, "")
          .trim()
          .slice(0, 60) || "Ultron Strategy Sync";
      const created = await executeTool("create_meeting", {
        title: cleanTitle,
        start_iso: tomorrow.toISOString(),
        duration_minutes: 30,
        description: "Scheduled via Ultron voice console.",
      });
      toolCalls.push(created.trace);
      const m = created.output.meeting as { title: string; start: string };
      replyParts.push(
        `Meeting scheduled: "${m.title}" for ${new Date(m.start).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}.`
      );
    } else if (/meeting|calendar|today|agenda/i.test(lower)) {
      const mtgs = await executeTool("list_meetings", { days_ahead: 7 });
      toolCalls.push(mtgs.trace);
      const list = (mtgs.output.meetings as Array<{ title: string; start: string }>) ?? [];
      if (list.length === 0) {
        replyParts.push("Your calendar is clear for the next 7 days.");
      } else {
        const preview = list
          .slice(0, 3)
          .map(
            (m) =>
              `${m.title} (${new Date(m.start).toLocaleString("en-IN", { weekday: "short", hour: "2-digit", minute: "2-digit" })})`
          )
          .join(", ");
        replyParts.push(`Upcoming meetings: ${preview}.`);
      }
    }

    if (/stock|price|quote|share|ticker|nvda|aapl|tsla|reliance|tcs|market/i.test(lower)) {
      const symbol = detectStockSymbol(message);
      const stk = await executeTool("get_stock_quote", { symbol });
      toolCalls.push(stk.trace);
      const d = stk.output as {
        analysis: string;
        source: string;
      };
      replyParts.push(`${d.analysis} Informational only, not financial advice.`);
    }

    if (/what do you know|memory|remember about me|my facts/i.test(lower)) {
      const rec = await executeTool("recall_memories", {});
      toolCalls.push(rec.trace);
      const list = (rec.output.memories as MemoryFact[]) ?? [];
      replyParts.push(
        list.length > 0
          ? `I currently hold ${list.length} facts about you. Top note: "${list[0].fact}"`
          : "My long-term memory vault is currently empty."
      );
    }
  }

  if (replyParts.length === 0) {
    replyParts.push(
      `Ultron online in Demo Brain mode — add GEMINI_KEY to unlock full Gemini tool-calling conversations. Right now you can ask for YouTube stats, latest comments, upload ideas, meetings, stock quotes, morning briefing, or say "remember that ..." to test long-term memory.`
    );
  }

  const latest = await getMemories();
  return {
    reply: replyParts.join(" "),
    toolCalls,
    memories: latest.memories,
    mode: "demo",
    model: "demo-router",
  };
}

export async function runUltronChat(input: ChatTurnInput): Promise<ChatTurnResult> {
  const cfg = getServerConfig();
  const initialMemory = await getMemories();

  if (!cfg.geminiKey) {
    return runDemoBrain(input.message, initialMemory.memories);
  }

  const systemInstruction = buildSystemPrompt(initialMemory.memories, cfg.timezone);
  const contents: GeminiContent[] = [];

  for (const h of (input.history ?? []).slice(-10)) {
    contents.push({
      role: h.role === "assistant" ? "model" : "user",
      parts: [{ text: h.content }],
    });
  }

  contents.push({
    role: "user",
    parts: [{ text: input.message }],
  });

  const toolCalls: ToolCallTrace[] = [];
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    cfg.geminiModel
  )}:generateContent`;

  let finalReply = "";

  for (let round = 0; round < 5; round++) {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": cfg.geminiKey,
      },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: systemInstruction }],
        },
        contents,
        tools: [{ function_declarations: ULTRON_TOOL_DECLARATIONS }],
        generationConfig: {
          temperature: 0.55,
          maxOutputTokens: 700,
        },
      }),
      cache: "no-store",
    });

    if (!res.ok) {
      const errBody = await res.text();
      const isInvalidKey =
        res.status === 401 ||
        res.status === 403 ||
        (res.status === 400 && /API_KEY_INVALID|API key not valid/i.test(errBody));
      if (isInvalidKey && round === 0) {
        const fallback = await runDemoBrain(input.message, initialMemory.memories);
        return {
          ...fallback,
          reply: `${fallback.reply}\n\n(Note: Gemini returned "API key not valid", so I switched to Demo Router. Add a valid GEMINI_KEY in .env.local for live Gemini responses.)`,
        };
      }
      throw new Error(`Gemini API error (${res.status}): ${errBody.slice(0, 220)}`);
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: {
          role?: "model";
          parts?: GeminiPart[];
        };
      }>;
    };

    const candidateContent = data.candidates?.[0]?.content;
    const parts = candidateContent?.parts ?? [];
    const calls = parts.filter((p) => p.functionCall?.name);

    if (calls.length === 0) {
      finalReply = parts
        .map((p) => p.text ?? "")
        .join("")
        .trim();
      break;
    }

    // Preserve the model's functionCall turn verbatim
    contents.push({
      role: "model",
      parts,
    });

    // Execute every requested tool and send functionResponse back
    const responseParts: GeminiPart[] = [];
    for (const part of calls) {
      const fn = part.functionCall!;
      const executed = await executeTool(fn.name, fn.args ?? {});
      toolCalls.push(executed.trace);
      responseParts.push({
        functionResponse: {
          name: fn.name,
          response: executed.output,
        },
      });
    }

    contents.push({
      role: "user",
      parts: responseParts,
    });
  }

  if (!finalReply) {
    finalReply = "Action complete. Check the telemetry rail for details.";
  }

  const latestMemory = await getMemories();
  return {
    reply: finalReply,
    toolCalls,
    memories: latestMemory.memories,
    mode: "live",
    model: cfg.geminiModel,
  };
}
