import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

interface VoiceWaveProps {
  bars?: number;
  className?: string;
  active?: boolean;
  color?: string;
}

/** Animated equalizer-style voice waveform. */
export function VoiceWave({
  bars = 28,
  className,
  active = true,
  color = "url(#vw-grad)",
}: VoiceWaveProps) {
  return (
    <div className={cn("flex items-center gap-[3px]", className)}>
      <svg width="0" height="0" className="absolute">
        <defs>
          <linearGradient id="vw-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fb923c" />
            <stop offset="1" stopColor="#f5a623" />
          </linearGradient>
        </defs>
      </svg>
      {Array.from({ length: bars }).map((_, i) => {
        const seed = (Math.sin(i * 1.7) + 1) / 2;
        const min = 6 + seed * 8;
        const max = 18 + seed * 42;
        return (
          <motion.span
            key={i}
            className="w-[3px] rounded-full"
            style={{ background: color }}
            animate={
              active
                ? { height: [min, max, min * 1.4, max * 0.7, min] }
                : { height: min }
            }
            transition={{
              duration: 1.1 + seed * 0.9,
              repeat: Infinity,
              ease: "easeInOut",
              delay: i * 0.04,
            }}
          />
        );
      })}
    </div>
  );
}
