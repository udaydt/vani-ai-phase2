import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, PhoneOff } from "lucide-react";
import { Logo } from "@/components/shared/Logo";
import { GradientOrb } from "@/components/shared/GradientOrb";

export default function NotFound() {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4">
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-grid-faint bg-[size:46px_46px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
        <GradientOrb className="-left-20 top-10" color="rgba(245,166,35,0.4)" size={420} />
        <GradientOrb className="right-0 bottom-10" color="rgba(251,146,60,0.3)" size={360} delay={2} />
      </div>

      <div className="absolute left-6 top-6">
        <Logo />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="text-center"
      >
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-brand-gradient shadow-glow">
          <PhoneOff className="h-7 w-7 text-night" />
        </span>
        <p className="mt-8 font-display text-7xl font-bold tracking-tight text-night">404</p>
        <h1 className="mt-3 font-display text-2xl font-semibold text-night">
          This number doesn&apos;t exist.
        </h1>
        <p className="mx-auto mt-3 max-w-md text-night/55">
          The page you dialed was disconnected or never existed. Check the URL, or
          head back to somewhere that picks up.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link to="/" className="btn-ghost px-6 py-3">
            <ArrowLeft className="h-4 w-4" /> Back to home
          </Link>
          <Link to="/dashboard" className="btn-primary px-6 py-3">
            Go to dashboard
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
