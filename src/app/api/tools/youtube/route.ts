import { connection, NextResponse } from "next/server";
import { getYouTubeOverview } from "@/lib/tools/youtube";

export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const topic = url.searchParams.get("topic") || undefined;
  const payload = await getYouTubeOverview(topic);
  return NextResponse.json(payload, {
    headers: { "Cache-Control": "no-store" },
  });
}
