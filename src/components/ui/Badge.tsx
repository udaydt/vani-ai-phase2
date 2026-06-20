import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tone =
  | "default"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "brand"
  | "neutral";

const tones: Record<Tone, string> = {
  default: "bg-night/[0.06] text-night/70 border-night/10",
  success: "bg-emerald-500/12 text-emerald-600 border-emerald-500/25",
  warning: "bg-amber-500/12 text-amber-600 border-amber-500/25",
  danger: "bg-rose-500/12 text-rose-600 border-rose-500/25",
  info: "bg-glow-500/12 text-brand-600 border-glow-500/25",
  brand: "bg-brand-500/15 text-brand-700 border-brand-500/30",
  neutral: "bg-night/[0.04] text-night/50 border-night/10",
};

export function Badge({
  children,
  tone = "default",
  className,
  dot = false,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        tones[tone],
        className
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}
