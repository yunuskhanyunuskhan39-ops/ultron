import { getServerConfig } from "../env";
import type { UploadIdea, YouTubeComment, YouTubePayload, YouTubeStats } from "../types";

const DEMO_STATS: YouTubeStats = {
  channelId: "demo-channel",
  channelTitle: "Creator Studio (Demo)",
  handle: "@demo-channel",
  subscribers: 24800,
  totalViews: 1482900,
  videoCount: 86,
  avgViewsPerVideo: 17243,
  recentVideos: [
    {
      id: "demo-v1",
      title: "Building a Local Voice AI Assistant in One Weekend",
      publishedAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
      views: 31420,
      likes: 2140,
      comments: 148,
    },
    {
      id: "demo-v2",
      title: "5 Gemini Tool-Calling Workflows That Save Hours",
      publishedAt: new Date(Date.now() - 10 * 86_400_000).toISOString(),
      views: 19840,
      likes: 1290,
      comments: 92,
    },
    {
      id: "demo-v3",
      title: "Morning Routine: Automating Briefings & Calendar Notes",
      publishedAt: new Date(Date.now() - 18 * 86_400_000).toISOString(),
      views: 14210,
      likes: 880,
      comments: 61,
    },
  ],
  source: "demo",
  note: "Set YOUTUBE_API_KEY and YOUTUBE_CHANNEL_ID in .env.local for live channel data.",
};

const DEMO_COMMENTS: YouTubeComment[] = [
  {
    id: "demo-c1",
    author: "Rohan Verma",
    text: "Bhai voice latency kaise kam ki? ElevenLabs + Gemini setup par deep dive lao!",
    videoTitle: "Building a Local Voice AI Assistant in One Weekend",
    publishedAt: new Date(Date.now() - 14 * 3_600_000).toISOString(),
    likeCount: 24,
    source: "demo",
  },
  {
    id: "demo-c2",
    author: "Ananya Kapoor",
    text: "The tool calling breakdown was super clear. Can you share the Google Calendar OAuth steps next?",
    videoTitle: "5 Gemini Tool-Calling Workflows That Save Hours",
    publishedAt: new Date(Date.now() - 28 * 3_600_000).toISOString(),
    likeCount: 18,
    source: "demo",
  },
  {
    id: "demo-c3",
    author: "Dev Patel",
    text: "Loved the dark crimson HUD design — please open-source the animated core!",
    videoTitle: "Building a Local Voice AI Assistant in One Weekend",
    publishedAt: new Date(Date.now() - 52 * 3_600_000).toISOString(),
    likeCount: 31,
    source: "demo",
  },
];

export function buildUploadIdeas(
  topicHint?: string,
  stats?: YouTubeStats,
  comments?: YouTubeComment[],
  count = 4
): UploadIdea[] {
  const focus = topicHint?.trim();
  const topVideo = stats?.recentVideos?.[0]?.title;
  const topComment = comments?.[0]?.text;

  const base: UploadIdea[] = focus
    ? [
        {
          title: `${focus}: What Actually Works in 2027 (No Fluff)`,
          hook: `Open with a 15-second live result of ${focus} before breaking down the architecture.`,
          format: "Long-form",
          angle: "Real benchmark + step-by-step teardown for builders.",
        },
        {
          title: `60-Second ${focus} Setup That Beats Manual Workflows`,
          hook: "Show before/after split screen inside the first 2 seconds.",
          format: "Short",
          angle: "Fast high-retention demo driving traffic to the full tutorial.",
        },
        {
          title: `3 Mistakes Everyone Makes With ${focus}`,
          hook: "Call out the most expensive pitfall viewers hit in their first week.",
          format: "Deep Dive",
          angle: "Contrarian troubleshooting guide built for saves and comments.",
        },
        {
          title: `Live Build: Turning ${focus} Into a Daily Habit`,
          hook: "Start with the morning briefing screen running live on camera.",
          format: "Long-form",
          angle: "Authentic creator workflow showing real numbers and tradeoffs.",
        },
      ]
    : [
        {
          title: "Cutting Voice AI Latency Under 1 Second (Gemini + ElevenLabs)",
          hook: "Play a real-time stopwatch test comparing raw vs streaming audio output.",
          format: "Long-form",
          angle: topComment
            ? "Directly answers viewer comment demand for lower voice latency."
            : "Technical optimization video with clear before/after benchmarks.",
        },
        {
          title: "My AI Runs My Morning Briefing — Live Demo",
          hook: "Ask 'Hey Ultron, morning briefing' and let it pull calendar, YouTube & stocks.",
          format: "Short",
          angle: "High-curiosity demo hook showcasing the animated crimson core.",
        },
        {
          title: "Google Calendar + OAuth2 Refresh Tokens Explained in 8 Minutes",
          hook: "Show the exact 3 env vars that unlock persistent Vercel calendar tools.",
          format: "Deep Dive",
          angle: "Solves the #1 setup blocker viewers ask about in comments.",
        },
        {
          title: topVideo
            ? `Part 2: Upgrading "${topVideo.slice(0, 36)}..." With Long-Term Memory`
            : "Giving Your Voice Assistant Long-Term Memory That Never Forgets",
          hook: "Have the assistant recall a fact from last week unprompted.",
          format: "Long-form",
          angle: "Builds directly on your top-performing recent video.",
        },
      ];

  return base.slice(0, Math.max(1, Math.min(count, base.length)));
}

