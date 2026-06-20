import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

interface OrbProps {
  className?: string;
  color?: string;
  size?: number;
  delay?: number;
}

/** Soft, slowly drifting blurred orb used for ambient background glow. */
export function GradientOrb({
  className,
  color = "rgba(245,166,35,0.45)",
  size = 420,
  delay = 0,
}: OrbProps) {
  return (
    <motion.div
      aria-hidden
      className={cn("pointer-events-none absolute rounded-full blur-[90px]", className)}
      style={{
        width: size,
        height: size,
        background: `radial-gradient(circle at 30% 30%, ${color}, transparent 70%)`,
      }}
      animate={{
        x: [0, 30, -20, 0],
        y: [0, -25, 15, 0],
        scale: [1, 1.08, 0.96, 1],
      }}
      transition={{
        duration: 16,
        repeat: Infinity,
        ease: "easeInOut",
        delay,
      }}
    />
  );
}
