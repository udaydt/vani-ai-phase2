import { motion } from "framer-motion";
import { UserRoundPlus, ListChecks, Rocket } from "lucide-react";
import { AnimatedSection } from "@/components/shared/AnimatedSection";
import { IconTile } from "@/components/shared/AnimatedIcons";

const steps = [
  {
    n: "01",
    icon: UserRoundPlus,
    preset: "pop" as const,
    title: "Hire your agent",
    body: "Give it a name, a voice and a goal — qualify leads, collect payments, confirm visits. No scripts to memorize, no training period.",
  },
  {
    n: "02",
    icon: ListChecks,
    preset: "tilt" as const,
    title: "Hand it your list",
    body: "Drop in your contacts, choose when to call, and set the rules — quiet hours, retries, who gets escalated to a human.",
  },
  {
    n: "03",
    icon: Rocket,
    preset: "bounce" as const,
    title: "Watch results roll in",
    body: "Meetings land on calendars, payments hit your account, and every conversation is logged, scored and searchable.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="relative px-4 py-24">
      <div className="mx-auto max-w-6xl">
        <AnimatedSection className="text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-brand-600">
            Three steps. Zero headcount.
          </p>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-night sm:text-5xl">
            From idea to first call before lunch
          </h2>
        </AnimatedSection>

        <div className="relative mt-16">
          {/* animated connecting line */}
          <div className="absolute left-0 right-0 top-9 hidden h-px overflow-hidden lg:block">
            <motion.div
              className="h-full bg-gradient-to-r from-transparent via-brand-400 to-transparent"
              initial={{ x: "-100%" }}
              whileInView={{ x: "0%" }}
              viewport={{ once: true }}
              transition={{ duration: 1.2, ease: "easeOut" }}
            />
          </div>

          <div className="grid gap-10 lg:grid-cols-3">
            {steps.map((s, i) => (
              <AnimatedSection key={s.n} delay={i * 0.15} className="relative">
                <motion.div
                  whileHover={{ y: -6 }}
                  className="card-surface flex h-full flex-col items-center p-8 text-center"
                >
                  <div className="relative">
                    <IconTile icon={s.icon} preset={s.preset} size="lg" />
                    <span className="absolute -right-2.5 -top-2.5 grid h-6 w-6 place-items-center rounded-full bg-night font-mono text-[10px] font-bold text-white">
                      {s.n}
                    </span>
                  </div>
                  <h3 className="mt-6 font-display text-xl font-bold text-night">{s.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-night/55">{s.body}</p>
                </motion.div>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
