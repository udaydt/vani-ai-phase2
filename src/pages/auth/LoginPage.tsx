import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Mail, Lock, ArrowLeft, Building2, User, Loader2, KeyRound } from "lucide-react";
import { Logo } from "@/components/shared/Logo";
import { GradientOrb } from "@/components/shared/GradientOrb";
import { VoiceWave } from "@/components/shared/VoiceWave";
import { PageTransition } from "@/components/shared/PageTransition";
import { useUserAuth } from "@/lib/userAuth";

export default function LoginPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const navigate = useNavigate();
  const { login, signup } = useUserAuth();

  const [company, setCompany] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "signup") {
        await signup({
          company: company.trim(),
          name: name.trim(),
          email: email.trim(),
          password,
          inviteCode: inviteCode.trim() || undefined,
        });
      } else {
        await login(email.trim(), password);
      }
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PageTransition>
      <div className="grid min-h-screen lg:grid-cols-2">
        {/* Left — brand panel */}
        <div className="relative hidden overflow-hidden border-r border-night/10 lg:block">
          <div className="pointer-events-none absolute inset-0">
            <GradientOrb className="left-10 top-20" color="rgba(245,166,35,0.5)" size={420} />
            <GradientOrb className="bottom-10 right-0" color="rgba(251,146,60,0.4)" size={360} delay={3} />
            <div className="absolute inset-0 bg-grid-faint bg-[size:44px_44px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
          </div>
          <div className="relative flex h-full flex-col justify-between p-12">
            <Logo />
            <div>
              <VoiceWave bars={30} className="mb-8" />
              <h2 className="max-w-md font-display text-4xl font-semibold leading-tight tracking-tight text-night">
                Your AI calling team, ready before your coffee.
              </h2>
              <p className="mt-4 max-w-sm text-night/55">
                Build agents, run outbound campaigns and watch every call in real
                time — all from one console.
              </p>
            </div>
            <p className="text-sm text-night/40">
              “Phino AI replaced an entire SDR shift in two weeks.”
            </p>
          </div>
        </div>

        {/* Right — form */}
        <div className="relative flex items-center justify-center px-6 py-12">
          <Link
            to="/"
            className="absolute left-6 top-6 inline-flex items-center gap-1.5 text-sm text-night/50 transition hover:text-night"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </Link>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-sm"
          >
            <div className="lg:hidden">
              <Logo />
            </div>
            <h1 className="mt-8 font-display text-3xl font-semibold tracking-tight text-night">
              {mode === "signin" ? "Welcome back" : "Create your account"}
            </h1>
            <p className="mt-2 text-sm text-night/50">
              {mode === "signin"
                ? "Sign in to your Phino AI workspace."
                : "Start building voice agents in minutes."}
            </p>

            <form className="mt-8 space-y-4" onSubmit={onSubmit}>
              {mode === "signup" && (
                <>
                  <div>
                    <label className="mb-1.5 block text-sm text-night/60">Company</label>
                    <div className="relative">
                      <Building2 className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-night/30" />
                      <input
                        required
                        value={company}
                        onChange={(e) => setCompany(e.target.value)}
                        className="input-field pl-10"
                        placeholder="Acme Inc."
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm text-night/60">Full name</label>
                    <div className="relative">
                      <User className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-night/30" />
                      <input
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="input-field pl-10"
                        placeholder="Aarav Sharma"
                      />
                    </div>
                  </div>
                </>
              )}
              <div>
                <label className="mb-1.5 block text-sm text-night/60">Work email</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-night/30" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="input-field pl-10"
                    placeholder="you@company.com"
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
                    minLength={mode === "signup" ? 10 : undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="input-field pl-10"
                    placeholder="••••••••"
                  />
                </div>
                {mode === "signup" && (
                  <p className="mt-1.5 text-xs text-night/40">
                    At least 10 characters, not all numbers.
                  </p>
                )}
              </div>

              {mode === "signup" && (
                <div>
                  <label className="mb-1.5 block text-sm text-night/60">
                    Invite code <span className="text-night/35">(beta)</span>
                  </label>
                  <div className="relative">
                    <KeyRound className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-night/30" />
                    <input
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value)}
                      className="input-field pl-10"
                      placeholder="Enter your beta invite code"
                    />
                  </div>
                </div>
              )}

              {error && (
                <motion.p
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-lg border border-rose-500/20 bg-rose-500/[0.06] px-3 py-2 text-sm text-rose-600"
                >
                  {error}
                </motion.p>
              )}

              <button type="submit" disabled={submitting} className="btn-primary mt-2 w-full py-3 disabled:opacity-60">
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Please wait…
                  </>
                ) : (
                  <>
                    {mode === "signin" ? "Sign in" : "Create account"}
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <p className="mt-8 text-center text-sm text-night/45">
              {mode === "signin" ? "New to Phino AI? " : "Already have an account? "}
              <button
                onClick={() => {
                  setMode(mode === "signin" ? "signup" : "signin");
                  setError(null);
                }}
                className="font-medium text-brand-600 hover:text-brand-700"
              >
                {mode === "signin" ? "Create an account" : "Sign in"}
              </button>
            </p>
          </motion.div>
        </div>
      </div>
    </PageTransition>
  );
}
