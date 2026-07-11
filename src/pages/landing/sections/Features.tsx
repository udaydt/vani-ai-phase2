import {
  AudioLines,
  Languages,
  Rocket,
  PiggyBank,
  Gauge,
  ShieldCheck,
} from "lucide-react";
import { AnimatedSection, StaggerGroup, StaggerItem } from "@/components/shared/AnimatedSection";
import { SpotlightCard } from "@/components/shared/SpotlightCard";
import { IconTileSoft } from "@/components/shared/AnimatedIcons";

const features = [
  {
    icon: AudioLines,
    preset: "pop" as const,
    title: "Indistinguishable from your best rep",
    body: "Natural pauses, real empathy, zero robotic monotone. Customers stay on the line — and most never realize it wasn't a person.",
  },
  {
    icon: Languages,
    preset: "tilt" as const,
    title: "Speaks your customer's language",
    body: "Hindi, English and 20+ languages — switching mid-sentence when your customer does, with accents that sound local.",
  },
  {
    icon: Rocket,
    preset: "bounce" as const,
    title: "Live by this afternoon",
    body: "Describe the job, pick a voice, press launch. Your first thousand calls can be done before your next stand-up.",
  },
  {
    icon: PiggyBank,
    preset: "float" as const,
    title: "A fraction of the cost",
    body: "Scale to thousands of simultaneous calls for less than the cost of one hire — and pay only for minutes you actually use.",
  },
  {
    icon: Gauge,
    preset: "pop" as const,
    title: "Every call measured",
    body: "Transcripts, outcomes, sentiment and spend on one screen. Know what's working in real time, not at month-end.",
  },
  {
    icon: ShieldCheck,
    preset: "float" as const,
    title: "Enterprise-grade guardrails",
    body: "Calling-hour windows, do-not-call lists, consent tracking and role-based access. Move fast without breaking trust.",
  },
];

export function Features() {
  return (
    <section id="product" className="relative px-4 py-24">
      <div className="mx-auto max-w-6xl">
        <AnimatedSection className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-brand-600">
            Why teams switch to Phino
          </p>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-night sm:text-5xl">
            Sounds human. Works superhuman.
          </h2>
          <p className="mt-4 text-lg text-night/55">
            Everything your calling operation needs to win more conversations —
            without hiring, training or burnout.
          </p>
        </AnimatedSection>

        <StaggerGroup className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <StaggerItem key={f.title}>
              <SpotlightCard className="h-full bg-white">
                <IconTileSoft icon={f.icon} preset={f.preset} />
                <h3 className="mt-5 font-display text-lg font-bold text-night">
                  {f.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-night/55">
                  {f.body}
                </p>
              </SpotlightCard>
            </StaggerItem>
          ))}
        </StaggerGroup>
      </div>
    </section>
  );
}
