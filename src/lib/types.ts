export type CoreState = "idle" | "listening" | "thinking" | "speaking" | "error";

export type MemoryCategory =
  | "profile"
  | "preference"
  | "goal"
  | "project"
  | "routine"
  | "note";

export interface MemoryFact {
  id: string;
  fact: string;
  category: MemoryCategory;
  createdAt: string;
  updatedAt: string;
}

export type MemoryBackend = "kv" | "local-file" | "tmp-file";

export interface ToolCallTrace {
  id: string;
  name: string;
  args: Record<string, unknown>;
  resultPreview: string;
  source: "live" | "demo" | "local";
  ok: boolean;
  timestamp: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  mode?: "live" | "demo";
  model?: string;
  toolCalls?: ToolCallTrace[];
}

export interface YouTubeStats {
  channelId: string;
  channelTitle: string;
  handle?: string;
  subscribers: number;
  totalViews: number;
  videoCount: number;
  avgViewsPerVideo: number;
  recentVideos: Array<{
    id: string;
    title: string;
    publishedAt: string;
    views: number;
    likes: number;
    comments: number;
  }>;
  source: "live" | "demo";
  note?: string;
}

export interface YouTubeComment {
  id: string;
  author: string;
  text: string;
  videoTitle: string;
  publishedAt: string;
  likeCount: number;
  source: "live" | "demo";
}

export interface UploadIdea {
  title: string;
  hook: string;
  format: "Long-form" | "Short" | "Deep Dive";
  angle: string;
}

export interface YouTubePayload {
  stats: YouTubeStats;
  comments: YouTubeComment[];
  ideas: UploadIdea[];
  source: "live" | "demo";
  fetchedAt: string;
}

export interface CalendarMeeting {
  id: string;
  title: string;
  start: string;
  end: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  source: "live" | "demo";
}

export interface StockQuote {
  symbol: string;
  name: string;
  currency: string;
  price: number;
  change: number;
  changePercent: number;
  dayHigh?: number;
  dayLow?: number;
  previousClose?: number;
  volume?: number;
  fiftyTwoWeekHigh?: number;
  fiftyTwoWeekLow?: number;
  marketState?: string;
  history: number[];
  analysis: string;
  disclaimer: string;
  source: "live" | "demo";
  fetchedAt: string;
}

export interface ServiceStatus {
  gemini: {
    configured: boolean;
    model: string;
    envVars: string[];
  };
  elevenlabs: {
    configured: boolean;
    hasKey: boolean;
    hasVoiceId: boolean;
    envVars: string[];
  };
  youtube: {
    configured: boolean;
    envVars: string[];
  };
  calendar: {
    configured: boolean;
    calendarId: string;
    envVars: string[];
  };
  stocks: {
    provider: "finnhub" | "yahoo-public";
    configured: boolean;
    envVars: string[];
  };
  memory: {
    backend: MemoryBackend;
    persistentOnVercel: boolean;
    factCount: number;
  };
  timezone: string;
}
