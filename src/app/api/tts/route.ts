import { NextResponse } from "next/server";
import { getServerConfig } from "@/lib/env";

interface TtsBody {
  text?: string;
}

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, "")
    .replace(/[#*_`>~]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1200);
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as TtsBody;
    const text = cleanTextForSpeech(typeof body.text === "string" ? body.text : "");

    if (!text) {
      return NextResponse.json({ error: "Text is required." }, { status: 400 });
    }

    const { elevenlabsKey, voiceId } = getServerConfig();
    if (!elevenlabsKey || !voiceId) {
      return NextResponse.json(
        {
          error: "ELEVENLABS_KEY or VOICE_ID is not configured.",
          fallback: true,
        },
        { status: 503 }
      );
    }

    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
      {
        method: "POST",
        headers: {
          "xi-api-key": elevenlabsKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text,
          model_id: process.env.ELEVENLABS_MODEL_ID?.trim() || "eleven_multilingual_v2",
          voice_settings: {
            stability: 0.48,
            similarity_boost: 0.78,
            style: 0.25,
            use_speaker_boost: true,
          },
        }),
        cache: "no-store",
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        {
          error: `ElevenLabs TTS failed (${res.status}): ${errText.slice(0, 140)}`,
          fallback: true,
        },
        { status: 502 }
      );
    }

    const audioBuffer = await res.arrayBuffer();
    return new Response(audioBuffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "TTS proxy failed.",
        fallback: true,
      },
      { status: 500 }
    );
  }
}
