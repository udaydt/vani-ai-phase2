import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

export function Logo({
  className,
  to = "/",
  showWordmark = true,
}: {
  className?: string;
  to?: string;
  showWordmark?: boolean;
}) {
  return (
    <Link to={to} className={cn("group flex items-center gap-2.5", className)}>
      <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-brand-gradient shadow-glow transition-transform duration-300 group-hover:scale-105">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <g stroke="white" strokeWidth="2.2" strokeLinecap="round">
            <line x1="5" y1="9" x2="5" y2="15" />
            <line x1="9.5" y1="6" x2="9.5" y2="18" />
            <line x1="14" y1="3" x2="14" y2="21" />
            <line x1="18.5" y1="8" x2="18.5" y2="16" />
          </g>
        </svg>
        <span className="absolute inset-0 rounded-xl ring-1 ring-white/20" />
      </span>
      {showWordmark && (
        <span className="font-display text-lg font-semibold tracking-tight text-night">
          Phino<span className="text-gradient"> AI</span>
        </span>
      )}
    </Link>
  );
}
