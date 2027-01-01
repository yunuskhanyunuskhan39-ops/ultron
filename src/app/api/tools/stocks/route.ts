import { connection, NextResponse } from "next/server";
import { getStockQuote } from "@/lib/tools/stocks";

export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const symbol = url.searchParams.get("symbol") || "NVDA";
  const quote = await getStockQuote(symbol);
  return NextResponse.json(quote, {
    headers: { "Cache-Control": "no-store" },
  });
}
