import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { User, KeyRound, CreditCard, Users, Copy, Check, ArrowRight, Loader2, Plus, AlertCircle, Wallet } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { useApi } from "@/hooks/useApi";
import { userApi } from "@/lib/api";
import { useUserAuth } from "@/lib/userAuth";
import { cn, formatNumber } from "@/lib/utils";

const tabs = [
  { id: "profile", label: "Profile", icon: User },
  { id: "keys", label: "Provider Keys", icon: KeyRound },
  { id: "billing", label: "Billing", icon: CreditCard },
  { id: "team", label: "Team", icon: Users },
] as const;
type TabId = (typeof tabs)[number]["id"];

export default function Settings() {
  const [tab, setTab] = useState<TabId>("profile");

  return (
    <div>
      <PageHeader title="Settings" subtitle="Manage your workspace, keys and team." />

      <div className="grid gap-6 lg:grid-cols-[200px_1fr]">
        <div className="flex gap-1 overflow-x-auto lg:flex-col">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition",
                tab === t.id ? "bg-night/[0.06] text-night" : "text-night/50 hover:text-night"
              )}
            >
              <t.icon className="h-4 w-4" /> {t.label}
            </button>
          ))}
        </div>

        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
        >
          {tab === "profile" && <ProfileTab />}
          {tab === "keys" && <KeysTab />}
          {tab === "billing" && <BillingTab />}
          {tab === "team" && <TeamTab />}
        </motion.div>
      </div>
    </div>
  );
}

function ProfileTab() {
  const { user, workspace } = useUserAuth();
  return (
    <div className="card-surface max-w-2xl p-6">
      <h3 className="font-display text-lg font-semibold text-night">Workspace profile</h3>
      <div className="mt-5 flex items-center gap-4">
        <span className="grid h-16 w-16 place-items-center rounded-2xl bg-brand-gradient text-2xl font-semibold text-night">
          {(workspace?.company ?? "W").charAt(0)}
        </span>
        <button className="btn-ghost">Change avatar</button>
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Field label="Full name" value={user?.name ?? ""} />
        <Field label="Email" value={user?.email ?? ""} />
        <Field label="Company" value={workspace?.company ?? ""} />
        <Field label="Role" value={user?.role ?? ""} />
      </div>
      <p className="mt-4 text-xs text-night/40">Profile editing arrives with workspace settings — coming soon.</p>
    </div>
  );
}

