"use client";

export type SpeechEngineMode = "elevenlabs" | "browser" | "muted";

class UltronAudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private dataArray: Uint8Array<ArrayBuffer> | null = null;
  private currentSource: AudioBufferSourceNode | null = null;
  private active = false;
  private usingBrowserSynth = false;
  private synthPhase = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playWakeChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = "sine";
    osc2.type = "triangle";
    osc1.frequency.setValueAtTime(392, now);
    osc1.frequency.exponentialRampToValueAtTime(587.33, now + 0.14);
    osc2.frequency.setValueAtTime(196, now);
    osc2.frequency.exponentialRampToValueAtTime(293.66, now + 0.16);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.09, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.3);
    osc2.stop(now + 0.3);
  }

  getAmplitude(): number {
    if (!this.active) return 0;

    if (this.analyser && this.dataArray && !this.usingBrowserSynth) {
      this.analyser.getByteFrequencyData(this.dataArray);
      let sum = 0;
      const len = Math.min(40, this.dataArray.length);
      for (let i = 0; i < len; i++) {
        sum += this.dataArray[i];
      }
      const avg = sum / (len * 255);
      return Math.min(1, avg * 2.4);
    }

    // Smooth organic modulation for browser SpeechSynthesis fallback
    this.synthPhase += 0.24;
    const base = 0.42 + Math.sin(this.synthPhase * 1.4) * 0.24;
    const jitter = Math.abs(Math.sin(this.synthPhase * 3.1)) * 0.28;
    return Math.min(1, base + jitter);
  }

  stop() {
    this.active = false;
    this.usingBrowserSynth = false;
    if (this.currentSource) {
      try {
        this.currentSource.stop();
        this.currentSource.disconnect();
      } catch {
        // already stopped
      }
      this.currentSource = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  async speak(
    text: string,
    options?: { muted?: boolean; preferElevenLabs?: boolean }
  ): Promise<SpeechEngineMode> {
    this.stop();
    if (options?.muted || !text.trim()) {
      return "muted";
    }

    const tryElevenLabs = options?.preferElevenLabs !== false;
    if (tryElevenLabs) {
      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });

        if (res.ok && res.headers.get("content-type")?.includes("audio")) {
          const arrayBuffer = await res.arrayBuffer();
          const ctx = this.ensureContext();
          if (ctx) {
            const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
            const source = ctx.createBufferSource();
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            analyser.smoothingTimeConstant = 0.78;

            source.buffer = decoded;
            source.connect(analyser);
            analyser.connect(ctx.destination);

            this.analyser = analyser;
            this.dataArray = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
            this.currentSource = source;
            this.usingBrowserSynth = false;
            this.active = true;

            await new Promise<void>((resolve) => {
              source.onended = () => {
                if (this.currentSource === source) {
                  this.currentSource = null;
                  this.active = false;
                }
                resolve();
              };
              source.start(0);
            });
            return "elevenlabs";
          }
        }
      } catch {
        // Fall through seamlessly to browser SpeechSynthesis
      }
    }

    // Browser Web Speech Synthesis fallback
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      this.usingBrowserSynth = true;
      this.active = true;
      await new Promise<void>((resolve) => {
        try {
          const clean = text
            .replace(/```[\s\S]*?```/g, "")
            .replace(/[#*_`>~]/g, "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 800);
          const utter = new SpeechSynthesisUtterance(clean);
          const voices = window.speechSynthesis.getVoices();
          const preferred =
            voices.find((v) => /en-(in|us|gb)/i.test(v.lang) && /daniel|david|rishi|google uk english male|alex/i.test(v.name)) ||
            voices.find((v) => /en-/i.test(v.lang));
          if (preferred) utter.voice = preferred;
          utter.rate = 1.02;
          utter.pitch = 0.88;
          utter.onend = () => {
            this.active = false;
            this.usingBrowserSynth = false;
            resolve();
          };
          utter.onerror = () => {
            this.active = false;
            this.usingBrowserSynth = false;
            resolve();
          };
          window.speechSynthesis.speak(utter);
        } catch {
          this.active = false;
          this.usingBrowserSynth = false;
          resolve();
        }
      });
      return "browser";
    }

    this.active = false;
    return "muted";
  }
}

export const audioEngine = new UltronAudioEngine();
