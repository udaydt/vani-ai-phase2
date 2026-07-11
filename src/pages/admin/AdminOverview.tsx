import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Line,
  LineChart,
} from "recharts";
import { motion } from "framer-motion";
import { Users, Zap, DollarSign, ShieldCheck, PhoneCall, Radio, Clock, TrendingDown } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { Badge } from "@/components/ui/Badge";
import { StaggerGroup, StaggerItem } from "@/components/shared/AnimatedSection";
import { useApi } from "@/hooks/useApi";
import { adminApi } from "@/lib/api";
import { formatCurrency, formatNumber } from "@/lib/utils";

const SERVICE_LABELS: Record<string, string> = {
  livekit: "LiveKit (media/SIP)",
  vobiz: "Vobiz trunk",
  s3: "Recording storage",
  openai: "OpenAI (LLM)",
};

export default function AdminOverview() {
  const { data: stats } = useApi(() => adminApi.overview(), []);
  const { data: accounts } = useApi(() => adminApi.listAccounts({ pageSize: 50 }), []);
  const { data: health } = useApi(() => adminApi.platformHealth(), []);
  const { data: series } = useApi(() => adminApi.overviewSeries(6), []);

  const topTenants = (accounts?.items ?? [])
    .slice()
    .sort((a, b) => b.spend - a.spend)
    .slice(0, 5);

  const cards = [
    { label: "Active accounts", value: stats?.activeAccounts ?? 0, icon: Users },
    { label: "MRR", value: stats?.totalMrr ?? 0, prefix: "$", icon: DollarSign },
    { label: "Credits outstanding", value: stats?.creditsOutstanding ?? 0, icon: Zap },
    { label: "Credits consumed", value: stats?.creditsConsumed ?? 0, icon: TrendingDown },
    { label: "Total calls", value: stats?.totalCalls ?? 0, icon: PhoneCall },
    { label: "Live calls", value: stats?.activeCalls ?? 0, icon: Radio },
    { label: "Minutes used", value: stats?.totalMinutes ?? 0, icon: Clock },
    { label: "Total accounts", value: stats?.totalAccounts ?? 0, icon: Users },
  ];
  const allOk = health ? Object.values(health.services).every(Boolean) : true;

  return (
    <div>
      <PageHeader
        title="Platform Overview"
        subtitle="Phino AI — system-wide health, usage and revenue."
        actions={<Badge tone={allOk ? "success" : "warning"} dot>{allOk ? "All systems operational" : "Degraded"}</Badge>}
      />

      <StaggerGroup className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((s) => (
          <StaggerItem key={s.label}>
            <StatCard {...s} />
          </StaggerItem>
        ))}
      </StaggerGroup>

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        {/* Revenue bar chart — paid invoices per month */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="card-surface p-6 lg:col-span-2"
        >
          <h3 className="font-display text-lg font-semibold text-night">Revenue trend</h3>
          <p className="text-sm text-night/45">Paid invoices per month (USD)</p>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={series ?? []} margin={{ left: -10, right: 8, top: 16 }}>
              <defs>
                <linearGradient id="bar-rev" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f97316" />
                  <stop offset="100%" stopColor="#f5a623" />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(20,20,26,0.08)" vertical={false} />
              <XAxis dataKey="month" stroke="rgba(20,20,26,0.45)" fontSize={12} tickLine={false} axisLine={false} />
              <YAxis stroke="rgba(20,20,26,0.45)" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(v) => `$${formatNumber(v)}`} />
              <Tooltip
                cursor={{ fill: "rgba(255,255,255,0.04)" }}
                contentStyle={{ background: "rgba(255,255,255,0.98)", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 12, color: "#0e0f13" }}
                formatter={(v: number) => [formatCurrency(v), "Revenue"]}
              />
              <Bar dataKey="revenue" fill="url(#bar-rev)" radius={[6, 6, 0, 0]} maxBarSize={42} />
            </BarChart>
          </ResponsiveContainer>
        </motion.div>

        {/* Provider health */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.18 }}
          className="card-surface p-6"
        >
          <h3 className="font-display text-lg font-semibold text-night">Platform health</h3>
          <p className="text-sm text-night/45">Core service configuration</p>
          <div className="mt-4 space-y-2.5">
            {Object.entries(health?.services ?? {}).map(([key, ok]) => (
              <div key={key} className="flex items-center justify-between rounded-xl border border-night/[0.06] bg-ink-950/40 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <span className={"h-2.5 w-2.5 rounded-full " + (ok ? "bg-emerald-500" : "bg-night/20")} />
                  <span className="text-sm text-night/85">{SERVICE_LABELS[key] ?? key}</span>
                </div>
                <Badge tone={ok ? "success" : "neutral"} dot>{ok ? "configured" : "not set"}</Badge>
              </div>
            ))}
            {health && (
              <p className="pt-1 text-xs text-night/40">
                {health.activeCalls} live · {health.callsToday} calls today
              </p>
            )}
          </div>
        </motion.div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        {/* Usage line — real call minutes per month */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.22 }}
          className="card-surface p-6 lg:col-span-2"
        >
          <h3 className="font-display text-lg font-semibold text-night">Minutes processed</h3>
          <p className="text-sm text-night/45">Across all tenants</p>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={series ?? []} margin={{ left: -10, right: 8, top: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(20,20,26,0.08)" vertical={false} />
              <XAxis dataKey="month" stroke="rgba(20,20,26,0.45)" fontSize={12} tickLine={false} axisLine={false} />
              <YAxis stroke="rgba(20,20,26,0.45)" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} tickFormatter={(v) => formatNumber(v)} />
              <Tooltip contentStyle={{ background: "rgba(255,255,255,0.98)", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 12, color: "#0e0f13" }} />
              <Line type="monotone" dataKey="minutes" stroke="#fb923c" strokeWidth={2.5} dot={{ r: 3, fill: "#fb923c" }} />
            </LineChart>
          </ResponsiveContainer>
        </motion.div>

        {/* Top tenants — live from the API, by lifetime spend */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.26 }}
          className="card-surface p-6"
        >
          <h3 className="font-display text-lg font-semibold text-night">Top accounts</h3>
          <p className="text-sm text-night/45">By lifetime spend</p>
          <div className="mt-4 space-y-2">
            {topTenants.length === 0 ? (
              <p className="py-6 text-center text-sm text-night/40">No accounts yet.</p>
            ) : (
              topTenants.map((u, i) => (
                <div key={u.id} className="flex items-center gap-3">
                  <span className="w-4 text-sm font-semibold text-night/30">{i + 1}</span>
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-night/[0.06] text-xs font-semibold text-night">
                    {u.company.charAt(0)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-night/80">{u.company}</span>
                  <span className="text-sm font-medium text-night">{formatCurrency(u.spend)}</span>
                </div>
              ))
            )}
          </div>
        </motion.div>
      </div>

      {health && (
        <div
          className={
            "mt-5 flex items-center gap-3 rounded-2xl border p-4 text-sm " +
            (allOk
              ? "border-emerald-500/20 bg-emerald-500/[0.06] text-emerald-700"
              : "border-amber-500/20 bg-amber-500/[0.06] text-amber-700")
          }
        >
          <ShieldCheck className="h-5 w-5" />
          {allOk ? "All core services configured" : "Some core services are not configured"} ·{" "}
          {health.activeCalls} live call{health.activeCalls === 1 ? "" : "s"} · {health.callsToday} calls today
        </div>
      )}
    </div>
  );
}
