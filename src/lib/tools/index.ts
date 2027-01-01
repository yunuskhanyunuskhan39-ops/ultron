import {
  addMemory,
  deleteMemory,
  searchMemories,
} from "../memoryStore";
import type { MemoryCategory, ToolCallTrace } from "../types";
import { createMeeting, listMeetings } from "./calendar";
import { getStockQuote } from "./stocks";
import {
  buildUploadIdeas,
  getYouTubeComments,
  getYouTubeStats,
} from "./youtube";

export interface GeminiFunctionDeclaration {
  name: string;
  description: string;
  parameters: {
    type: "OBJECT";
    properties: Record<
      string,
      {
        type: string;
        description: string;
        enum?: string[];
      }
    >;
    required?: string[];
  };
}

export const ULTRON_TOOL_DECLARATIONS: GeminiFunctionDeclaration[] = [
  {
    name: "get_youtube_stats",
    description:
      "Fetch the user's YouTube channel statistics including subscriber count, total views, video count, average views, and recent uploads.",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "get_youtube_comments",
    description:
      "Fetch the latest comments on the user's YouTube channel to monitor engagement and audience questions.",
    parameters: {
      type: "OBJECT",
      properties: {
        max_results: {
          type: "INTEGER",
          description: "Number of recent comments to return (1-20). Default 5.",
        },
      },
    },
  },
  {
    name: "generate_upload_ideas",
    description:
      "Generate actionable YouTube video upload ideas tailored to the channel's recent performance and viewer comments.",
    parameters: {
      type: "OBJECT",
      properties: {
        topic_hint: {
          type: "STRING",
          description: "Optional topic or keyword to focus video ideas on.",
        },
        count: {
          type: "INTEGER",
          description: "Number of upload ideas to generate (1-4). Default 4.",
        },
      },
    },
  },
  {
    name: "list_meetings",
    description:
      "List upcoming meetings from the user's Google Calendar.",
    parameters: {
      type: "OBJECT",
      properties: {
        days_ahead: {
          type: "INTEGER",
          description: "How many days ahead to look for meetings. Default 7.",
        },
      },
    },
  },
  {
    name: "create_meeting",
    description:
      "Create a new meeting on the user's Google Calendar.",
    parameters: {
      type: "OBJECT",
      properties: {
        title: {
          type: "STRING",
          description: "Meeting title or summary.",
        },
        start_iso: {
          type: "STRING",
          description: "Start date and time in ISO 8601 format (e.g. 2027-01-02T11:00:00+05:30).",
        },
        duration_minutes: {
          type: "INTEGER",
          description: "Meeting duration in minutes. Default 30.",
        },
        description: {
          type: "STRING",
          description: "Optional agenda or notes for the meeting.",
        },
        location: {
          type: "STRING",
          description: "Optional location or meeting link label.",
        },
      },
      required: ["title", "start_iso"],
    },
  },
  {
    name: "get_stock_quote",
    description:
      "Fetch a stock quote and short informational analysis for a ticker symbol (e.g. NVDA, AAPL, TSLA, RELIANCE.NS, TCS.NS). Always remind briefly that it is informational only, not financial advice.",
    parameters: {
      type: "OBJECT",
      properties: {
        symbol: {
          type: "STRING",
          description: "Stock ticker symbol (e.g. NVDA, AAPL, RELIANCE.NS).",
        },
      },
      required: ["symbol"],
    },
  },
  {
    name: "save_memory",
    description:
      "Save a durable personal fact, preference, goal, project detail, or routine about the user into long-term memory so it is remembered across future chats.",
    parameters: {
      type: "OBJECT",
      properties: {
        fact: {
          type: "STRING",
          description: "Clear, standalone fact about the user.",
        },
        category: {
          type: "STRING",
          description: "Category for organizing the memory.",
          enum: ["profile", "preference", "goal", "project", "routine", "note"],
        },
      },
      required: ["fact"],
    },
  },
  {
    name: "recall_memories",
    description:
      "Search or list facts stored in the user's long-term memory.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: {
          type: "STRING",
          description: "Optional search keyword to filter saved memories.",
        },
      },
    },
  },
  {
    name: "forget_memory",
    description:
      "Delete a fact from long-term memory by its id or matching keyword.",
    parameters: {
      type: "OBJECT",
      properties: {
        id_or_keyword: {
          type: "STRING",
          description: "Exact memory ID or keyword phrase to remove.",
        },
      },
      required: ["id_or_keyword"],
    },
  },
];

export interface ExecutedToolResult {
  output: Record<string, unknown>;
  trace: ToolCallTrace;
  memoryMutated?: boolean;
}