function KeysTab() {
  const { data: conns, loading } = useApi(() => userApi.listConnections(), []);
  return (
    <div className="space-y-4">
      <div className="card-surface p-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-semibold text-night">Provider API keys</h3>
            <p className="mt-1 text-sm text-night/50">Bring your own keys for each provider in your voice pipeline.</p>
          </div>
          <Link to="/dashboard/connections" className="btn-ghost">
            Manage <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading && !conns ? (
          <div className="grid place-items-center py-8"><Loader2 className="h-5 w-5 animate-spin text-brand-500" /></div>
        ) : (conns?.length ?? 0) === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-night/[0.12] p-8 text-center text-sm text-night/45">
            No provider keys yet. Add them under <Link to="/dashboard/connections" className="text-brand-600">Connections</Link>.
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {conns!.map((c) => (
              <div key={c.id} className="flex items-center gap-3 rounded-xl border border-night/[0.06] bg-ink-800 p-4">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium capitalize text-night">{c.provider}</p>
                  <p className="text-[11px] uppercase tracking-wider text-night/35">{c.category}</p>
                </div>
                <span className="font-mono text-xs text-night/50">••••{c.secretLast4}</span>
                <Badge tone="success" dot>connected</Badge>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function BillingTab() {
  const { refresh } = useUserAuth();
  const { data: summary, loading, error, refetch } = useApi(() => userApi.billingSummary(), []);
  const [busy, setBusy] = useState(false);

  async function topUp(credits: number) {
    setBusy(true);
    try {
      await userApi.topUp(credits);
      await refresh();
      refetch();
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <div className="grid place-items-center py-16"><Loader2 className="h-6 w-6 animate-spin text-brand-500" /></div>;
  }
  if (error || !summary) {
    return (
      <div className="card-surface grid place-items-center gap-2 py-12 text-center">
        <AlertCircle className="h-6 w-6 text-rose-500" />
        <p className="text-sm text-night/60">{error ?? "Couldn't load billing"}</p>
        <button className="btn-ghost mt-1" onClick={refetch}>Retry</button>
      </div>
    );
  }

  const pct = summary.minutesIncluded
    ? Math.min(Math.round((summary.minutesUsed / summary.minutesIncluded) * 100), 100)
    : 0;

  return (
    <div className="space-y-4">
      {/* Plan + balance */}
      <div className="card-surface flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm text-night/50">Current plan</p>
          <p className="font-display text-2xl font-semibold text-night">{summary.plan}</p>
          <p className="mt-1 text-sm capitalize text-night/45">{summary.status}</p>
        </div>
        <div className="text-right">
          <p className="flex items-center justify-end gap-1.5 text-sm text-night/50"><Wallet className="h-4 w-4" /> Credit balance</p>
          <p className={cn("font-display text-3xl font-bold", summary.lowBalance ? "text-rose-600" : "text-night")}>
            {summary.balance.toLocaleString()}
          </p>
          <p className="text-xs text-night/40">1 credit ≈ 1 minute · ${(summary.centsPerMinute / 100).toFixed(2)}/min</p>
        </div>
      </div>

      {summary.lowBalance && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4" /> Low balance — calls are paused until you top up.
        </div>
      )}

      {/* Top up */}
      <div className="card-surface p-6">
        <p className="mb-3 text-sm font-medium text-night/70">Top up credits</p>
        <div className="flex flex-wrap gap-2">
          {[100, 500, 2000].map((n) => (
            <button key={n} onClick={() => topUp(n)} disabled={busy} className="btn-ghost disabled:opacity-50">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} {n.toLocaleString()}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-night/40">Dev top-up — grants credits instantly. A real payment gateway plugs in here.</p>
      </div>

      {/* Minutes usage */}
      <div className="card-surface p-6">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm text-night/60">Call minutes used</p>
          <p className="text-sm text-night/80">{formatNumber(summary.minutesUsed)} / {formatNumber(summary.minutesIncluded)}</p>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-night/[0.06]">
          <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 1 }}
            className="h-full rounded-full bg-brand-gradient" />
        </div>
      </div>

      {/* Ledger */}
      <div className="card-surface overflow-hidden">
        <p className="border-b border-night/[0.07] px-5 py-3 text-sm font-medium text-night/70">Recent transactions</p>
        {summary.transactions.length === 0 ? (
          <p className="px-5 py-6 text-sm text-night/45">No transactions yet.</p>
        ) : (
          <div>
            {summary.transactions.map((t) => (
              <div key={t.id} className="flex items-center justify-between border-b border-night/[0.05] px-5 py-2.5 text-sm last:border-0">
                <div className="min-w-0">
                  <p className="truncate text-night/75">{t.reason || t.kind}</p>
                  <p className="text-[11px] capitalize text-night/40">{t.kind}</p>
                </div>
                <div className="text-right">
                  <p className={cn("font-mono font-semibold", t.amount < 0 ? "text-rose-600" : "text-emerald-600")}>
                    {t.amount > 0 ? "+" : ""}{t.amount.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-night/40">bal {t.balanceAfter.toLocaleString()}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function TeamTab() {
  const { user } = useUserAuth();
  return (
    <div className="card-surface p-6">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-display text-lg font-semibold text-night">Team members</h3>
        <button className="btn-primary py-2" disabled>Invite (soon)</button>
      </div>
      <div className="space-y-2">
        <div className="flex items-center gap-3 rounded-xl border border-night/[0.06] bg-ink-800 px-4 py-3">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-gradient text-sm font-semibold text-night">
            {(user?.name ?? "Y").charAt(0)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-night">{user?.name ?? "You"}</p>
            <p className="truncate text-xs text-night/40">{user?.email ?? ""}</p>
          </div>
          <Badge tone="brand" className="capitalize">{user?.role ?? "owner"}</Badge>
        </div>
      </div>
    </div>
  );
}

/* shared */
function Field({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <label className="mb-1.5 block text-sm text-night/60">{label}</label>
      <div className="relative">
        <input className="input-field pr-10 capitalize" defaultValue={value} readOnly />
        <button
          onClick={() => {
            navigator.clipboard?.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
          }}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-night/35 hover:text-night"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}
