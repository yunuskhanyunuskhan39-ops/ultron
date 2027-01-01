import { getServerConfig } from "../env";
import type { StockQuote } from "../types";

const DISCLAIMER = "Informational summary only — not financial advice.";

const FALLBACK_QUOTES: Record<string, Omit<StockQuote, "analysis" | "disclaimer" | "source" | "fetchedAt">> = {
  NVDA: {
    symbol: "NVDA",
    name: "NVIDIA Corporation",
    currency: "USD",
    price: 146.2,
    change: 3.15,
    changePercent: 2.2,
    dayHigh: 147.8,
    dayLow: 142.9,
    previousClose: 143.05,
    volume: 42850000,
    fiftyTwoWeekHigh: 158.4,
    fiftyTwoWeekLow: 92.1,
    marketState: "REGULAR",
    history: [134, 136.2, 135.4, 138.1, 139.8, 137.9, 141.2, 143.05, 144.6, 146.2],
  },
  AAPL: {
    symbol: "AAPL",
    name: "Apple Inc.",
    currency: "USD",
    price: 229.85,
    change: -0.95,
    changePercent: -0.41,
    dayHigh: 231.4,
    dayLow: 228.7,
    previousClose: 230.8,
    volume: 31200000,
    fiftyTwoWeekHigh: 242.5,
    fiftyTwoWeekLow: 194.3,
    marketState: "REGULAR",
    history: [224, 226.1, 228.5, 227.9, 230.1, 231.2, 230.4, 230.8, 229.9, 229.85],
  },
  TSLA: {
    symbol: "TSLA",
    name: "Tesla, Inc.",
    currency: "USD",
    price: 258.4,
    change: 6.8,
    changePercent: 2.7,
    dayHigh: 261.9,
    dayLow: 250.2,
    previousClose: 251.6,
    volume: 58400000,
    fiftyTwoWeekHigh: 298.0,
    fiftyTwoWeekLow: 171.2,
    marketState: "REGULAR",
    history: [241, 245, 243, 247.5, 250, 248.2, 253, 251.6, 255.1, 258.4],
  },
  "RELIANCE.NS": {
    symbol: "RELIANCE.NS",
    name: "Reliance Industries Ltd.",
    currency: "INR",
    price: 1284.5,
    change: 14.2,
    changePercent: 1.12,
    dayHigh: 1291.0,
    dayLow: 1269.4,
    previousClose: 1270.3,
    volume: 8940000,
    fiftyTwoWeekHigh: 1608.8,
    fiftyTwoWeekLow: 1217.0,
    marketState: "REGULAR",
    history: [1248, 1255, 1251, 1262, 1268, 1265, 1271, 1270.3, 1278, 1284.5],
  },
  "TCS.NS": {
    symbol: "TCS.NS",
    name: "Tata Consultancy Services",
    currency: "INR",
    price: 4126.0,
    change: -18.5,
    changePercent: -0.45,
    dayHigh: 4160.0,
    dayLow: 4112.0,
    previousClose: 4144.5,
    volume: 1940000,
    fiftyTwoWeekHigh: 4592.25,
    fiftyTwoWeekLow: 3591.5,
    marketState: "REGULAR",
    history: [4080, 4105, 4122, 4135, 4150, 4138, 4149, 4144.5, 4132, 4126],
  },
};

function normalizeSymbol(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9.\-^=]/g, "");
  if (!cleaned) return "NVDA";
  if (cleaned === "RELIANCE") return "RELIANCE.NS";
  if (cleaned === "TCS") return "TCS.NS";
  if (cleaned === "INFY") return "INFY.NS";
  if (cleaned === "HDFCBANK") return "HDFCBANK.NS";
  return cleaned;
}

function generateAnalysis(q: {
  symbol: string;
  price: number;
  changePercent: number;
  currency: string;
  fiftyTwoWeekHigh?: number;
  fiftyTwoWeekLow?: number;
  history: number[];
}): string {
  const direction = q.changePercent > 0.2 ? "up" : q.changePercent < -0.2 ? "down" : "flat";
  const pct = Math.abs(q.changePercent).toFixed(2);
  let rangeNote = "";

  if (q.fiftyTwoWeekHigh && q.fiftyTwoWeekLow && q.fiftyTwoWeekHigh > q.fiftyTwoWeekLow) {
    const pos = Math.round(
      ((q.price - q.fiftyTwoWeekLow) / (q.fiftyTwoWeekHigh - q.fiftyTwoWeekLow)) * 100
    );
    const clamped = Math.max(0, Math.min(100, pos));
    if (clamped >= 80) {
      rangeNote = ` Trading near the upper end of its 52-week range (${clamped}%), signaling strong momentum with narrower margin for error.`;
    } else if (clamped <= 25) {
      rangeNote = ` Sitting near the lower quartile of its 52-week range (${clamped}%), so watch support levels and upcoming catalysts closely.`;
    } else {
      rangeNote = ` Positioned mid-range (${clamped}%) within its 52-week band.`;
    }
  }

  let trendNote = "";
  if (q.history.length >= 4) {
    const first = q.history[0];
    const last = q.history[q.history.length - 1];
    if (first > 0) {
      const periodPct = ((last - first) / first) * 100;
      trendNote = ` Recent trend is ${periodPct >= 0 ? "+" : ""}${periodPct.toFixed(1)}% over the sampled window.`;
    }
  }

  const move =
    direction === "flat"
      ? `${q.symbol} is trading relatively flat (${pct}% move) at ${q.currency} ${q.price.toFixed(2)}.`
      : `${q.symbol} is ${direction} ${pct}% at ${q.currency} ${q.price.toFixed(2)}.`;

  return `${move}${rangeNote}${trendNote}`;
}