export async function getYouTubeStats(): Promise<YouTubeStats> {
  const { youtubeApiKey, youtubeChannelId } = getServerConfig();
  if (!youtubeApiKey || !youtubeChannelId) {
    return DEMO_STATS;
  }

  try {
    const channelUrl = new URL("https://www.googleapis.com/youtube/v3/channels");
    channelUrl.searchParams.set("part", "snippet,statistics,contentDetails");
    channelUrl.searchParams.set("id", youtubeChannelId);
    channelUrl.searchParams.set("key", youtubeApiKey);

    const channelRes = await fetch(channelUrl.toString(), { cache: "no-store" });
    if (!channelRes.ok) {
      throw new Error(`YouTube channels API returned ${channelRes.status}`);
    }

    const channelJson = (await channelRes.json()) as {
      items?: Array<{
        id: string;
        snippet: { title: string; customUrl?: string };
        statistics: {
          subscriberCount?: string;
          viewCount?: string;
          videoCount?: string;
        };
        contentDetails?: { relatedPlaylists?: { uploads?: string } };
      }>;
    };

    const item = channelJson.items?.[0];
    if (!item) {
      throw new Error("YouTube channel not found for YOUTUBE_CHANNEL_ID.");
    }

    const subscribers = Number(item.statistics.subscriberCount ?? 0);
    const totalViews = Number(item.statistics.viewCount ?? 0);
    const videoCount = Number(item.statistics.videoCount ?? 0);
    const uploadsPlaylistId = item.contentDetails?.relatedPlaylists?.uploads;

    let recentVideos: YouTubeStats["recentVideos"] = [];

    if (uploadsPlaylistId) {
      const playlistUrl = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
      playlistUrl.searchParams.set("part", "contentDetails,snippet");
      playlistUrl.searchParams.set("playlistId", uploadsPlaylistId);
      playlistUrl.searchParams.set("maxResults", "5");
      playlistUrl.searchParams.set("key", youtubeApiKey);

      const plRes = await fetch(playlistUrl.toString(), { cache: "no-store" });
      if (plRes.ok) {
        const plJson = (await plRes.json()) as {
          items?: Array<{
            contentDetails: { videoId: string };
            snippet: { title: string; publishedAt: string };
          }>;
        };
        const ids = (plJson.items ?? []).map((v) => v.contentDetails.videoId).filter(Boolean);

        if (ids.length > 0) {
          const videosUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
          videosUrl.searchParams.set("part", "snippet,statistics");
          videosUrl.searchParams.set("id", ids.join(","));
          videosUrl.searchParams.set("key", youtubeApiKey);

          const vRes = await fetch(videosUrl.toString(), { cache: "no-store" });
          if (vRes.ok) {
            const vJson = (await vRes.json()) as {
              items?: Array<{
                id: string;
                snippet: { title: string; publishedAt: string };
                statistics: {
                  viewCount?: string;
                  likeCount?: string;
                  commentCount?: string;
                };
              }>;
            };
            recentVideos = (vJson.items ?? []).map((v) => ({
              id: v.id,
              title: v.snippet.title,
              publishedAt: v.snippet.publishedAt,
              views: Number(v.statistics.viewCount ?? 0),
              likes: Number(v.statistics.likeCount ?? 0),
              comments: Number(v.statistics.commentCount ?? 0),
            }));
          }
        }
      }
    }

    return {
      channelId: item.id,
      channelTitle: item.snippet.title,
      handle: item.snippet.customUrl,
      subscribers,
      totalViews,
      videoCount,
      avgViewsPerVideo: videoCount > 0 ? Math.round(totalViews / videoCount) : 0,
      recentVideos,
      source: "live",
    };
  } catch (err) {
    return {
      ...DEMO_STATS,
      note: `Live YouTube fetch failed (${err instanceof Error ? err.message : "unknown error"}). Showing demo fallback.`,
    };
  }
}

export async function getYouTubeComments(maxResults = 6): Promise<YouTubeComment[]> {
  const { youtubeApiKey, youtubeChannelId } = getServerConfig();
  if (!youtubeApiKey || !youtubeChannelId) {
    return DEMO_COMMENTS.slice(0, maxResults);
  }

  try {
    const url = new URL("https://www.googleapis.com/youtube/v3/commentThreads");
    url.searchParams.set("part", "snippet");
    url.searchParams.set("allThreadsRelatedToChannelId", youtubeChannelId);
    url.searchParams.set("order", "time");
    url.searchParams.set("maxResults", String(Math.min(Math.max(maxResults, 1), 20)));
    url.searchParams.set("textFormat", "plainText");
    url.searchParams.set("key", youtubeApiKey);

    const res = await fetch(url.toString(), { cache: "no-store" });
    if (!res.ok) {
      throw new Error(`YouTube comments API returned ${res.status}`);
    }

    const data = (await res.json()) as {
      items?: Array<{
        id: string;
        snippet: {
          videoId?: string;
          topLevelComment: {
            snippet: {
              authorDisplayName: string;
              textDisplay: string;
              publishedAt: string;
              likeCount?: number;
            };
          };
        };
      }>;
    };

    const items = data.items ?? [];
    if (items.length === 0) return [];

    return items.map((item) => {
      const c = item.snippet.topLevelComment.snippet;
      return {
        id: item.id,
        author: c.authorDisplayName,
        text: c.textDisplay,
        videoTitle: item.snippet.videoId ? `Video ${item.snippet.videoId}` : "Channel Upload",
        publishedAt: c.publishedAt,
        likeCount: Number(c.likeCount ?? 0),
        source: "live",
      };
    });
  } catch {
    return DEMO_COMMENTS.slice(0, maxResults);
  }
}

export async function getYouTubeOverview(topicHint?: string): Promise<YouTubePayload> {
  const [stats, comments] = await Promise.all([
    getYouTubeStats(),
    getYouTubeComments(6),
  ]);
  const ideas = buildUploadIdeas(topicHint, stats, comments, 4);
  return {
    stats,
    comments,
    ideas,
    source: stats.source,
    fetchedAt: new Date().toISOString(),
  };
}
