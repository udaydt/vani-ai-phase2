import { motion } from "framer-motion";
import { Check, Pencil, Users, TrendingUp, Sparkles, Loader2, AlertCircle } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { StaggerGroup, StaggerItem } from "@/components/shared/AnimatedSection";
import { useApi } from "@/hooks/useApi";
import { adminApi } from "@/lib/api";
import { cn, formatCurrency } from "@/lib/utils";

export default function AdminPlans() {
  const { data: plans, loading, error, refetch } = useApi(() => adminApi.listPlans(), []);

  const totalMrr = plans?.reduce((s, p) => s + p.mrr, 0) ?? 0;
  const totalSubs = plans?.reduce((s, p) => s + p.subscribers, 0) ?? 0;

  return (
    <div>
      <PageHeader
        title="Plans"
        subtitle="The subscription catalog every account subscribes to."
        actions={
          plans ? <Badge tone="info" dot>{totalSubs.toLocaleString()} subscribers</Badge> : undefined
        }
      />

      {loading && !plans ? (
        <div className="grid place-items-center py-24">
          <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
        </div>
      ) : error ? (
        <div className="card-surface flex items-center gap-3 p-8 text-sm text-rose-600">
          <AlertCircle className="h-5 w-5" />
          <div>
            <p className="font-semibold">Couldn't load plans</p>
            <p className="text-night/50">{error}</p>
          </div>
          <button onClick={refetch} className="btn-ghost ml-auto">Retry</button>
        </div>
      ) : (
        <>
          <StaggerGroup className="grid gap-5 lg:grid-cols-3">
            {plans?.map((p) => {
              const share = totalMrr ? Math.round((p.mrr / totalMrr) * 100) : 0;
              return (
                <StaggerItem key={p.id}>
                  <motion.div
                    whileHover={{ y: -5 }}
                    transition={{ type: "spring", stiffness: 300, damping: 24 }}
                    className={cn(
                      "relative flex h-full flex-col rounded-3xl border bg-white p-6 shadow-card",
                      p.popular ? "border-brand-400/60" : "border-night/[0.08]"
                    )}
                  >
                    {p.popular && (
                      <span className="absolute -top-3 left-6 flex items-center gap-1 rounded-full bg-brand-gradient px-3 py-1 text-[11px] font-bold text-night shadow-glow">
                        <Sparkles className="h-3 w-3" /> Best seller
                      </span>
                    )}

                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="font-display text-lg font-bold text-night">{p.name}</h3>
                        <div className="mt-1 flex items-end gap-1">
                          <span className="font-display text-3xl font-bold text-night">{p.price}</span>
                          <span className="mb-1 text-xs text-night/40">{p.priceNote}</span>
                        </div>
                      </div>
                      <button className="grid h-9 w-9 place-items-center rounded-xl border border-night/10 text-night/45 transition hover:border-brand-400 hover:text-night">
                        <Pencil className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <div className="rounded-xl border border-night/[0.07] bg-ink-800 p-3">
                        <Users className="h-3.5 w-3.5 text-brand-600" />
                        <p className="mt-1.5 font-display text-xl font-bold text-night">
                          {p.subscribers.toLocaleString()}
                        </p>
                        <p className="text-[11px] text-night/45">Subscribers</p>
                      </div>
                      <div className="rounded-xl border border-night/[0.07] bg-ink-800 p-3">
                        <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
                        <p className="mt-1.5 font-display text-xl font-bold text-night">
                          {formatCurrency(p.mrr)}
                        </p>
                        <p className="text-[11px] text-night/45">MRR · {share}% of total</p>
                      </div>
                    </div>

                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-night/[0.06]">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${share}%` }}
                        transition={{ duration: 0.9, ease: "easeOut" }}
                        className="h-full rounded-full bg-brand-gradient"
                      />
                    </div>

                    <p className="mt-4 text-[11px] font-bold uppercase tracking-wider text-night/35">
                      Includes · {p.minutes}
                    </p>
                    <ul className="mt-2 flex-1 space-y-2">
                      {p.features.map((f) => (
                        <li key={f} className="flex items-center gap-2 text-sm text-night/65">
                          <Check className="h-3.5 w-3.5 shrink-0 text-brand-600" strokeWidth={3} />
                          {f}
                        </li>
                      ))}
                    </ul>
                  </motion.div>
                </StaggerItem>
              );
            })}
          </StaggerGroup>

          <div className="mt-6 flex items-center justify-between rounded-2xl border border-night/[0.07] bg-white px-6 py-4 shadow-sm">
            <div>
              <p className="font-bold text-night">Total subscription revenue</p>
              <p className="text-sm text-night/45">Across all paid plans, this month</p>
            </div>
            <p className="font-display text-3xl font-bold text-night">{formatCurrency(totalMrr)}</p>
          </div>
        </>
      )}
    </div>
  );
}
