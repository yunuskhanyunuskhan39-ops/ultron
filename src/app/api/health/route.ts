import { connection, NextResponse } from "next/server";
import { getServiceStatus } from "@/lib/env";
import { getMemories } from "@/lib/memoryStore";

export async function GET() {
  await connection();
  const { memories } = await getMemories();
  const status = getServiceStatus(memories.length);
  return NextResponse.json(status, {
    headers: { "Cache-Control": "no-store" },
  });
}
