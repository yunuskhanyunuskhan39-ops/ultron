"use client";

import React, { useEffect, useRef } from "react";
import { audioEngine } from "@/lib/audioEngine";
import type { CoreState } from "@/lib/types";

interface UltronCoreProps {
  state: CoreState;
  statusText: string;
  readoutText: string;
  onCoreClick: () => void;
}

const STATE_LABELS: Record<CoreState, string> = {
  idle: "STANDBY",
  listening: "LISTENING",
  thinking: "PROCESSING",
  speaking: "SPEAKING",
  error: "SIGNAL ERROR",
};

export function UltronCore({
  state,
  statusText,
  readoutText,
  onCoreClick,
}: UltronCoreProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<CoreState>(state);
  const smoothedAmpRef = useRef(0);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let time = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const draw = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width > 0 && height > 0) {
        const currentState = stateRef.current;
        const speed =
          currentState === "thinking"
            ? 2.6
            : currentState === "speaking"
            ? 2.0
            : currentState === "listening"
            ? 1.5
            : 0.65;
        time += 0.016 * speed;

        const targetAmp =
          currentState === "speaking"
            ? Math.max(0.28, audioEngine.getAmplitude())
            : currentState === "listening"
            ? 0.24 + Math.abs(Math.sin(time * 2.2)) * 0.22
            : currentState === "thinking"
            ? 0.16 + Math.sin(time * 3.1) * 0.08
            : 0.06 + Math.sin(time * 1.4) * 0.04;

        smoothedAmpRef.current += (targetAmp - smoothedAmpRef.current) * 0.18;
        const amp = smoothedAmpRef.current;

        const cx = width / 2;
        const cy = height / 2;
        const radius = Math.min(width, height) * 0.44;

        ctx.clearRect(0, 0, width, height);

        // Outer fine telemetry ring
        ctx.save();
        ctx.translate(cx, cy);
        ctx.strokeStyle =
          currentState === "error"
            ? "rgba(248, 113, 113, 0.35)"
            : `rgba(239, 68, 68, ${0.18 + amp * 0.28})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 1.02, 0, Math.PI * 2);
        ctx.stroke();

        // Outer segmented rotating arc
        ctx.save();
        ctx.rotate(time * 0.22);
        ctx.strokeStyle = `rgba(255, 92, 92, ${0.38 + amp * 0.45})`;
        ctx.lineWidth = 2.2;
        ctx.lineCap = "round";
        for (let i = 0; i < 4; i++) {
          const start = i * (Math.PI / 2) + 0.16;
          ctx.beginPath();
          ctx.arc(0, 0, radius * 0.94, start, start + Math.PI / 2 - 0.36);
          ctx.stroke();
        }
        ctx.restore();

        // Radial harmonic bars around core
        const barCount = 56;
        const innerBarRadius = radius * 0.72;
        for (let i = 0; i < barCount; i++) {
          const angle = (i / barCount) * Math.PI * 2 + time * 0.08;
          const wave =
            Math.sin(i * 0.55 + time * 3.8) * 0.5 +
            Math.cos(i * 0.28 - time * 2.4) * 0.5;
          const dynamicLen =
            currentState === "idle"
              ? 4 + Math.max(0, wave) * 6
              : currentState === "speaking"
              ? 8 + Math.abs(wave) * (16 + amp * 34)
              : currentState === "listening"
              ? 7 + Math.abs(wave) * (12 + amp * 22)
              : 6 + Math.abs(wave) * 14;

          const r1 = innerBarRadius;
          const r2 = innerBarRadius + dynamicLen;
          const alpha =
            currentState === "speaking"
              ? 0.45 + Math.abs(wave) * 0.5
              : 0.24 + Math.abs(wave) * 0.32;

          ctx.strokeStyle =
            i % 2 === 0
              ? `rgba(255, 78, 78, ${alpha})`
              : `rgba(185, 28, 34, ${alpha * 0.85})`;
          ctx.lineWidth = currentState === "speaking" ? 2.4 : 1.8;
          ctx.beginPath();
          ctx.moveTo(Math.cos(angle) * r1, Math.sin(angle) * r1);
          ctx.lineTo(Math.cos(angle) * r2, Math.sin(angle) * r2);
          ctx.stroke();
        }

        // Counter-rotating dashed iris ring
        ctx.save();
        ctx.rotate(-time * 0.48);
        ctx.setLineDash([12, 10, 4, 10]);
        ctx.strokeStyle = `rgba(255, 118, 118, ${0.32 + amp * 0.42})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.64, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Dark recessed aperture housing
        const housingRadius = radius * 0.55;
        const housingGrad = ctx.createRadialGradient(
          0,
          0,
          housingRadius * 0.1,
          0,
          0,
          housingRadius
        );
        housingGrad.addColorStop(0, "rgba(255, 58, 58, 0.28)");
        housingGrad.addColorStop(0.55, "rgba(42, 6, 10, 0.92)");
        housingGrad.addColorStop(1, "rgba(10, 4, 5, 0.98)");
        ctx.fillStyle = housingGrad;
        ctx.beginPath();
        ctx.arc(0, 0, housingRadius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(239, 68, 68, ${0.42 + amp * 0.45})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Pulsing core plasma orb
        const coreRadius = radius * (0.28 + amp * 0.14);
        const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, coreRadius * 2.15);
        halo.addColorStop(0, `rgba(255, 224, 218, ${0.85 + amp * 0.15})`);
        halo.addColorStop(0.24, `rgba(255, 62, 62, ${0.82 + amp * 0.16})`);
        halo.addColorStop(0.55, `rgba(175, 20, 28, ${0.34 + amp * 0.28})`);
        halo.addColorStop(1, "rgba(120, 12, 18, 0)");

        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, coreRadius * 2.15, 0, Math.PI * 2);
        ctx.fill();

        // Precision inner pupil arc
        ctx.save();
        ctx.rotate(time * (currentState === "thinking" ? 1.8 : 0.7));
        ctx.strokeStyle = `rgba(255, 232, 232, ${0.65 + amp * 0.3})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, coreRadius * 0.62, 0, Math.PI * 1.15);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, coreRadius * 0.62, Math.PI * 1.38, Math.PI * 1.84);
        ctx.stroke();
        ctx.restore();

        ctx.restore();
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <div className="core-wrap">
      <div
        id="ultron-core-trigger"
        className="core-stage"
        data-state={state}
        role="button"
        tabIndex={0}
        aria-label={
          state === "listening"
            ? "Stop listening"
            : state === "speaking"
            ? "Stop speaking"
            : "Activate voice command"
        }
        onClick={onCoreClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onCoreClick();
          }
        }}
      >
        <div
          className="core-aura"
          style={{
            transform:
              state === "speaking"
                ? "scale(1.14)"
                : state === "listening"
                ? "scale(1.08)"
                : "scale(1)",
          }}
        />
        <canvas ref={canvasRef} className="core-canvas" />
      </div>

      <div className="core-readout">
        <div className="core-state-label" data-state={state}>
          {statusText || STATE_LABELS[state]}
        </div>
        <p className="core-transcript" aria-live="polite">
          {readoutText}
        </p>
      </div>
    </div>
  );
}
