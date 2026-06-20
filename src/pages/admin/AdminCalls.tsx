import { useState } from "react";
import { Search, Loader2, AlertCircle, PhoneCall } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { useApi } from "@/hooks/useApi";
import { adminApi } from "@/lib/api";
import { formatDuration, timeAgo } from "@/lib/utils";

type Tone = "success" | "warning" | "danger" | "info" | "neutral";
const statusTone: Record<string, Tone> = {
  completed: "success",
  "in-progress": "info",
  dialing: "info",
  ringing: "info",
  queued: "neutral",
  failed: "danger",
  "no-answer": "neutral",
  busy: "warning",
  voicemail: "warning",
  canceled: "neutral",
};
const statusOptions = ["all", "in-progress", "completed", "failed", "no-answer", "canceled"];

export default function AdminCalls() {
  const [statusFilter, setStatusFilter] = useState("all");
  const [q, setQ] = useState("");
  const { data, loading, error } = useApi(
    () => adminApi.listAllCalls({ status: statusFilter, q, pageSize: 100 }),
    [statusFilter, q]
  );
  const calls = data?.items ?? [];

  return (
    <div>
      <PageHeader
        title="Call Oversight"
        subtitle="Every call across all workspaces — for support and platform monitoring."
        actions={<Badge tone="neutral">{data?.total ?? 0} total</Badge>}
      />

      <div className="card-surface mb-5 flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-[160px]">
          <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-night/35">Status</p>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field cursor-pointer py-2 capitalize">
            {statusOptions.map((s) => <option key={s} value={s}>{s === "all" ? "All statuses" : s}</option>)}
          </select>
        </div>
        <div className="min-w-[200px] flex-1">
          <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-night/35">Search</p>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-night/30" />
            <input value={q} onChange={(e) => setQ(e.target.value)} className="input-field py-2 pl-9" placeholder="Company or number…" />
          </div>
        </div>
      </div>

      <div className="card-surface overflow-hidden">
        {loading ? (
          <div className="grid place-items-center py-20"><Loader2 className="h-6 w-6 animate-spin text-brand-500" /></div>
        ) : error ? (
          <div className="grid place-items-center gap-2 py-16 text-center"><AlertCircle className="h-7 w-7 text-rose-500" /><p className="text-sm text-night/60">{error}</p></div>
        ) : calls.length === 0 ? (
          <div className="grid place-items-center gap-2 py-16 text-center"><PhoneCall className="h-7 w-7 text-night/25" /><p className="text-sm text-night/45">No calls match.</p></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-night/10 text-left text-xs uppercase tracking-wider text-night/40">
                  <th className="px-5 py-3 font-medium">Workspace</th>
                  <th className="px-5 py-3 font-medium">To</th>
                  <th className="px-5 py-3 font-medium">Agent</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Duration</th>
                  <th className="px-5 py-3 font-medium">Cost</th>
                  <th className="px-5 py-3 font-medium">When</th>
                </tr>
              </thead>
              <tbody>
                {calls.map((c) => (
                  <tr key={c.id} className="border-b border-night/[0.05] last:border-0">
                    <td className="px-5 py-3 font-medium text-night">{c.company}</td>
                    <td className="px-5 py-3 font-mono text-night/70">{c.toNumber}</td>
                    <td className="px-5 py-3 text-night/65">{c.agentName || "—"}</td>
                    <td className="px-5 py-3"><Badge tone={statusTone[c.status] ?? "neutral"} dot>{c.status}</Badge></td>
                    <td className="px-5 py-3 tabular-nums text-night/65">{c.durationSeconds ? formatDuration(c.durationSeconds) : "—"}</td>
                    <td className="px-5 py-3 tabular-nums text-night/65">${c.cost.toFixed(3)}</td>
                    <td className="px-5 py-3 text-night/40">{timeAgo(c.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