export async function executeTool(
  name: string,
  args: Record<string, unknown> = {}
): Promise<ExecutedToolResult> {
  const id = `${name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const timestamp = new Date().toISOString();

  try {
    switch (name) {
      case "get_youtube_stats": {
        const stats = await getYouTubeStats();
        return {
          output: stats as unknown as Record<string, unknown>,
          trace: {
            id,
            name,
            args,
            resultPreview: `${stats.channelTitle}: ${stats.subscribers.toLocaleString()} subs`,
            source: stats.source,
            ok: true,
            timestamp,
          },
        };
      }

      case "get_youtube_comments": {
        const maxResults = Number(args.max_results ?? 5);
        const comments = await getYouTubeComments(
          Number.isFinite(maxResults) ? maxResults : 5
        );
        const source = comments[0]?.source ?? "live";
        return {
          output: { comments, source },
          trace: {
            id,
            name,
            args,
            resultPreview: `${comments.length} recent comment(s)`,
            source,
            ok: true,
            timestamp,
          },
        };
      }

      case "generate_upload_ideas": {
        const topicHint =
          typeof args.topic_hint === "string" ? args.topic_hint : undefined;
        const count = Number(args.count ?? 4);
        const [stats, comments] = await Promise.all([
          getYouTubeStats(),
          getYouTubeComments(4),
        ]);
        const ideas = buildUploadIdeas(
          topicHint,
          stats,
          comments,
          Number.isFinite(count) ? count : 4
        );
        return {
          output: { ideas, basedOn: stats.channelTitle, source: stats.source },
          trace: {
            id,
            name,
            args,
            resultPreview: `${ideas.length} upload idea(s)`,
            source: stats.source,
            ok: true,
            timestamp,
          },
        };
      }

      case "list_meetings": {
        const daysAhead = Number(args.days_ahead ?? 7);
        const result = await listMeetings(
          Number.isFinite(daysAhead) ? daysAhead : 7
        );
        return {
          output: result as unknown as Record<string, unknown>,
          trace: {
            id,
            name,
            args,
            resultPreview: `${result.meetings.length} meeting(s)`,
            source: result.source,
            ok: true,
            timestamp,
          },
        };
      }

      case "create_meeting": {
        const title = String(args.title ?? "");
        const startIso = String(args.start_iso ?? "");
        const durationMinutes =
          args.duration_minutes != null ? Number(args.duration_minutes) : 30;
        const created = await createMeeting({
          title,
          startIso,
          durationMinutes,
          description:
            typeof args.description === "string" ? args.description : undefined,
          location:
            typeof args.location === "string" ? args.location : undefined,
        });
        return {
          output: created as unknown as Record<string, unknown>,
          trace: {
            id,
            name,
            args,
            resultPreview: `Scheduled "${created.meeting.title}"`,
            source: created.source,
            ok: true,
            timestamp,
          },
        };
      }

      case "get_stock_quote": {
        const symbol = String(args.symbol ?? "NVDA");
        const quote = await getStockQuote(symbol);
        return {
          output: quote as unknown as Record<string, unknown>,
          trace: {
            id,
            name,
            args,
            resultPreview: `${quote.symbol} ${quote.currency} ${quote.price.toFixed(2)}`,
            source: quote.source,
            ok: true,
            timestamp,
          },
        };
      }

      case "save_memory": {
        const fact = String(args.fact ?? "");
        const rawCat = String(args.category ?? "note") as MemoryCategory;
        const validCats: MemoryCategory[] = [
          "profile",
          "preference",
          "goal",
          "project",
          "routine",
          "note",
        ];
        const category = validCats.includes(rawCat) ? rawCat : "note";
        const saved = await addMemory(fact, category);
        return {
          output: {
            saved: saved.memory,
            deduplicated: saved.deduplicated,
            totalMemories: saved.memories.length,
          },
          trace: {
            id,
            name,
            args,
            resultPreview: saved.deduplicated
              ? "Already remembered"
              : `Saved to memory (${category})`,
            source: "local",
            ok: true,
            timestamp,
          },
          memoryMutated: true,
        };
      }

      case "recall_memories": {
        const query = typeof args.query === "string" ? args.query : undefined;
        const matches = await searchMemories(query);
        return {
          output: { count: matches.length, memories: matches },
          trace: {
            id,
            name,
            args,
            resultPreview: `${matches.length} memory item(s)`,
            source: "local",
            ok: true,
            timestamp,
          },
        };
      }

      case "forget_memory": {
        const idOrKeyword = String(args.id_or_keyword ?? "");
        const removed = await deleteMemory(idOrKeyword);
        return {
          output: {
            deletedCount: removed.deleted.length,
            deleted: removed.deleted,
          },
          trace: {
            id,
            name,
            args,
            resultPreview: `Removed ${removed.deleted.length} fact(s)`,
            source: "local",
            ok: true,
            timestamp,
          },
          memoryMutated: removed.deleted.length > 0,
        };
      }

      default:
        return {
          output: { error: `Unknown tool: ${name}` },
          trace: {
            id,
            name,
            args,
            resultPreview: `Unknown tool`,
            source: "local",
            ok: false,
            timestamp,
          },
        };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Tool execution failed";
    return {
      output: { error: message },
      trace: {
        id,
        name,
        args,
        resultPreview: message.slice(0, 72),
        source: "local",
        ok: false,
        timestamp,
      },
    };
  }
}
