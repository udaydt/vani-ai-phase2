import { Link } from "react-router-dom";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  PhoneCall,
  CheckCircle2,
  Clock,
  DollarSign,
  ArrowUpRight,
  AlertCircle,
  Loader2,
  Bot,
  Megaphone,
} from "lucide-react";
import { motion } from "framer-motion";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { Badge } from "@/components/ui/Badge";
import { StaggerGroup, StaggerItem } from "@/components/shared/AnimatedSection";
import { useApi } from "@/hooks/useApi";
import { userApi } from "@/lib/api";
import { formatDuration, timeAgo } from "@/lib/utils";

const sentimentTone: Record<string, "success" | "warning" | "danger"> = {
  positive: "success",
  neutral: "warning",
  negative: "danger",
};

const SENTIMENT_COLORS = { positive: "#22c55e", neutral: "#f5a623", negative: "#f43f5e" };

/** Week-over-week % change; undefined (chip hidden) when there's no prior data. */
function delta(current: number, previous: number): number | undefined {
  if (!previous) return undefined;
  return Math.round(((current - previous) / previous) * 100);
}

export default function Overview() {
  const { data: stats, loading, error, refetch } = useApi(() => userApi.overview(), []);
  const { data: campaigns } = useApi(() => userApi.listCampaigns(), []);
  const { data: calls } = useApi(() => userApi.listCalls(), []);

  if (loading) {
    return (
      <div className="grid place-items-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
      </div>
    );
  }
  if (error || !stats) {
    return (
      <div className="card-surface grid place-items-center gap-2 py-16 text-center">
        <AlertCircle className="h-7 w-7 text-rose-500" />
        <p className="text-sm text-night/60">{error ?? "Couldn't load your overview."}</p>
        <button className="btn-ghost mt-1" onClick={refetch}>Retry</button>
      </div>
    );
  }

  const running = (campaigns ?? []).filter((c) => c.status === "running");
  const recentCalls = (calls ?? []).slice(0, 6);
  const sentimentTotal =
    stats.sentiment.positive + stats.sentiment.neutral + stats.sentiment.negative;
  const sentimentSplit = (
    [
      { name: "Positive", key: "positive" as const },
      { name: "Neutral", key: "neutral" as const },
      { name: "Negative", key: "negative" as const },
    ] as const
  ).map((s) => ({
    name: s.name,
    value: sentimentTotal ? Math.round((stats.sentiment[s.key] / sentimentTotal) * 100) : 0,
    color: SENTIMENT_COLORS[s.key],
  }));

  return (
    <div>
      <PageHeader
        title="Overview"
        subtitle="Your outbound calling at a glance — last 7 days."
        actions={
          <Link to="/dashboard/outreach/new" className="btn-primary">
            Launch outreach
          </Link>
        }
      />

      <StaggerGroup className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          {
            label: "Calls placed",
            value: stats.callsPlaced,
            delta: delta(stats.callsPlaced, stats.callsPlacedPrev),
            icon: PhoneCall,
          },
          {
            label: "Connect rate",
            value: stats.connectRate,
            suffix: "%",
            decimals: 1,
            delta: delta(stats.connectRate, stats.connectRatePrev),
            icon: CheckCircle2,
          },
          {
            label: "Avg. duration",
            value: stats.avgDurationMinutes,
            suffix: "m",
            decimals: 1,
            delta: delta(stats.avgDurationMinutes, stats.avgDurationMinutesPrev),
            icon: Clock,
          },
          {
            label: "Spend",
            value: stats.spend,
            prefix: "$",
            decimals: stats.spend % 1 ? 2 : 0,
            delta: delta(stats.spend, stats.spendPrev),
            icon: DollarSign,
          },
        ].map((s) => (
          <StaggerItem key={s.label}>
            <StatCard {...s} />
          </StaggerItem>
        ))}
      </StaggerGroup>

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        {/* Call volume area chart */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="card-surface p-6 lg:col-span-2"
        >
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-semibold text-night">Call volume</h3>
              <p className="text-sm text-night/45">Dialed vs. connected</p>
            </div>
            <div className="flex gap-4 text-xs">
              <span className="flex items-center gap-1.5 text-night/60">
                <span className="h-2 w-2 rounded-full bg-brand-500" /> Dialed
              </span>
              <span className="flex items-center gap-1.5 text-night/60">
                <span className="h-2 w-2 rounded-full bg-glow-500" /> Connected
              </span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={stats.volume} margin={{ left: -20, right: 8 }}>
              <defs>
                <linearGradient id="g-calls" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f5a623" stopOpacity={0.5} />
                  <stop offset="100%" stopColor="#f5a623" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="g-conn" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fb923c" stopOpacity={0.5} />
                  <stop offset="100%" stopColor="#fb923c" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(20,20,26,0.08)" vertical={false} />
              <XAxis dataKey="day" stroke="rgba(20,20,26,0.45)" fontSize={12} tickLine={false} axisLine={false} />
              <YAxis stroke="rgba(20,20,26,0.45)" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  background: "rgba(255,255,255,0.98)",
                  border: "1px solid rgba(0,0,0,0.08)",
                  borderRadius: 12,
                  color: "#0e0f13",
                }}
              />
              <Area type="monotone" dataKey="calls" name="Dialed" stroke="#f5a623" strokeWidth={2} fill="url(#g-calls)" />
              <Area type="monotone" dataKey="connected" name="Connected" stroke="#fb923c" strokeWidth={2} fill="url(#g-conn)" />
            </AreaChart>
          </ResponsiveContainer>
        </motion.div>

        {/* Sentiment pie */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.18 }}
          className="card-surface p-6"
        >
          <h3 className="font-display text-lg font-semibold text-night">Sentiment</h3>
          <p className="text-sm text-night/45">Across completed calls</p>
          {sentimentTotal === 0 ? (
            <p className="py-16 text-center text-sm text-night/40">
              No analyzed calls yet — sentiment appears after your first completed calls.
            </p>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    data={sentimentSplit}
                    dataKey="value"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {sentimentSplit.map((s) => (
                      <Cell key={s.name} fill={s.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      background: "rgba(255,255,255,0.98)",
                      border: "1px solid rgba(0,0,0,0.08)",
                      borderRadius: 12,
                      color: "#0e0f13",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="mt-2 space-y-2">
                {sentimentSplit.map((s) => (
                  <div key={s.name} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-night/65">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                      {s.name}
                    </span>
                    <span className="text-night/80">{s.value}%</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </motion.div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        {/* Active campaigns */}
        <div className="card-surface p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-night">Active outreach</h3>
            <Link to="/dashboard/outreach" className="text-sm text-brand-600 hover:text-brand-700">
              View all
            </Link>
          </div>
          {running.length === 0 ? (
            <div className="grid place-items-center gap-2 py-10 text-center">
              <Megaphone className="h-6 w-6 text-night/25" />
              <p className="text-sm text-night/45">No outreach running right now.</p>
              <Link to="/dashboard/outreach/new" className="text-sm text-brand-600 hover:text-brand-700">
                Launch your first campaign →
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {running.map((c) => {
                const pct = c.totalContacts ? Math.round((c.dialed / c.totalContacts) * 100) : 0;
                return (
                  <div key={c.id} className="rounded-xl border border-night/[0.06] bg-ink-950/40 p-4">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-night">{c.name}</p>
                      <Badge tone="success" dot>running</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-night/40">{c.agentName}</p>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-night/[0.06]">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 1, ease: "easeOut" }}
                        className="h-full rounded-full bg-brand-gradient"
                      />
                    </div>
                    <div className="mt-2 flex justify-between text-xs text-night/50">
                      <span>{c.dialed.toLocaleString()} / {c.totalContacts.toLocaleString()} dialed</span>
                      <span>{pct}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent calls */}
        <div className="card-surface p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-night">Recent calls</h3>
            <Link to="/dashboard/conversations" className="text-sm text-brand-600 hover:text-brand-700">
              View all
            </Link>
          </div>
          {recentCalls.length === 0 ? (
            <div className="grid place-items-center gap-2 py-10 text-center">
              <PhoneCall className="h-6 w-6 text-night/25" />
              <p className="text-sm text-night/45">No calls yet.</p>
              <Link to="/dashboard/playground" className="text-sm text-brand-600 hover:text-brand-700">
                Try your agent in the Playground →
              </Link>
            </div>
          ) : (
            <div className="space-y-1">
              {recentCalls.map((c) => (
                <Link
                  key={c.id}
                  to="/dashboard/conversations"
                  className="flex items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-night/[0.03]"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-night/[0.04] text-night/60">
                    <Bot className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-night">{c.agentName || "Agent"}</p>
                    <p className="truncate text-xs text-night/40">{c.toNumber}</p>
                  </div>
                  {c.sentiment && sentimentTone[c.sentiment] ? (
                    <Badge tone={sentimentTone[c.sentiment]}>{c.sentiment}</Badge>
                  ) : (
                    <Badge tone="neutral">{c.status}</Badge>
                  )}
                  <span className="hidden w-12 text-right text-xs text-night/45 sm:block">
                    {formatDuration(c.durationSeconds)}
                  </span>
                  <span className="hidden w-16 text-right text-xs text-night/35 md:block">
                    {timeAgo(c.startedAt ?? c.createdAt)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* tiny banner */}
      <Link
        to="/dashboard/agents/new"
        className="mt-5 flex items-center justify-between rounded-2xl border border-brand-500/20 bg-gradient-to-r from-brand-500/[0.12] to-glow-500/[0.06] p-5 transition hover:border-brand-500/40"
      >
        <div className="flex items-center gap-4">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-gradient">
            <Bot className="h-5 w-5 text-night" />
          </span>
          <div>
            <p className="font-medium text-night">Build a new AI agent</p>
            <p className="text-sm text-night/50">Configure a persona, voice and prompt in minutes.</p>
          </div>
        </div>
        <ArrowUpRight className="h-5 w-5 text-brand-700" />
      </Link>
    </div>
  );
}
