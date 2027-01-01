import crypto from "node:crypto";
import { getServerConfig } from "../env";
import { addDemoMeeting, getDemoMeetings } from "../memoryStore";
import type { CalendarMeeting } from "../types";

async function getGoogleAccessToken(): Promise<string> {
  const { googleClientId, googleClientSecret, googleRefreshToken } = getServerConfig();
  if (!googleClientId || !googleClientSecret || !googleRefreshToken) {
    throw new Error("Google Calendar OAuth credentials are not configured.");
  }

  const body = new URLSearchParams({
    client_id: googleClientId,
    client_secret: googleClientSecret,
    refresh_token: googleRefreshToken,
    grant_type: "refresh_token",
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google OAuth token refresh failed (${res.status}): ${errText.slice(0, 140)}`);
  }

  const json = (await res.json()) as { access_token?: string };
  if (!json.access_token) {
    throw new Error("Google OAuth response did not include access_token.");
  }
  return json.access_token;
}

export async function listMeetings(daysAhead = 7): Promise<{
  meetings: CalendarMeeting[];
  source: "live" | "demo";
  note?: string;
}> {
  const cfg = getServerConfig();
  const hasOAuth = Boolean(
    cfg.googleClientId && cfg.googleClientSecret && cfg.googleRefreshToken
  );

  if (!hasOAuth) {
    const all = await getDemoMeetings();
    return {
      meetings: all,
      source: "demo",
      note: "Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REFRESH_TOKEN for live Google Calendar sync.",
    };
  }

  try {
    const token = await getGoogleAccessToken();
    const now = new Date();
    const maxDate = new Date(now.getTime() + Math.max(1, Math.min(daysAhead, 60)) * 86_400_000);

    const url = new URL(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
        cfg.googleCalendarId
      )}/events`
    );
    url.searchParams.set("singleEvents", "true");
    url.searchParams.set("orderBy", "startTime");
    url.searchParams.set("timeMin", now.toISOString());
    url.searchParams.set("timeMax", maxDate.toISOString());
    url.searchParams.set("maxResults", "20");

    const res = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`Calendar API returned ${res.status}`);
    }

    const data = (await res.json()) as {
      items?: Array<{
        id: string;
        summary?: string;
        description?: string;
        location?: string;
        htmlLink?: string;
        start?: { dateTime?: string; date?: string };
        end?: { dateTime?: string; date?: string };
      }>;
    };

    const meetings: CalendarMeeting[] = (data.items ?? []).map((ev) => ({
      id: ev.id,
      title: ev.summary || "Untitled Meeting",
      start: ev.start?.dateTime || ev.start?.date || now.toISOString(),
      end: ev.end?.dateTime || ev.end?.date || ev.start?.dateTime || now.toISOString(),
      description: ev.description,
      location: ev.location,
      htmlLink: ev.htmlLink,
      source: "live",
    }));

    return { meetings, source: "live" };
  } catch (err) {
    const fallback = await getDemoMeetings();
    return {
      meetings: fallback,
      source: "demo",
      note: `Live Google Calendar failed (${err instanceof Error ? err.message : "unknown"}). Showing local fallback.`,
    };
  }
}

export async function createMeeting(input: {
  title: string;
  startIso: string;
  durationMinutes?: number;
  description?: string;
  location?: string;
}): Promise<{
  meeting: CalendarMeeting;
  source: "live" | "demo";
  note?: string;
}> {
  const title = input.title.trim();
  if (!title) {
    throw new Error("Meeting title is required.");
  }

  const parsedStart = new Date(input.startIso);
  if (Number.isNaN(parsedStart.getTime())) {
    throw new Error("Invalid meeting start date/time. Use ISO 8601 format.");
  }

  const durationMinutes = Math.max(10, Math.min(Number(input.durationMinutes ?? 30), 480));
  const parsedEnd = new Date(parsedStart.getTime() + durationMinutes * 60_000);

  const cfg = getServerConfig();
  const hasOAuth = Boolean(
    cfg.googleClientId && cfg.googleClientSecret && cfg.googleRefreshToken
  );

  if (!hasOAuth) {
    const demoMeeting: CalendarMeeting = {
      id: `demo-${crypto.randomUUID().slice(0, 8)}`,
      title,
      start: parsedStart.toISOString(),
      end: parsedEnd.toISOString(),
      description: input.description?.trim() || undefined,
      location: input.location?.trim() || undefined,
      source: "demo",
    };
    await addDemoMeeting(demoMeeting);
    return {
      meeting: demoMeeting,
      source: "demo",
      note: "Saved to local demo calendar. Add Google Calendar OAuth env vars for real calendar invites.",
    };
  }

  try {
    const token = await getGoogleAccessToken();
    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      cfg.googleCalendarId
    )}/events`;

    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        summary: title,
        description: input.description?.trim() || undefined,
        location: input.location?.trim() || undefined,
        start: {
          dateTime: parsedStart.toISOString(),
          timeZone: cfg.timezone,
        },
        end: {
          dateTime: parsedEnd.toISOString(),
          timeZone: cfg.timezone,
        },
      }),
      cache: "no-store",
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Calendar create failed (${res.status}): ${text.slice(0, 140)}`);
    }

    const ev = (await res.json()) as {
      id: string;
      summary?: string;
      description?: string;
      location?: string;
      htmlLink?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    };

    return {
      meeting: {
        id: ev.id,
        title: ev.summary || title,
        start: ev.start?.dateTime || parsedStart.toISOString(),
        end: ev.end?.dateTime || parsedEnd.toISOString(),
        description: ev.description,
        location: ev.location,
        htmlLink: ev.htmlLink,
        source: "live",
      },
      source: "live",
    };
  } catch (err) {
    const fallbackMeeting: CalendarMeeting = {
      id: `demo-${crypto.randomUUID().slice(0, 8)}`,
      title,
      start: parsedStart.toISOString(),
      end: parsedEnd.toISOString(),
      description: input.description?.trim() || undefined,
      location: input.location?.trim() || undefined,
      source: "demo",
    };
    await addDemoMeeting(fallbackMeeting);
    return {
      meeting: fallbackMeeting,
      source: "demo",
      note: `Google Calendar write failed (${err instanceof Error ? err.message : "unknown"}). Saved locally instead.`,
    };
  }
}
