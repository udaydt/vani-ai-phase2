import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Target,
  Wallet,
  CalendarCheck,
  HeartHandshake,
  MessagesSquare,
  CheckCircle2,
} from "lucide-react";
import { AnimatedSection } from "@/components/shared/AnimatedSection";
import { IconTile } from "@/components/shared/AnimatedIcons";
import { cn } from "@/lib/utils";

const cases = [
  {
    id: "sales",
    icon: Target,
    preset: "pop" as const,
    label: "Sales outreach",
    headline: "Reach 100% of your leads in minutes, not weeks",
    body: "Your agents call every new lead the moment it lands, qualify interest with natural conversation, and book meetings straight onto your reps' calendars.",
    bullets: ["Instant speed-to-lead", "Only qualified buyers reach your team", "Calendar fills itself"],
    stat: { value: "41%", label: "more meetings booked" },
  },
  {
    id: "collections",
    icon: Wallet,
    preset: "bounce" as const,
    label: "Payment reminders",
    headline: "Recover revenue with calls people don't hang up on",
    body: "Polite, persistent reminders in your customer's own language — with payment links sent mid-call and promises-to-pay logged automatically.",
    bullets: ["Respectful, on-brand tone", "Pay-by-link during the call", "Every promise tracked"],
    stat: { value: "2.3x", label: "faster collections" },
  },
  {
    id: "appointments",
    icon: CalendarCheck,
    preset: "ring" as const,
    label: "Appointment confirmations",
    headline: "Cut no-shows in half without lifting the phone",
    body: "Confirm, remind and reschedule appointments automatically. Cancellations get backfilled from your waitlist before the slot goes cold.",
    bullets: ["Day-before + day-of reminders", "One-tap rescheduling", "Waitlist backfill"],
    stat: { value: "54%", label: "fewer no-shows" },
  },
  {
    id: "winback",
    icon: HeartHandshake,
    preset: "float" as const,
    label: "Customer win-back",
    headline: "Wake up dormant accounts at scale",
    body: "Re-engage churned and idle customers with personal, context-aware calls — special offers delivered conversationally, objections handled gracefully.",
    bullets: ["Personalized to purchase history", "Offers presented naturally", "Hot accounts routed to reps"],
    stat: { value: "18%", label: "reactivation rate" },
  },
  {
    id: "surveys",
    icon: MessagesSquare,
    preset: "tilt" as const,
    label: "Feedback & surveys",
    headline: "Hear every customer, not just the loud ones",
    body: "Run voice surveys that feel like a chat, not a form. Scores, verbatims and sentiment land in your dashboard the moment each call ends.",
    bullets: ["Conversational, not robotic", "Sentiment on every answer", "Results in real time"],
    stat: { value: "6x", label: "higher response rate" },
  },
];

export function UseCases() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setActive((a) => (a + 1) % cases.length), 5000);
    return () => clearInterval(t);
  }, [paused]);

  const c = cases[active];

  return (
    <section id="solutions" className="relative px-4 py-24">
      <div className="mx-auto max-w-6xl">
        <AnimatedSection className="text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-brand-600">
            One platform, every conversation
          </p>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-night sm:text-5xl">
            Put your phone work on autopilot
          </h2>
        </AnimatedSection>

        {/* tab rail */}
        <AnimatedSection delay={0.1}>
          <div
            className="mt-12 flex flex-wrap justify-center gap-2"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
          >
            {cases.map((uc, i) => (
              <button
                key={uc.id}
                onClick={() => setActive(i)}
                className={cn(
                  "relative flex items-center gap-2 rounded-full border px-4 py-2.5 text-sm font-semibold transition-all",
                  i === active
                    ? "border-transparent text-night"
                    : "border-night/10 bg-white text-night/55 hover:text-night"
                )}
              >
                {i === active && (
                  <motion.span
                    layoutId="usecase-pill"
                    className="absolute inset-0 rounded-full bg-brand-gradient shadow-glow"
                    transition={{ type: "spring", stiffness: 350, damping: 30 }}
                  />
                )}
                <uc.icon className="relative z-10 h-4 w-4" />
                <span className="relative z-10">{uc.label}</span>
              </button>
            ))}
          </div>
        </AnimatedSection>

        {/* active panel */}
        <div
          className="mt-10"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
            <motion.div
              key={c.id}
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="card-surface grid gap-10 overflow-hidden p-8 sm:p-12 lg:grid-cols-[1.2fr_0.8fr]"
            >
              <div>
                <IconTile icon={c.icon} preset={c.preset} size="lg" />
                <h3 className="mt-6 max-w-lg font-display text-2xl font-bold tracking-tight text-night sm:text-3xl">
                  {c.headline}
                </h3>
                <p className="mt-4 max-w-xl leading-relaxed text-night/60">{c.body}</p>
                <ul className="mt-6 space-y-2.5">
                  {c.bullets.map((b, i) => (
                    <motion.li
                      key={b}
                      initial={{ opacity: 0, x: -12 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.2 + i * 0.1 }}
                      className="flex items-center gap-2.5 text-sm font-medium text-night/75"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-500" />
                      {b}
                    </motion.li>
                  ))}
                </ul>
              </div>

              {/* big stat panel */}
              <div className="relative grid place-items-center overflow-hidden rounded-2xl bg-navy-900 p-10 text-center">
                <div className="pointer-events-none absolute inset-0 opacity-30">
                  <div className="absolute -right-10 -top-10 h-44 w-44 rounded-full bg-brand-400 blur-[80px]" />
                  <div className="absolute -bottom-12 -left-8 h-40 w-40 rounded-full bg-glow-500 blur-[80px]" />
                </div>
                <div className="relative">
                  <motion.p
                    key={c.stat.value}
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 200, damping: 16, delay: 0.15 }}
                    className="font-display text-6xl font-bold text-brand-300 sm:text-7xl"
                  >
                    {c.stat.value}
                  </motion.p>
                  <p className="mt-3 text-sm font-medium uppercase tracking-wider text-white/70">
                    {c.stat.label}
                  </p>
                </div>
              </div>
            </motion.div>
        </div>

        {/* progress dots */}
        <div className="mt-6 flex justify-center gap-2">
          {cases.map((uc, i) => (
            <button
              key={uc.id}
              onClick={() => setActive(i)}
              aria-label={uc.label}
              className="group p-1"
            >
              <span
                className={cn(
                  "block h-1.5 rounded-full transition-all duration-300",
                  i === active ? "w-7 bg-brand-500" : "w-1.5 bg-night/15 group-hover:bg-night/30"
                )}
              />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
