import { connection, NextResponse } from "next/server";
import { createMeeting, listMeetings } from "@/lib/tools/calendar";

export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const days = Number(url.searchParams.get("days") || "14");
  const data = await listMeetings(Number.isFinite(days) ? days : 14);
  return NextResponse.json(data, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      title?: string;
      startIso?: string;
      durationMinutes?: number;
      description?: string;
      location?: string;
    };
    const result = await createMeeting({
      title: String(body.title ?? ""),
      startIso: String(body.startIso ?? ""),
      durationMinutes: body.durationMinutes,
      description: body.description,
      location: body.location,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create meeting." },
      { status: 400 }
    );
  }
}
