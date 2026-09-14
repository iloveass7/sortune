"use client";

import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export function LiquidVinyl({
  className,
  clipped = false,
}: {
  className?: string;
  clipped?: boolean;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <div
      className={cn(
        "relative aspect-square w-full max-w-[680px]",
        clipped && "max-w-none",
        className,
      )}
    >
      <motion.div
        data-testid="vinyl-disc"
        className="absolute inset-0 rounded-full border border-[var(--accent)]/45 bg-[conic-gradient(from_140deg,var(--vinyl-a)_0deg,var(--vinyl-b)_80deg,var(--vinyl-c)_170deg,var(--vinyl-a)_280deg,var(--vinyl-b)_360deg)] shadow-[0_36px_120px_rgba(29,185,84,0.34)]"
        // Kept spinning even under prefers-reduced-motion: this is ambient
        // background atmosphere (like a record actually spinning), not
        // content-bearing motion, so it never fully stops.
        animate={{ rotate: 360 }}
        transition={{
          duration: reduceMotion ? 40 : 18,
          ease: "linear",
          repeat: Infinity,
        }}
      >
        <div className="absolute inset-[2.5%] rounded-full bg-[repeating-radial-gradient(circle_at_center,transparent_0,transparent_7px,rgba(255,255,255,0.08)_8px,transparent_9px)] opacity-70" />
        <div className="absolute inset-[7%] rounded-full border border-white/10" />
        <div className="absolute inset-[15%] rounded-full border border-[var(--ring-line)]" />
        <div className="absolute left-1/2 top-0 h-full w-px origin-bottom rotate-45 bg-white/20" />
      </motion.div>

      <motion.div
        className="absolute inset-[-3%] rounded-full border border-[var(--accent)]/45"
        animate={reduceMotion ? undefined : { rotate: -360 }}
        transition={{
          duration: 12,
          ease: "linear",
          repeat: Infinity,
        }}
      />

      <div className="absolute left-1/2 top-1/2 grid size-[27%] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-[var(--line)] bg-[var(--canvas)] text-center shadow-[0_12px_40px_rgba(0,0,0,0.18)]">
        <div>
          <div className="mx-auto mb-2 flex h-8 items-end justify-center gap-1">
            {[12, 20, 28, 17].map((height, index) => (
              <span
                className="w-1 rounded-full bg-[var(--accent)]"
                style={{ height }}
                key={index}
              />
            ))}
          </div>
          <p className="font-mono text-[10px] uppercase text-[var(--muted)]">
            #1 now
          </p>
        </div>
      </div>
    </div>
  );
}
