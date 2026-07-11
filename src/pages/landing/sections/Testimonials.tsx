import { motion } from "framer-motion";
import { Quote } from "lucide-react";
import { AnimatedSection, StaggerGroup, StaggerItem } from "@/components/shared/AnimatedSection";

const quotes = [
  {
    quote:
      "We turned on Phino on a Tuesday. By Friday it had called 9,000 dormant leads and booked 212 demos. Our SDRs now only talk to people who want to talk.",
    name: "Nidhi Kapoor",
    role: "VP Sales, BrightLoop",
    metric: "212 demos in 4 days",
  },
  {
    quote:
      "Collections used to be our most dreaded job. Phino's agents are polite, persistent and never have a bad day — recovery is up and complaints are down.",
    name: "Tom Becker",
    role: "Head of Operations, SwiftCollect",
    metric: "2.3x faster recovery",
  },
  {
    quote:
      "Our clinics were losing 1 in 4 appointments to no-shows. Phino confirms every visit in Hindi or English, and backfills cancellations from the waitlist automatically.",
    name: "Priya Desai",
    role: "COO, MediCare Plus",
    metric: "54% fewer no-shows",
  },
];

export function Testimonials() {
  return (
    <section className="relative px-4 py-24">
      <div className="mx-auto max-w-6xl">
        <AnimatedSection className="text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-brand-600">
            Results, not promises
          </p>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-night sm:text-5xl">
            Teams that stopped dialing by hand
          </h2>
        </AnimatedSection>

        <StaggerGroup className="mt-14 grid gap-5 lg:grid-cols-3">
          {quotes.map((q, i) => (
            <StaggerItem key={q.name}>
              <motion.figure
                whileHover={{ y: -6, rotate: i === 1 ? 0 : i === 0 ? -0.6 : 0.6 }}
                transition={{ type: "spring", stiffness: 280, damping: 22 }}
                className="card-surface relative flex h-full flex-col p-7"
              >
                <Quote className="h-7 w-7 text-brand-400" fill="currentColor" />
                <blockquote className="mt-4 flex-1 text-[15px] leading-relaxed text-night/75">
                  "{q.quote}"
                </blockquote>
                <figcaption className="mt-6 flex items-center gap-3 border-t border-night/[0.07] pt-5">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-gradient text-sm font-bold text-night">
                    {q.name.charAt(0)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-night">{q.name}</p>
                    <p className="truncate text-xs text-night/45">{q.role}</p>
                  </div>
                </figcaption>
                <span className="absolute -top-3 right-5 rounded-full bg-night px-3 py-1 text-[11px] font-bold text-brand-300 shadow-card">
                  {q.metric}
                </span>
              </motion.figure>
            </StaggerItem>
          ))}
        </StaggerGroup>
      </div>
    </section>
  );
}
