import type { MemoryBackend, ServiceStatus } from "./types";

function readEnv(...names: string[]): string {
  for (const name of names) {
    const val = process.env[name]?.trim();
    if (val) return val;
  }
  return "";
}

export function getServerConfig() {
  const geminiKey = readEnv("GEMINI_KEY", "GEMINI_API_KEY");
  const geminiModel = readEnv("GEMINI_MODEL") || "gemini-2.5-flash";

  const elevenlabsKey = readEnv("ELEVENLABS_KEY", "ELEVENLABS_API_KEY");
  const voiceId = readEnv("VOICE_ID", "ELEVENLABS_VOICE_ID");

  const youtubeApiKey = readEnv("YOUTUBE_API_KEY");
  const youtubeChannelId = readEnv("YOUTUBE_CHANNEL_ID");

  const googleClientId = readEnv("GOOGLE_CLIENT_ID");
  const googleClientSecret = readEnv("GOOGLE_CLIENT_SECRET");
  const googleRefreshToken = readEnv("GOOGLE_REFRESH_TOKEN");
  const googleCalendarId = readEnv("GOOGLE_CALENDAR_ID") || "primary";

  const finnhubApiKey = readEnv("FINNHUB_API_KEY");

  const kvUrl = readEnv("KV_REST_API_URL", "UPSTASH_REDIS_REST_URL");
  const kvToken = readEnv("KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_TOKEN");

  const timezone = readEnv("USER_TIMEZONE") || "Asia/Kolkata";
  const isVercel = Boolean(process.env.VERCEL);

  const memoryBackend: MemoryBackend =
    kvUrl && kvToken ? "kv" : isVercel ? "tmp-file" : "local-file";

  return {
    geminiKey,
    geminiModel,
    elevenlabsKey,
    voiceId,
    youtubeApiKey,
    youtubeChannelId,
    googleClientId,
    googleClientSecret,
    googleRefreshToken,
    googleCalendarId,
    finnhubApiKey,
    kvUrl,
    kvToken,
    timezone,
    isVercel,
    memoryBackend,
  };
}

export function getServiceStatus(factCount: number): ServiceStatus {
  const cfg = getServerConfig();
  const hasCalendar = Boolean(
    cfg.googleClientId && cfg.googleClientSecret && cfg.googleRefreshToken
  );

  return {
    gemini: {
      configured: Boolean(cfg.geminiKey),
      model: cfg.geminiModel,
      envVars: ["GEMINI_KEY", "GEMINI_MODEL"],
    },
    elevenlabs: {
      configured: Boolean(cfg.elevenlabsKey && cfg.voiceId),
      hasKey: Boolean(cfg.elevenlabsKey),
      hasVoiceId: Boolean(cfg.voiceId),
      envVars: ["ELEVENLABS_KEY", "VOICE_ID"],
    },
    youtube: {
      configured: Boolean(cfg.youtubeApiKey && cfg.youtubeChannelId),
      envVars: ["YOUTUBE_API_KEY", "YOUTUBE_CHANNEL_ID"],
    },
    calendar: {
      configured: hasCalendar,
      calendarId: cfg.googleCalendarId,
      envVars: [
        "GOOGLE_CLIENT_ID",
        "GOOGLE_CLIENT_SECRET",
        "GOOGLE_REFRESH_TOKEN",
        "GOOGLE_CALENDAR_ID",
      ],
    },
    stocks: {
      provider: cfg.finnhubApiKey ? "finnhub" : "yahoo-public",
      configured: true,
      envVars: ["FINNHUB_API_KEY (optional)"],
    },
    memory: {
      backend: cfg.memoryBackend,
      persistentOnVercel: cfg.memoryBackend === "kv",
      factCount,
    },
    timezone: cfg.timezone,
  };
}
