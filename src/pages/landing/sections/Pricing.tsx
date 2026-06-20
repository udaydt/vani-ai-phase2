import { Link } from "react-router-dom";
import { Check, Sparkles } from "lucide-react";
import { motion } from "framer-motion";
import { AnimatedSection, StaggerGroup, StaggerItem } from "@/components/shared/AnimatedSection";
import { cn } from "@/lib/utils";

const tiers = [
  {
    name: "Launch",
    price: "$0",
    cadence: "/mo",
    blurb: "Prove it works — on us.",
    features: [
      "1 AI agent",
      "200 free call minutes",
      "Try agents in your browser",
      "1 caller ID",
      "Email support",
    ],
    cta: "Start free",
    featured: false,
  },
  {
    name: "Scale",
    price: "$149",
    cadence: "/mo",
    blurb: "For teams running real outreach.",
    features: [
      "Unlimited agents",
      "10,000 call minutes included",
      "Bulk outreach from your contact lists",
      "5 caller IDs",
      "Premium voices · 22+ languages",
      "Priority support",
    ],
    cta: "Start 14-day trial",
    featured: true,
  },
  {
    name: "Enterprise",
    price: "Custom",
    cadence: "",
    blurb: "For high-volume calling operations.",
    features: [
      "Volume pricing that drops as you grow",
      "Dedicated caller IDs & regions",
      "SSO, roles & audit logs",
      "Compliance & consent tooling",
      "99.9% uptime SLA",
      "Dedicated success manager",
    ],
    cta: "Talk to sales",
    featured: false,
  },
];

export function Pricing() {
  return (
    <section id="pricing" className="relative px-4 py-24">
      <div className="mx-auto max-w-6xl">
        <AnimatedSection className="text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-brand-600">
            Pricing
          </p>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-night sm:text-5xl">
            Cheaper than one bad hire
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-lg text-night/55">
            Start free, pay for the minutes you use. Cancel anytime.
          </p>
        </AnimatedSection>

        <StaggerGroup className="mt-14 grid items-stretch gap-6 lg:grid-cols-3">
          {tiers.map((t) => (
            <StaggerItem key={t.name}>
              <motion.div
                whileHover={{ y: -8 }}
                transition={{ type: "spring", stiffness: 300, damping: 22 }}
                className={cn(
                  "relative flex h-full flex-col rounded-3xl border p-8",
                  t.featured
                    ? "border-brand-400/60 bg-gradient-to-b from-brand-50 to-white shadow-glow"
                    : "border-night/[0.08] bg-white shadow-card"
                )}
              >
                {t.featured && (
                  <motion.span
                    animate={{ y: [0, -3, 0] }}
                    transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute -top-3.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-brand-gradient px-3.5 py-1.5 text-xs font-bold text-night shadow-glow"
                  >
                    <Sparkles className="h-3 w-3" /> Most popular
                  </motion.span>
                )}
                <h3 className="font-display text-lg font-bold text-night">{t.name}</h3>
                <p className="mt-1 text-sm text-night/50">{t.blurb}</p>
                <div className="mt-5 flex items-end gap-1">
                  <span className="font-display text-5xl font-bold tracking-tight text-night">{t.price}</span>
                  <span className="mb-1.5 text-sm text-night/40">{t.cadence}</span>
                </div>
                <ul className="mt-7 flex-1 space-y-3">
                  {t.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5 text-sm text-night/70">
                      <span className="mt-0.5 grid h-4.5 w-4.5 shrink-0 place-items-center rounded-full bg-brand-100">
                        <Check className="h-3 w-3 text-brand-700" strokeWidth={3} />
                      </span>
                      {f}
                    </li>
                  ))}
                </ul>
                <Link
                  to="/dashboard"
                  className={cn("mt-8 w-full", t.featured ? "btn-primary py-3" : "btn-ghost py-3")}
                >
                  {t.cta}
                </Link>
              </motion.div>
            </StaggerItem>
          ))}
        </StaggerGroup>
      </div>
    </section>
  );
}
