import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Mail, Lock, ArrowLeft, ShieldCheck, Loader2 } from "lucide-react";
import { Logo } from "@/components/shared/Logo";
import { GradientOrb } from "@/components/shared/GradientOrb";
import { PageTransition } from "@/components/shared/PageTransition";
import { useAdminAuth } from "@/lib/adminAuth";

export default function AdminLogin() {
  const { login } = useAdminAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("admin@phino.ai");
  const [password, setPassword] = useState("admin12345");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PageTransition>
      <div className="relative grid min-h-screen place-items-center px-6 py-12">
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <GradientOrb className="left-10 top-10" color="rgba(245,166,35,0.4)" size={420} />
          <GradientOrb className="bottom-0 right-0" color="rgba(251,146,60,0.35)" size={360} delay={3} />
          <div className="absolute inset-0 bg-grid-faint bg-[size:44px_44px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
        </div>

        <Link
          to="/"
          className="absolute left-6 top-6 inline-flex items-center gap-1.5 text-sm text-night/50 transition hover:text-night"
        >
          <ArrowLeft className="h-4 w-4" /> Back to site
        </Link>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="relative w-full max-w-sm rounded-3xl border border-night/[0.08] bg-white p-8 shadow-card"
        >
          <div className="flex items-center justify-between">
            <Logo />
            <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-rose-600">
              <ShieldCheck className="h-3 w-3" /> Admin
            </span>
          </div>

          <h1 className="mt-7 font-display text-2xl font-bold tracking-tight text-night">
            Platform admin
          </h1>
          <p className="mt-1.5 text-sm text-night/50">
            Sign in to manage accounts, subscriptions and credits.
          </p>

          <form className="mt-7 space-y-4" onSubmit={onSubmit}>
            <div>
              <label className="mb-1.5 block text-sm text-night/60">Email</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-night/30" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-field pl-10"
                  placeholder="admin@phino.ai"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-sm text-night/60">Password</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-night/30" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field pl-10"
                  placeholder="••••••••"
                />
              </div>
            </div>

            {error && (
              <motion.p
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-lg border border-rose-500/20 bg-rose-500/[0.06] px-3 py-2 text-sm text-rose-600"
              >
                {error}
              </motion.p>
            )}

            <button type="submit" disabled={submitting} className="btn-primary mt-1 w-full py-3 disabled:opacity-60">
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Signing in…
                </>
              ) : (
                <>
                  Sign in <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <p className="mt-6 rounded-lg bg-night/[0.03] px-3 py-2 text-center text-xs text-night/45">
            Demo · admin@phino.ai / admin12345
          </p>
        </motion.div>
      </div>
    </PageTransition>
  );
}
