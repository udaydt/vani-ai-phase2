import { Marquee } from "@/components/shared/Marquee";

// Fictional customer wordmarks — distinct styling per brand for realism
const customers = [
  { name: "BrightLoop", style: "font-display font-bold tracking-tight" },
  { name: "Finovate", style: "font-display font-semibold italic" },
  { name: "SwiftCollect", style: "font-sans font-bold uppercase tracking-widest text-sm" },
  { name: "MediCare+", style: "font-display font-bold" },
  { name: "TeleReach", style: "font-mono font-semibold tracking-tight" },
  { name: "EdgeCart", style: "font-sans font-extrabold tracking-tight" },
  { name: "Nexlify", style: "font-display font-semibold uppercase tracking-wider text-sm" },
  { name: "Quotient", style: "font-display font-bold italic" },
];

export function LogoStrip() {
  return (
    <section className="relative px-4 pb-8 pt-2">
      <div className="mx-auto max-w-6xl">
        <p className="mb-7 text-center text-xs font-semibold uppercase tracking-[0.25em] text-night/35">
          Trusted by revenue teams at
        </p>
        <Marquee speed={32}>
          {customers.map((c) => (
            <span
              key={c.name}
              className={`whitespace-nowrap px-4 text-xl text-night/35 transition-colors hover:text-night/70 ${c.style}`}
            >
              {c.name}
            </span>
          ))}
        </Marquee>
      </div>
    </section>
  );
}
