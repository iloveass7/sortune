"use client";

import { useEffect, useRef } from "react";

export function ShaderBackground({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let frame = 0;
    let raf = 0;
    let disposed = false;

    const render = () => {
      if (disposed) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const height = Math.max(1, Math.floor(canvas.clientHeight * dpr));

      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      ctx.clearRect(0, 0, width, height);
      // getPropertyValue can momentarily return "" before styles settle
      // (or if it's ever read before hydration finishes) — assigning ""
      // to fillStyle is silently ignored by canvas, leaving whatever the
      // context's previous fillStyle was (black, on a fresh context). That
      // produced a black/near-black canvas that then never repainted
      // correctly. Falling back to white here means a bad read draws one
      // wrong-but-visible frame instead of a permanently stuck black one.
      const canvasColor =
        getComputedStyle(document.documentElement).getPropertyValue("--canvas").trim() || "#ffffff";
      ctx.fillStyle = canvasColor;
      ctx.fillRect(0, 0, width, height);

      const time = frame * 0.006;
      const blobs = [
        [0.1, 0.22, 0.42, "rgba(29, 185, 84, 0.28)"],
        [0.78, 0.18, 0.34, "rgba(30, 215, 96, 0.18)"],
        [0.68, 0.72, 0.48, "rgba(145, 210, 189, 0.12)"],
      ] as const;

      for (const [x, y, radius, color] of blobs) {
        const px = (x + Math.sin(time + x * 6) * 0.035) * width;
        const py = (y + Math.cos(time + y * 6) * 0.04) * height;
        const gradient = ctx.createRadialGradient(
          px,
          py,
          0,
          px,
          py,
          radius * Math.min(width, height),
        );
        gradient.addColorStop(0, color);
        gradient.addColorStop(0.52, color.replace(/0\.\d+\)/, "0.06)"));
        gradient.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);
      }

      ctx.globalAlpha = 0.12;
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.lineWidth = 1 * dpr;
      for (let i = 0; i < 7; i += 1) {
        ctx.beginPath();
        const y = height * (0.18 + i * 0.13);
        ctx.moveTo(0, y);
        for (let x = 0; x <= width; x += 48 * dpr) {
          ctx.lineTo(
            x,
            y + Math.sin(x * 0.004 + time * 1.4 + i) * 18 * dpr,
          );
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      frame += 1;
      raf = window.requestAnimationFrame(render);
    };

    // This canvas repaints the page's own background color every frame, so
    // it must keep looping continuously (like the vinyl's spin) rather than
    // stopping under prefers-reduced-motion — otherwise whatever single
    // frame happened to render last (potentially before the theme/colors
    // had settled) stays frozen on screen indefinitely, including across
    // later theme toggles.
    render();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <canvas
      data-testid="shader-background"
      ref={canvasRef}
      className={className}
      style={{ display: "block", height: "100%", width: "100%" }}
    />
  );
}