async function fetchFinnhub(symbol: string, apiKey: string): Promise<StockQuote | null> {
  const quoteUrl = `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(
    symbol
  )}&token=${encodeURIComponent(apiKey)}`;
  const res = await fetch(quoteUrl, { cache: "no-store" });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    c?: number;
    d?: number;
    dp?: number;
    h?: number;
    l?: number;
    pc?: number;
  };
  if (!data.c) return null;

  const base = {
    symbol,
    name: symbol,
    currency: symbol.endsWith(".NS") || symbol.endsWith(".BO") ? "INR" : "USD",
    price: Number(data.c),
    change: Number(data.d ?? 0),
    changePercent: Number(data.dp ?? 0),
    dayHigh: data.h ? Number(data.h) : undefined,
    dayLow: data.l ? Number(data.l) : undefined,
    previousClose: data.pc ? Number(data.pc) : undefined,
    history: data.pc ? [Number(data.pc), Number(data.c)] : [Number(data.c)],
  };

  return {
    ...base,
    analysis: generateAnalysis(base),
    disclaimer: DISCLAIMER,
    source: "live",
    fetchedAt: new Date().toISOString(),
  };
}

async function fetchYahooChart(symbol: string): Promise<StockQuote | null> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    symbol
  )}?range=1mo&interval=1d`;

  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; UltronAssistant/1.0)",
      Accept: "application/json",
    },
    cache: "no-store",
  });
  if (!res.ok) return null;

  const json = (await res.json()) as {
    chart?: {
      result?: Array<{
        meta?: {
          symbol?: string;
          longName?: string;
          shortName?: string;
          currency?: string;
          regularMarketPrice?: number;
          chartPreviousClose?: number;
          previousClose?: number;
          regularMarketDayHigh?: number;
          regularMarketDayLow?: number;
          regularMarketVolume?: number;
          fiftyTwoWeekHigh?: number;
          fiftyTwoWeekLow?: number;
        };
        indicators?: {
          quote?: Array<{ close?: Array<number | null> }>;
        };
      }>;
    };
  };

  const result = json.chart?.result?.[0];
  const meta = result?.meta;
  if (!meta || meta.regularMarketPrice == null) return null;

  const price = Number(meta.regularMarketPrice);
  const closes = (result.indicators?.quote?.[0]?.close ?? []).filter(
    (n): n is number => typeof n === "number" && Number.isFinite(n)
  );
  const prevClose =
    closes.length >= 2
      ? closes[closes.length - 2]
      : Number(meta.previousClose ?? meta.chartPreviousClose ?? price);
  const change = price - prevClose;
  const changePercent = prevClose > 0 ? (change / prevClose) * 100 : 0;

  const base = {
    symbol: meta.symbol || symbol,
    name: meta.longName || meta.shortName || symbol,
    currency: meta.currency || "USD",
    price,
    change,
    changePercent,
    dayHigh: meta.regularMarketDayHigh,
    dayLow: meta.regularMarketDayLow,
    previousClose: prevClose,
    volume: meta.regularMarketVolume,
    fiftyTwoWeekHigh: meta.fiftyTwoWeekHigh,
    fiftyTwoWeekLow: meta.fiftyTwoWeekLow,
    history: closes.length > 0 ? closes.slice(-20) : [prevClose, price],
  };

  return {
    ...base,
    analysis: generateAnalysis(base),
    disclaimer: DISCLAIMER,
    source: "live",
    fetchedAt: new Date().toISOString(),
  };
}

export async function getStockQuote(rawSymbol: string): Promise<StockQuote> {
  const symbol = normalizeSymbol(rawSymbol);
  const { finnhubApiKey } = getServerConfig();

  if (finnhubApiKey) {
    try {
      const live = await fetchFinnhub(symbol, finnhubApiKey);
      if (live) return live;
    } catch {
      // fall through to Yahoo chart
    }
  }

  try {
    const yahoo = await fetchYahooChart(symbol);
    if (yahoo) return yahoo;
  } catch {
    // fall through to demo snapshot
  }

  const fallback = FALLBACK_QUOTES[symbol] ?? {
    ...FALLBACK_QUOTES.NVDA,
    symbol,
    name: `${symbol} (Demo Snapshot)`,
  };

  return {
    ...fallback,
    analysis: `${generateAnalysis(fallback)} (Showing offline demo snapshot because live market feed was unreachable.)`,
    disclaimer: DISCLAIMER,
    source: "demo",
    fetchedAt: new Date().toISOString(),
  };
}
