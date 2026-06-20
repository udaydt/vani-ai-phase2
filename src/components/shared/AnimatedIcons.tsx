import { motion, type TargetAndTransition } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type Preset = "ring" | "pop" | "float" | "spin" | "bounce" | "tilt";

/**
 * Hover-triggered micro-animations. Icons sit perfectly still at rest
 * (no constant looping / shaking) and play their motion once when the
 * tile is hovered — calm by default, delightful on interaction.
 */
const presets: Record<Preset, TargetAndTransition> = {
  ring: {
    rotate: [0, -12, 10, -8, 6, 0],
    transition: { duration: 0.9, ease: "easeInOut" },
  },
  pop: {
    scale: [1, 1.18, 1],
    transition: { duration: 0.45, ease: "easeInOut" },
  },
  float: {
    y: [0, -5, 0],
    transition: { duration: 0.8, ease: "easeInOut" },
  },
  spin: {
    rotate: 360,
    transition: { duration: 0.8, ease: "easeInOut" },
  },
  bounce: {
    y: [0, -7, 0, -3, 0],
    transition: { duration: 0.7, ease: "easeOut" },
  },
  tilt: {
    rotate: [0, 6, 0, -6, 0],
    transition: { duration: 0.8, ease: "easeInOut" },
  },
};

const variantsFor = (preset: Preset) => ({ rest: {}, hover: presets[preset] });

/**
 * Premium animated icon tile: amber gradient square. The glyph rests
 * still and plays a micro-animation on hover.
 */
export function IconTile({
  icon: Icon,
  preset = "pop",
  size = "md",
  className,
  ripple = false,
}: {
  icon: LucideIcon;
  preset?: Preset;
  size?: "sm" | "md" | "lg";
  className?: string;
  ripple?: boolean;
}) {
  const box = size === "lg" ? "h-14 w-14 rounded-2xl" : size === "sm" ? "h-9 w-9 rounded-lg" : "h-12 w-12 rounded-xl";
  const glyph = size === "lg" ? "h-6 w-6" : size === "sm" ? "h-4 w-4" : "h-5 w-5";
  return (
    <motion.span
      initial="rest"
      whileHover="hover"
      animate="rest"
      className={cn("relative grid shrink-0 place-items-center bg-brand-gradient text-night shadow-glow", box, className)}
    >
      {ripple && (
        <span className="absolute inset-0 animate-pulse-ring rounded-[inherit] border-2 border-brand-400/50" />
      )}
      <motion.span variants={variantsFor(preset)} className="grid place-items-center">
        <Icon className={glyph} strokeWidth={2.2} />
      </motion.span>
    </motion.span>
  );
}

/** Outline variant — subtle tile for secondary rows. */
export function IconTileSoft({
  icon: Icon,
  preset = "float",
  className,
}: {
  icon: LucideIcon;
  preset?: Preset;
  className?: string;
}) {
  return (
    <motion.span
      initial="rest"
      whileHover="hover"
      animate="rest"
      className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-brand-400/30 bg-brand-50 text-brand-600", className)}
    >
      <motion.span variants={variantsFor(preset)} className="grid place-items-center">
        <Icon className="h-[18px] w-[18px]" strokeWidth={2.2} />
      </motion.span>
    </motion.span>
  );
}

/** Animated typing dots (for "agent is speaking" moments). */
export function TypingDots({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      {[0, 1, 2].map((d) => (
        <motion.span
          key={d}
          className="h-1.5 w-1.5 rounded-full bg-current"
          animate={{ opacity: [0.25, 1, 0.25], y: [0, -3, 0] }}
          transition={{ duration: 0.9, repeat: Infinity, delay: d * 0.15 }}
        />
      ))}
    </span>
  );
}

/** Expanding sonar rings used behind hero/CTA elements. */
export function Sonar({ className, color = "rgba(245,166,35,0.4)" }: { className?: string; color?: string }) {
  return (
    <span aria-hidden className={cn("pointer-events-none absolute inset-0 grid place-items-center", className)}>
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="absolute rounded-full border-2"
          style={{ borderColor: color, width: "100%", height: "100%" }}
          animate={{ scale: [0.6, 1.9], opacity: [0.7, 0] }}
          transition={{ duration: 3, repeat: Infinity, delay: i * 1, ease: "easeOut" }}
        />
      ))}
    </span>
  );
}
