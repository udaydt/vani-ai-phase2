import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Phone,
  CalendarCheck,
  Star,
  PlayCircle,
  CheckCircle2,
  PhoneOutgoing,
  BadgeCheck,
} from "lucide-react";
import { GradientOrb } from "@/components/shared/GradientOrb";
import { VoiceWave } from "@/components/shared/VoiceWave";
import { AnimatedCounter } from "@/components/shared/AnimatedCounter";
import { Sonar, TypingDots } from "@/components/shared/AnimatedIcons";

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.12, delayChildren: 0.1 } },
};
const item = {
  hidden: { opacity: 0, y: 24 },
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] } },
};

const transcript = [
  { who: "agent", text: "Hi Aarav! Riya here from Nexlify — congrats on the new office. Quick minute?" },
  { who: "human", text: "Sure, go ahead." },
  { who: "agent", text: "You looked at our growth plan last week. Want me to grab you a demo slot with our team?" },
  { who: "human", text: "Thursday afternoon works." },
];

const outcomes = [
  { icon: CalendarCheck, text: "Meeting booked · Thu 3:00 PM" },
  { icon: CheckCircle2, text: "CRM updated automatically" },
  { icon: PhoneOutgoing, text: "Next lead dialing…" },
];

export function Hero() {
  const [outcomeIdx, setOutcomeIdx] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setOutcomeIdx((i) => (i + 1) % outcomes.length), 2600);
    return () => clearInterval(t);
  }, []);
  const Outcome = outcomes[outcomeIdx];

  return (
    <section className="relative overflow-hidden px-4 pb-24 pt-36 sm:pt-44">
      {/* Ambient background */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-grid-faint bg-[size:46px_46px] [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
        <GradientOrb className="-left-20 top-10" color="rgba(245,166,35,0.5)" size={460} />
        <GradientOrb className="right-0 top-40" color="rgba(251,146,60,0.35)" size={380} delay={3} />
      </div>

      <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1.05fr_0.95fr]">
        {/* Left: copy */}
        <motion.div variants={container} initial="hidden" animate="show">
          <motion.div variants={item}>
            <span className="chip bg-white shadow-sm">
              <span className="flex text-brand-500">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="h-3 w-3 fill-current" />
                ))}
              </span>
              Loved by 1,200+ revenue teams
            </span>
          </motion.div>

          <motion.h1
            variants={item}
            className="mt-6 font-display text-5xl font-bold leading-[1.04] tracking-tight text-night sm:text-6xl lg:text-7xl"
          >
            Every lead called.
            <br />
            Every deal{" "}
            <span className="relative inline-block">
              <span className="text-gradient animate-gradient-x">chased</span>
              <motion.svg
                viewBox="0 0 120 12"
                className="absolute -bottom-2 left-0 w-full"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
              >
                <motion.path
                  d="M3 9 C 30 3, 90 3, 117 8"
                  fill="none"
                  stroke="#f5a623"
                  strokeWidth="4"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.9, delay: 1, ease: "easeOut" }}
                />
              </motion.svg>
            </span>
            .
          </motion.h1>

          <motion.p
            variants={item}
            className="mt-7 max-w-xl text-lg leading-relaxed text-night/60"
          >
            Phino AI's voice agents call your entire list in minutes, talk like
            your best rep, and hand you booked meetings, recovered payments and
            confirmed appointments — while your team focuses on closing.
          </motion.p>

          <motion.div variants={item} className="mt-9 flex flex-wrap items-center gap-3">
            <Link to="/dashboard" className="btn-primary group px-7 py-3.5 text-base">
              Start calling free
              <motion.span
                className="inline-flex"
                animate={{ x: [0, 4, 0] }}
                transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
              >
                <ArrowRight className="h-4 w-4" />
              </motion.span>
            </Link>
            <Link to="/login" className="btn-ghost px-7 py-3.5 text-base">
              <PlayCircle className="h-4 w-4 text-brand-600" /> Book a demo
            </Link>
          </motion.div>

          <motion.p variants={item} className="mt-4 flex items-center gap-2 text-sm text-night/45">
            <BadgeCheck className="h-4 w-4 text-emerald-600" />
            No card needed · First 200 minutes on us · Live today
          </motion.p>

          <motion.div
            variants={item}
            className="mt-12 grid max-w-md grid-cols-3 gap-6"
          >
            {[
              { v: 3.4, s: "x", l: "More live conversations", d: 1 },
              { v: 41, s: "%", l: "More meetings booked", d: 0 },
              { v: 90, s: "%", l: "Lower cost per call", d: 0 },
            ].map((s) => (
              <div key={s.l}>
                <div className="font-display text-3xl font-bold text-night">
                  <AnimatedCounter value={s.v} suffix={s.s} decimals={s.d} />
                </div>
                <div className="mt-1 text-xs text-night/50">{s.l}</div>
              </div>
            ))}
          </motion.div>
        </motion.div>

        {/* Right: live call mock */}
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 30 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
          className="relative"
        >
          <motion.div
            animate={{ y: [0, -12, 0] }}
            transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
            className="glass-strong relative mx-auto w-full max-w-md rounded-4xl p-5"
          >
            {/* call header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="relative grid h-11 w-11 place-items-center rounded-full bg-brand-gradient text-night">
                  <Phone className="h-5 w-5" />
                  <Sonar />
                </span>
                <div>
                  <p className="text-sm font-semibold text-night">Riya · Sales Agent</p>
                  <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                    <motion.span
                      className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                      animate={{ opacity: [1, 0.3, 1] }}
                      transition={{ duration: 1.4, repeat: Infinity }}
                    />
                    Live call · 01:24
                  </p>
                </div>
              </div>
              <span className="chip bg-white">Lead 214 of 5,000</span>
            </div>

            {/* waveform */}
            <div className="mt-5 flex h-16 items-center justify-center rounded-2xl bg-night/[0.04]">
              <VoiceWave bars={34} />
            </div>

            {/* transcript */}
            <div className="mt-4 space-y-2.5">
              {transcript.map((t, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: t.who === "agent" ? -16 : 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.8 + i * 0.55, duration: 0.5 }}
                  className={
                    t.who === "agent"
                      ? "max-w-[85%] rounded-2xl rounded-tl-sm bg-brand-100 px-3.5 py-2 text-sm text-night/90"
                      : "ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-night/[0.05] px-3.5 py-2 text-sm text-night/75"
                  }
                >
                  {t.text}
                </motion.div>
              ))}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 3.4 }}
                className="flex w-fit items-center gap-2 rounded-2xl rounded-tl-sm bg-brand-100 px-3.5 py-2.5 text-brand-700"
              >
                <TypingDots />
              </motion.div>
            </div>

            {/* cycling outcome chip */}
            <div className="mt-5 border-t border-night/10 pt-4">
                <motion.div
                  key={outcomeIdx}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35 }}
                  className="flex items-center gap-2.5 text-sm font-medium text-night/80"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-500/12 text-emerald-600">
                    <Outcome.icon className="h-4 w-4" />
                  </span>
                  {Outcome.text}
                </motion.div>
            </div>
          </motion.div>

          {/* floating mini cards */}
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 1.1 }}
            className="absolute -left-8 top-8 hidden sm:block"
          >
            <motion.div
              animate={{ y: [0, -8, 0] }}
              transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: 0.5 }}
              className="glass rounded-xl px-3.5 py-2.5 shadow-card"
            >
              <p className="text-[11px] text-night/45">Meetings this week</p>
              <p className="font-display text-lg font-bold text-night">
                +127 <span className="text-xs font-semibold text-emerald-600">↑ 41%</span>
              </p>
            </motion.div>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 1.3 }}
            className="absolute -right-4 bottom-16 hidden sm:block"
          >
            <motion.div
              animate={{ y: [0, 9, 0] }}
              transition={{ duration: 6, repeat: Infinity, ease: "easeInOut", delay: 1 }}
              className="glass rounded-xl px-3.5 py-2.5 shadow-card"
            >
              <p className="text-[11px] text-night/45">Answer-to-pitch</p>
              <p className="font-display text-lg font-bold text-night">2.1s</p>
            </motion.div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
