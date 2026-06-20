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
  Bot,
} from "lucide-react";
import { motion } from "framer-motion";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { Badge } from "@/components/ui/Badge";
import { StaggerGroup, StaggerItem } from "@/components/shared/AnimatedSection";
import { callVolumeSeries, sentimentSplit, campaigns, callLogs } from "@/lib/mockData";
import { formatDuration, timeAgo } from "@/lib/utils";

const sentimentTone: Record<string, "success" | "warning" | "danger"> = {
  positive: "success",
  neutral: "warning",
  negative: "danger",
};

export default function Overview() {
  return (
    <div>
      <PageHeader
        title="Overview"
        subtitle="Your outbound calling at a glance — last 7 days."
        actions={
          <>
            <button className="btn-ghost">Export</button>
            <Link to="/dashboard/outreach/new" className="btn-primary">
              Launch outreach
            </Link>
          </>
        }
      />

      <StaggerGroup className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: "Calls placed", value: 18420, delta: 12, icon: PhoneCall },
          { label: "Connect rate", value: 64.2, suffix: "%", decimals: 1, delta: 4, icon: CheckCircle2 },
          { label: "Avg. duration", value: 2.3, suffix: "m", decimals: 1, delta: -2, icon: Clock },
          { label: "Spend", value: 1284, prefix: "$", delta: 8, icon: DollarSign },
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
            <AreaChart data={callVolumeSeries} margin={{ left: -20, right: 8 }}>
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
              <YAxis stroke="rgba(20,20,26,0.45)" fontSize={12} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  background: "rgba(255,255,255,0.98)",
                  border: "1px solid rgba(0,0,0,0.08)",
                  borderRadius: 12,
                  color: "#0e0f13",
                }}
              />
              <Area type="monotone" dataKey="calls" stroke="#f5a623" strokeWidth={2} fill="url(#g-calls)" />
              <Area type="monotone" dataKey="connected" stroke="#fb923c" strokeWidth={2} fill="url(#g-conn)" />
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
          <div className="space-y-3">
            {campaigns.filter((c) => c.status === "running").map((c) => {
              const pct = Math.round((c.dialed / c.totalContacts) * 100);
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
        </div>

        {/* Recent calls */}
        <div className="card-surface p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-night">Recent calls</h3>
            <Link to="/dashboard/conversations" className="text-sm text-brand-600 hover:text-brand-700">
              View all
            </Link>
          </div>
          <div className="space-y-1">
            {callLogs.slice(0, 6).map((c) => (
              <div
                key={c.id}
                className="flex items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-night/[0.03]"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-night/[0.04] text-night/60">
                  <Bot className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-night">{c.contactName}</p>
                  <p className="truncate text-xs text-night/40">{c.phone}</p>
                </div>
                <Badge tone={sentimentTone[c.sentiment]}>{c.sentiment}</Badge>
                <span className="hidden w-12 text-right text-xs text-night/45 sm:block">
                  {formatDuration(c.duration)}
                </span>
                <span className="hidden w-16 text-right text-xs text-night/35 md:block">
                  {timeAgo(c.startedAt)}
                </span>
              </div>
            ))}
          </div>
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
