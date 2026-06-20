import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Phone } from "lucide-react";
import { AnimatedSection } from "@/components/shared/AnimatedSection";
import { Sonar } from "@/components/shared/AnimatedIcons";
import { VoiceWave } from "@/components/shared/VoiceWave";

export function CTA() {
  return (
    <section className="relative px-4 py-24">
      <AnimatedSection className="mx-auto max-w-5xl">
        <div className="relative overflow-hidden rounded-[2.5rem] bg-navy-900 px-6 py-20 text-center sm:px-12">
          {/* ambient glows on navy */}
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute -left-16 top-0 h-72 w-72 rounded-full bg-brand-400/30 blur-[100px]" />
            <div className="absolute -right-10 bottom-0 h-64 w-64 rounded-full bg-glow-500/25 blur-[100px]" />
            <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:44px_44px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
          </div>

          <div className="relative">
            <span className="relative mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand-gradient text-night">
              <motion.span
                animate={{ rotate: [0, -14, 12, -8, 0, 0] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
              >
                <Phone className="h-7 w-7" />
              </motion.span>
              <Sonar color="rgba(245,166,35,0.5)" />
            </span>

            <h2 className="mx-auto mt-8 max-w-2xl font-display text-4xl font-bold leading-tight tracking-tight text-white sm:text-6xl">
              Your next 5,000 calls start <span className="text-gradient">now</span>.
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-lg text-white/60">
              Launch your first agent in minutes. First 200 minutes free —
              no card, no contract, no excuses left.
            </p>
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              <Link to="/dashboard" className="btn-primary px-8 py-4 text-base">
                Start calling free <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 px-8 py-4 text-base font-medium text-white backdrop-blur transition hover:bg-white/10 active:scale-[0.98]"
              >
                Book a demo
              </Link>
            </div>

            <div className="mx-auto mt-12 flex w-fit justify-center opacity-80">
              <VoiceWave bars={26} />
            </div>
          </div>
        </div>
      </AnimatedSection>
    </section>
  );
}
