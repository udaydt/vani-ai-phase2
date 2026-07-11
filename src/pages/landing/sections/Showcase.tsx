import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { PhoneOutgoing, CalendarCheck, TrendingUp, CircleDollarSign } from "lucide-react";
import { AnimatedSection } from "@/components/shared/AnimatedSection";
import { GradientOrb } from "@/components/shared/GradientOrb";
import { VoiceWave } from "@/components/shared/VoiceWave";

const liveFeed = [
  { name: "Diya Patel", outcome: "Meeting booked", tone: "text-emerald-600 bg-emerald-500/10" },
  { name: "Rohan Mehta", outcome: "Payment promised", tone: "text-brand-700 bg-brand-100" },
  { name: "Emily Davis", outcome: "Callback Thursday", tone: "text-sky-700 bg-sky-500/10" },
  { name: "Aarav Sharma", outcome: "Appointment confirmed", tone: "text-emerald-600 bg-emerald-500/10" },
  { name: "Sara Khan", outcome: "Interested · routed to rep", tone: "text-brand-700 bg-brand-100" },
];

export function Showcase() {
  const [dialed, setDialed] = useState(3120);
  const [feedIdx, setFeedIdx] = useState(0);

  useEffect(() => {
    const t = setInterval(() => {
      setDialed((d) => d + Math.floor(Math.random() * 3) + 1);
      setFeedIdx((i) => i + 1);
    }, 2200);
    return () => clearInterval(t);
  }, []);

  const visibleFeed = Array.from({ length: 4 }).map(
    (_, i) => liveFeed[(feedIdx + i) % liveFeed.length]
  );
  const pct = Math.min(Math.round((dialed / 5000) * 100), 100);

  return (
    <section className="relative overflow-hidden px-4 py-24">
      <div className="pointer-events-none absolute inset-0 -z-10">
        <GradientOrb className="left-1/3 top-10" color="rgba(245,166,35,0.35)" size={500} />
      </div>

      <div className="mx-auto max-w-6xl">
        <AnimatedSection className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-brand-600">
            Mission control for your calls
          </p>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-night sm:text-5xl">
            Watch deals happen in real time
          </h2>
          <p className="mt-4 text-lg text-night/55">
            Launch a list in the morning. Watch meetings, payments and
            confirmations stream in by lunch.
          </p>
        </AnimatedSection>

        <AnimatedSection delay={0.15} className="mt-14">
          {/* Browser frame */}
          <div className="overflow-hidden rounded-3xl border border-night/10 bg-white shadow-card">
            <div className="flex items-center gap-2 border-b border-night/[0.07] bg-ink-900 px-5 py-3.5">
              <span className="h-3 w-3 rounded-full bg-rose-400/80" />
              <span className="h-3 w-3 rounded-full bg-amber-400/80" />
              <span className="h-3 w-3 rounded-full bg-emerald-400/80" />
              <span className="ml-4 hidden rounded-md bg-white px-3 py-1 font-mono text-[11px] text-night/45 sm:block">
                app.phino.ai/outreach/q2-revival
              </span>
              <span className="ml-auto flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-600">
                <motion.span
                  className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                  animate={{ opacity: [1, 0.3, 1] }}
                  transition={{ duration: 1.3, repeat: Infinity }}
                />
                LIVE
              </span>
            </div>

            <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-[1.1fr_0.9fr]">
              {/* left: campaign progress */}
              <div>
                <div className="flex items-end justify-between">
                  <div>
                    <h3 className="font-display text-xl font-bold text-night">Q2 Revival — West</h3>
                    <p className="mt-0.5 text-sm text-night/45">38 agents calling in parallel</p>
                  </div>
                  <p className="font-display text-3xl font-bold text-night tabular-nums">
                    {dialed.toLocaleString()}
                    <span className="text-base font-semibold text-night/40"> / 5,000</span>
                  </p>
                </div>

                <div className="mt-4 h-3 overflow-hidden rounded-full bg-night/[0.06]">
                  <motion.div
                    className="relative h-full rounded-full bg-brand-gradient"
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.8, ease: "easeOut" }}
                  >
                    <span className="absolute inset-0 overflow-hidden rounded-full">
                      <motion.span
                        className="absolute inset-y-0 w-1/3 bg-white/40 blur-sm"
                        animate={{ x: ["-100%", "320%"] }}
                        transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                      />
                    </span>
                  </motion.div>
                </div>

                <div className="mt-6 grid grid-cols-3 gap-3">
                  {[
                    { icon: PhoneOutgoing, label: "Connected", value: "64%" },
                    { icon: CalendarCheck, label: "Meetings", value: "127" },
                    { icon: CircleDollarSign, label: "Cost / meeting", value: "$3.40" },
                  ].map((k) => (
                    <div key={k.label} className="rounded-xl border border-night/[0.07] bg-ink-800 p-3.5">
                      <k.icon className="h-4 w-4 text-brand-600" />
                      <p className="mt-2 font-display text-xl font-bold text-night">{k.value}</p>
                      <p className="text-[11px] text-night/45">{k.label}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-6 flex h-14 items-center justify-center rounded-xl bg-navy-900">
                  <VoiceWave bars={40} />
                </div>
              </div>

              {/* right: live outcome feed */}
              <div className="rounded-2xl border border-night/[0.07] bg-ink-800 p-5">
                <div className="mb-4 flex items-center justify-between">
                  <p className="text-sm font-bold text-night">Live outcomes</p>
                  <TrendingUp className="h-4 w-4 text-emerald-600" />
                </div>
                <div className="space-y-2.5">
                  <AnimatePresence initial={false}>
                    {visibleFeed.map((f, i) => (
                      <motion.div
                        key={`${f.name}-${feedIdx + i}`}
                        layout
                        initial={{ opacity: 0, y: -14, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 14 }}
                        transition={{ duration: 0.35 }}
                        className="flex items-center gap-3 rounded-xl bg-white p-3 shadow-sm"
                      >
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-night">
                          {f.name.split(" ").map((n) => n[0]).join("")}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-night">{f.name}</p>
                          <p className="text-[11px] text-night/40">just now</p>
                        </div>
                        <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${f.tone}`}>
                          {f.outcome}
                        </span>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </div>
        </AnimatedSection>
      </div>
    </section>
  );
}
