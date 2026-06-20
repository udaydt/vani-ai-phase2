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
import { DollarSign, TrendingUp, Receipt, Wallet } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { Badge } from "@/components/ui/Badge";
import { StaggerGroup, StaggerItem } from "@/components/shared/AnimatedSection";
import { platformRevenueSeries, platformUsers } from "@/lib/mockData";
import { formatCurrency } from "@/lib/utils";

const invoices = [
  { id: "INV-2026-0612", tenant: "TeleReach", amount: 18450, status: "paid" },
  { id: "INV-2026-0611", tenant: "Finovate", amount: 11800, status: "paid" },
  { id: "INV-2026-0610", tenant: "SwiftCollect", amount: 5240, status: "pending" },
  { id: "INV-2026-0609", tenant: "BrightLoop", amount: 3120, status: "paid" },
  { id: "INV-2026-0608", tenant: "EdgeCart", amount: 0, status: "failed" },
];

const invoiceTone = { paid: "success", pending: "warning", failed: "danger" } as const;

export default function AdminBilling() {
  return (
    <div>
      <PageHeader
        title="Billing"
        subtitle="Platform-wide revenue, margins and invoices."
        actions={<button className="btn-ghost">Download report</button>}
      />

      <StaggerGroup className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: "MRR", value: 104000, prefix: "$", delta: 18, icon: DollarSign },
          { label: "Gross margin", value: 71.4, suffix: "%", decimals: 1, delta: 3, icon: TrendingUp },
          { label: "Outstanding", value: 5240, prefix: "$", delta: -6, icon: Receipt },
          { label: "Provider cost", value: 29800, prefix: "$", delta: 11, icon: Wallet },
        ].map((s) => (
          <StaggerItem key={s.label}>
            <StatCard {...s} />
          </StaggerItem>
        ))}
      </StaggerGroup>

      <div className="mt-5 card-surface p-6">
        <h3 className="font-display text-lg font-semibold text-night">Revenue trend</h3>
        <p className="text-sm text-night/45">Net revenue after provider costs</p>
        <ResponsiveContainer width="100%" height={280}>
          <AreaChart data={platformRevenueSeries} margin={{ left: -10, right: 8, top: 16 }}>
            <defs>
              <linearGradient id="rev-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f5a623" stopOpacity={0.5} />
                <stop offset="100%" stopColor="#f5a623" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(20,20,26,0.08)" vertical={false} />
            <XAxis dataKey="month" stroke="rgba(20,20,26,0.45)" fontSize={12} tickLine={false} axisLine={false} />
            <YAxis stroke="rgba(20,20,26,0.45)" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(v) => `$${v / 1000}k`} />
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
                <th className="px-5 py-3 font-medium">Amount</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv, i) => (
                <motion.tr
                  key={inv.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: i * 0.05 }}
                  className="border-b border-night/[0.05] transition hover:bg-night/[0.03] last:border-0"
                >
                  <td className="px-5 py-3 font-mono text-night/80">{inv.id}</td>
                  <td className="px-5 py-3 text-night/70">{inv.tenant}</td>
                  <td className="px-5 py-3 font-medium text-night">{formatCurrency(inv.amount)}</td>
                  <td className="px-5 py-3"><Badge tone={invoiceTone[inv.status as keyof typeof invoiceTone]} dot>{inv.status}</Badge></td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
