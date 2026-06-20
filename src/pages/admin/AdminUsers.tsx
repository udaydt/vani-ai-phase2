import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  Download,
  X,
  Ban,
  CheckCircle2,
  Zap,
  CalendarClock,
  Receipt,
  Plus,
  Loader2,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  LogIn,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { useApi } from "@/hooks/useApi";
import { adminApi, setUserToken, type AccountStatus, type Plan } from "@/lib/api";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";

const PAGE_SIZE = 25;

const statusTone: Record<string, "success" | "danger" | "warning" | "neutral"> = {
  active: "success",
  suspended: "danger",
  trial: "warning",
};
const planTone: Record<string, "brand" | "info" | "neutral"> = {
  Enterprise: "brand",
  Scale: "info",
  Launch: "neutral",
};

const filters = ["All", "Active", "Trial", "Suspended"] as const;

function usage(used: number, included: number): number {
  return included ? Math.min(Math.round((used / included) * 100), 100) : 0;
}

export default function AdminUsers() {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]>("All");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // debounce search
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 300);
    return () => clearTimeout(t);
  }, [query]);

  // reset to page 1 when filters change
  useEffect(() => {
    setPage(1);
  }, [filter, debounced]);

  const plansQuery = useApi(() => adminApi.listPlans(), []);

  const { data, loading, error, refetch } = useApi(
    () =>
      adminApi.listAccounts({
        status: filter.toLowerCase(),
        q: debounced,
        page,
        pageSize: PAGE_SIZE,
      }),
    [filter, debounced, page]
  );

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div>
      <PageHeader
        title="Accounts"
        subtitle="Every customer workspace — subscriptions, credits and account health."
        actions={
          <button className="btn-ghost">
            <Download className="h-4 w-4" /> Export
          </button>
        }
      />

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1 rounded-xl border border-night/10 bg-white p-1 shadow-sm">
          {filters.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={
                "relative rounded-lg px-3.5 py-1.5 text-sm font-semibold transition " +
                (filter === f ? "text-night" : "text-night/45 hover:text-night/80")
              }
            >
              {filter === f && (
                <motion.span layoutId="admin-acct-filter" className="absolute inset-0 rounded-lg bg-brand-100" />
              )}
              <span className="relative">{f}</span>
            </button>
          ))}
        </div>
        <div className="relative sm:w-72">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-night/30" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="input-field pl-10"
            placeholder="Search accounts…"
          />
        </div>
      </div>

      <div className="card-surface overflow-hidden">
        {error ? (
          <div className="flex items-center gap-3 px-5 py-12 text-sm text-rose-600">
            <AlertCircle className="h-5 w-5" />
            <div>
              <p className="font-semibold">Couldn't load accounts</p>
              <p className="text-night/50">{error}</p>
            </div>
            <button onClick={refetch} className="btn-ghost ml-auto">Retry</button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-night/10 text-left text-xs uppercase tracking-wider text-night/40">
                  <th className="px-5 py-3 font-medium">Account</th>
                  <th className="px-5 py-3 font-medium">Plan</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Credits</th>
                  <th className="px-5 py-3 font-medium">Usage</th>
                  <th className="px-5 py-3 font-medium">MRR</th>
                  <th className="px-5 py-3 font-medium">Renews</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody>
                {loading && !data ? (
                  Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i} className="border-b border-night/[0.05] last:border-0">
                      <td className="px-5 py-4" colSpan={8}>
                        <div className="h-6 w-full animate-pulse rounded bg-night/[0.05]" />
                      </td>
                    </tr>
                  ))
                ) : data && data.items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-12 text-center text-night/45">
                      No accounts match your filters.
                    </td>
                  </tr>
                ) : (
                  data?.items.map((u, i) => {
                    const pct = usage(u.minutesUsed, u.minutesIncluded);
                    return (
                      <motion.tr
                        key={u.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: Math.min(i * 0.03, 0.3) }}
                        onClick={() => setSelectedId(u.id)}
                        className="cursor-pointer border-b border-night/[0.05] transition hover:bg-brand-50/50 last:border-0"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-gradient text-sm font-bold text-night">
                              {u.company.charAt(0)}
                            </span>
                            <div>
                              <p className="font-semibold text-night">{u.company}</p>
                              <p className="text-xs text-night/40">{u.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3.5"><Badge tone={planTone[u.plan] ?? "neutral"}>{u.plan}</Badge></td>
                        <td className="px-5 py-3.5"><Badge tone={statusTone[u.status] ?? "neutral"} dot>{u.status}</Badge></td>
                        <td className="px-5 py-3.5 font-semibold tabular-nums text-night">{u.credits.toLocaleString()}</td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-night/[0.07]">
                              <div
                                className={cn("h-full rounded-full", pct > 90 ? "bg-rose-500" : "bg-brand-gradient")}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-xs tabular-nums text-night/50">{pct}%</span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 font-semibold tabular-nums text-night">{formatCurrency(u.mrr)}</td>
                        <td className="px-5 py-3.5 text-night/50">
                          {u.renewsAt
                            ? new Date(u.renewsAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })
                            : "—"}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <ChevronRight className="ml-auto h-4 w-4 text-night/30" />
                        </td>
                      </motion.tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {data && data.total > 0 && (
          <div className="flex items-center justify-between border-t border-night/[0.07] px-5 py-3 text-sm text-night/50">
            <span>
              {data.total} account{data.total === 1 ? "" : "s"} · page {page} of {totalPages}
            </span>
            <div className="flex gap-1.5">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="grid h-8 w-8 place-items-center rounded-lg border border-night/10 text-night/60 transition hover:bg-night/[0.04] disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="grid h-8 w-8 place-items-center rounded-lg border border-night/10 text-night/60 transition hover:bg-night/[0.04] disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      <AnimatePresence>
        {selectedId && (
          <ManageDrawer
            accountId={selectedId}
            plans={plansQuery.data ?? []}
            onClose={() => setSelectedId(null)}
            onChanged={refetch}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function ManageDrawer({
  accountId,
  plans,
  onClose,
  onChanged,
}: {
  accountId: string;
  plans: Plan[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const { data: account, loading, error, refetch } = useApi(
    () => adminApi.getAccount(accountId),
    [accountId]
  );

  const [selectedPlan, setSelectedPlan] = useState<string>("");
  const [grant, setGrant] = useState("");
  const [busy, setBusy] = useState<null | "plan" | "credits" | "status" | "impersonate">(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (account) setSelectedPlan(account.planCode);
  }, [account]);

  async function run(kind: "plan" | "credits" | "status" | "impersonate", fn: () => Promise<unknown>) {
    setBusy(kind);
    setActionError(null);
    try {
      await fn();
      refetch();
      onChanged();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Action failed");
    } finally {
      setBusy(null);
    }
  }

  const suspended = account?.status === "suspended";
  const pct = account ? usage(account.minutesUsed, account.minutesIncluded) : 0;

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-40 bg-night/40 backdrop-blur-sm"
      />
      <motion.div
        initial={{ x: 520 }}
        animate={{ x: 0 }}
        exit={{ x: 520 }}
        transition={{ type: "spring", stiffness: 320, damping: 34 }}
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col border-l border-night/10 bg-white"
      >
        {loading && !account ? (
          <div className="grid flex-1 place-items-center">
            <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
          </div>
        ) : error || !account ? (
          <div className="grid flex-1 place-items-center p-6 text-center">
            <div>
              <AlertCircle className="mx-auto h-6 w-6 text-rose-500" />
              <p className="mt-2 text-sm text-night/60">{error ?? "Account not found"}</p>
              <button onClick={onClose} className="btn-ghost mt-4">Close</button>
            </div>
          </div>
        ) : (
          <>
            {/* header */}
            <div className="flex items-center gap-3 border-b border-night/[0.07] px-5 py-4">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-gradient text-base font-bold text-night">
                {account.company.charAt(0)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg font-bold text-night">{account.company}</p>
                <p className="truncate text-xs text-night/45">{account.name} · {account.email}</p>
              </div>
              <Badge tone={statusTone[account.status] ?? "neutral"} dot>{account.status}</Badge>
              <button onClick={onClose} className="ml-1 text-night/50 hover:text-night">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto p-5">
              {actionError && (
                <p className="rounded-lg border border-rose-500/20 bg-rose-500/[0.06] px-3 py-2 text-sm text-rose-600">
                  {actionError}
                </p>
              )}

              {/* usage */}
              <div className="grid grid-cols-3 gap-2">
                <DrawerStat label="Minutes used" value={formatNumber(account.minutesUsed)} />
                <DrawerStat label="Agents" value={String(account.agents)} />
                <DrawerStat label="Lifetime spend" value={formatCurrency(account.spend)} />
              </div>
              <div>
                <div className="mb-1.5 flex justify-between text-xs text-night/50">
                  <span>Plan usage</span>
                  <span>{formatNumber(account.minutesUsed)} / {formatNumber(account.minutesIncluded)} min</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-night/[0.07]">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.8 }}
                    className={cn("h-full rounded-full", pct > 90 ? "bg-rose-500" : "bg-brand-gradient")}
                  />
                </div>
              </div>

              {/* plan management */}
              <div>
                <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-night/40">Subscription plan</p>
                <div className="grid grid-cols-3 gap-2">
                  {plans.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setSelectedPlan(p.id)}
                      className={cn(
                        "rounded-xl border p-3 text-left transition",
                        selectedPlan === p.id
                          ? "border-brand-400 bg-brand-50 shadow-glow"
                          : "border-night/10 hover:border-night/25"
                      )}
                    >
                      <p className="text-sm font-bold text-night">{p.name}</p>
                      <p className="mt-0.5 text-xs text-night/45">
                        {p.price}
                        <span className="text-[10px]">{p.id !== "enterprise" ? "/mo" : ""}</span>
                      </p>
                      <p className="mt-1 text-[10px] text-night/40">{p.minutes}</p>
                    </button>
                  ))}
                </div>
                {selectedPlan && selectedPlan !== account.planCode && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-2.5 flex items-center justify-between rounded-xl border border-brand-400/40 bg-brand-50 px-3.5 py-2.5"
                  >
                    <span className="text-xs font-medium text-night/70">
                      Change to <b>{plans.find((p) => p.id === selectedPlan)?.name ?? selectedPlan}</b>
                    </span>
                    <button
                      disabled={busy === "plan"}
                      onClick={() => run("plan", () => adminApi.changePlan(account.id, selectedPlan))}
                      className="btn-primary px-3 py-1.5 text-xs disabled:opacity-60"
                    >
                      {busy === "plan" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Apply"}
                    </button>
                  </motion.div>
                )}
              </div>

              {/* credits */}
              <div>
                <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-night/40">Credits</p>
                <div className="flex items-center justify-between rounded-xl border border-night/[0.07] bg-ink-800 px-4 py-3">
                  <span className="flex items-center gap-2 text-sm text-night/60">
                    <Zap className="h-4 w-4 text-brand-500" /> Balance
                  </span>
                  <span className="font-display text-xl font-bold tabular-nums text-night">
                    {account.credits.toLocaleString()}
                  </span>
                </div>
                <div className="mt-2.5 flex gap-2">
                  <input
                    value={grant}
                    onChange={(e) => setGrant(e.target.value.replace(/[^0-9]/g, ""))}
                    className="input-field py-2"
                    placeholder="Amount, e.g. 500"
                  />
                  <button
                    disabled={!grant || busy === "credits"}
                    onClick={() =>
                      run("credits", async () => {
                        await adminApi.grantCredits(account.id, parseInt(grant, 10), "Admin grant");
                        setGrant("");
                      })
                    }
                    className="btn-primary shrink-0 px-4 py-2 text-xs disabled:opacity-60"
                  >
                    {busy === "credits" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <><Plus className="h-3.5 w-3.5" /> Grant</>
                    )}
                  </button>
                </div>

                {account.transactions.length > 0 && (
                  <div className="mt-3 space-y-1">
                    {account.transactions.slice(0, 4).map((t) => (
                      <div key={t.id} className="flex items-center gap-2 rounded-lg px-1 py-1 text-xs">
                        <span
                          className={cn(
                            "font-mono font-semibold tabular-nums",
                            t.amount >= 0 ? "text-emerald-600" : "text-rose-600"
                          )}
                        >
                          {t.amount >= 0 ? "+" : ""}{t.amount}
                        </span>
                        <span className="flex-1 truncate text-night/55">{t.reason || t.kind}</span>
                        <span className="tabular-nums text-night/35">→ {t.balanceAfter}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* renewal + invoices */}
              <div>
                <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-night/40">Billing</p>
                <div className="flex items-center gap-2.5 rounded-xl border border-night/[0.07] px-4 py-3 text-sm text-night/65">
                  <CalendarClock className="h-4 w-4 text-night/40" />
                  {account.renewsAt
                    ? `Renews ${new Date(account.renewsAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`
                    : "No renewal scheduled"}
                </div>
                {account.invoices.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    {account.invoices.slice(0, 4).map((inv) => (
                      <div key={inv.id} className="flex items-center gap-3 rounded-xl border border-night/[0.06] px-4 py-2.5 text-sm">
                        <Receipt className="h-4 w-4 text-night/35" />
                        <span className="flex-1 font-mono text-xs text-night/60">{inv.number}</span>
                        <span className="font-semibold tabular-nums text-night">{formatCurrency(inv.amount)}</span>
                        <Badge tone="success">{inv.status}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* impersonate (support login-as) */}
              <div className="rounded-2xl border border-night/[0.08] bg-ink-800 p-4">
                <p className="text-sm font-bold text-night">Log in as customer</p>
                <p className="mt-1 text-xs text-night/50">
                  Open this workspace's dashboard in a new tab to diagnose an issue. The action is audit-logged.
                </p>
                <button
                  disabled={busy === "impersonate"}
                  onClick={() =>
                    run("impersonate", async () => {
                      const res = await adminApi.impersonate(account.id);
                      setUserToken(res.accessToken);
                      window.open("/dashboard", "_blank");
                    })
                  }
                  className="mt-3 inline-flex items-center gap-2 rounded-xl border border-night/15 bg-white px-4 py-2 text-xs font-bold text-night transition hover:bg-night/[0.04] active:scale-[0.98] disabled:opacity-60"
                >
                  {busy === "impersonate" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogIn className="h-3.5 w-3.5" />}
                  Open customer dashboard
                </button>
              </div>

              {/* danger zone */}
              <div className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.04] p-4">
                <p className="text-sm font-bold text-night">
                  {suspended ? "Reactivate account" : "Suspend account"}
                </p>
                <p className="mt-1 text-xs text-night/50">
                  {suspended
                    ? "Restore calling access and dashboard login for this workspace."
                    : "Stops all outreach and blocks dashboard access. Data is preserved."}
                </p>
                <button
                  disabled={busy === "status"}
                  onClick={() =>
                    run("status", () =>
                      adminApi.setStatus(account.id, (suspended ? "active" : "suspended") as AccountStatus)
                    )
                  }
                  className={cn(
                    "mt-3 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white transition active:scale-[0.98] disabled:opacity-60",
                    suspended ? "bg-emerald-500 hover:bg-emerald-600" : "bg-rose-500 hover:bg-rose-600"
                  )}
                >
                  {busy === "status" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : suspended ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <Ban className="h-3.5 w-3.5" />
                  )}
                  {suspended ? "Reactivate" : "Suspend"}
                </button>
              </div>
            </div>
          </>
        )}
      </motion.div>
    </>
  );
}

function DrawerStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-night/[0.07] bg-ink-800 p-3 text-center">
      <p className="font-display text-lg font-bold text-night">{value}</p>
      <p className="text-[11px] text-night/45">{label}</p>
    </div>
  );
}
