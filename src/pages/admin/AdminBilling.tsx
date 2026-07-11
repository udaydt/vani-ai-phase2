import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { motion } from "framer-motion";
import { DollarSign, Receipt, TrendingDown, Zap } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { Badge } from "@/components/ui/Badge";
import { StaggerGroup, StaggerItem } from "@/components/shared/AnimatedSection";
import { useApi } from "@/hooks/useApi";
import { adminApi } from "@/lib/api";
import { formatCurrency, formatNumber, timeAgo } from "@/lib/utils";

const invoiceTone = { paid: "success", open: "warning", void: "neutral" } as const;

export default function AdminBilling() {
  const { data: stats } = useApi(() => adminApi.overview(), []);
  const { data: series } = useApi(() => adminApi.overviewSeries(6), []);
  const { data: invoices } = useApi(() => adminApi.listInvoices({ pageSize: 10 }), []);

  return (
    <div>
      <PageHeader
        title="Billing"
        subtitle="Platform-wide revenue, credits and invoices."
      />

      <StaggerGroup className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: "MRR", value: stats?.totalMrr ?? 0, prefix: "$", icon: DollarSign },
          { label: "Credits outstanding", value: stats?.creditsOutstanding ?? 0, icon: Zap },
          { label: "Credits consumed", value: stats?.creditsConsumed ?? 0, icon: TrendingDown },
          { label: "Invoices", value: invoices?.total ?? 0, icon: Receipt },
        ].map((s) => (
          <StaggerItem key={s.label}>
            <StatCard {...s} />
          </StaggerItem>
        ))}
      </StaggerGroup>

      <div className="mt-5 card-surface p-6">
        <h3 className="font-display text-lg font-semibold text-night">Revenue trend</h3>
        <p className="text-sm text-night/45">Paid invoices per month (USD)</p>
        <ResponsiveContainer width="100%" height={280}>
          <AreaChart data={series ?? []} margin={{ left: -10, right: 8, top: 16 }}>
            <defs>
              <linearGradient id="rev-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f5a623" stopOpacity={0.5} />
                <stop offset="100%" stopColor="#f5a623" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(20,20,26,0.08)" vertical={false} />
            <XAxis dataKey="month" stroke="rgba(20,20,26,0.45)" fontSize={12} tickLine={false} axisLine={false} />
            <YAxis stroke="rgba(20,20,26,0.45)" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(v) => `$${formatNumber(v)}`} />
            <Tooltip
              contentStyle={{ background: "rgba(255,255,255,0.98)", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 12, color: "#0e0f13" }}
              formatter={(v: number) => [formatCurrency(v), "Revenue"]}
            />
            <Area type="monotone" dataKey="revenue" stroke="#f5a623" strokeWidth={2.5} fill="url(#rev-area)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-5 card-surface overflow-hidden">
        <div className="border-b border-night/10 px-5 py-4">
          <h3 className="font-display text-lg font-semibold text-night">Recent invoices</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-night/10 text-left text-xs uppercase tracking-wider text-night/40">
                <th className="px-5 py-3 font-medium">Invoice</th>
                <th className="px-5 py-3 font-medium">Tenant</th>
                <th className="px-5 py-3 font-medium">Period</th>
                <th className="px-5 py-3 font-medium">Amount</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium">Issued</th>
              </tr>
            </thead>
            <tbody>
              {(invoices?.items ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-night/40">
                    No invoices yet.
                  </td>
                </tr>
              ) : (
                (invoices?.items ?? []).map((inv, i) => (
                  <motion.tr
                    key={inv.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: Math.min(i * 0.05, 0.5) }}
                    className="border-b border-night/[0.05] transition hover:bg-night/[0.03] last:border-0"
                  >
                    <td className="px-5 py-3 font-mono text-night/80">{inv.number}</td>
                    <td className="px-5 py-3 text-night/70">{inv.company}</td>
                    <td className="px-5 py-3 text-night/55">{inv.periodLabel || "—"}</td>
                    <td className="px-5 py-3 font-medium text-night">{formatCurrency(inv.amount)}</td>
                    <td className="px-5 py-3">
                      <Badge tone={invoiceTone[inv.status as keyof typeof invoiceTone] ?? "neutral"} dot>
                        {inv.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-night/45">{timeAgo(inv.issuedAt)}</td>
                  </motion.tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
