import { motion } from "framer-motion";
import { AlertCircle, Loader2, Megaphone } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { useApi } from "@/hooks/useApi";
import { adminApi } from "@/lib/api";

const tone: Record<string, "success" | "info" | "neutral" | "warning"> = {
  running: "success",
  scheduled: "info",
  completed: "neutral",
  draft: "neutral",
  paused: "warning",
};

export default function AdminCampaigns() {
  const { data, loading, error, refetch } = useApi(() => adminApi.listAllCampaigns({ pageSize: 100 }), []);
  const campaigns = data?.items ?? [];
  const liveCount = campaigns.filter((c) => c.status === "running").length;

  return (
    <div>
      <PageHeader
        title="Outreach"
        subtitle="Outbound calling running across the platform."
        actions={<Badge tone={liveCount ? "success" : "neutral"} dot>{liveCount} live now</Badge>}
      />

      {loading ? (
        <div className="grid place-items-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
        </div>
      ) : error ? (
        <div className="card-surface grid place-items-center gap-2 py-16 text-center">
          <AlertCircle className="h-7 w-7 text-rose-500" />
          <p className="text-sm text-night/60">{error}</p>
          <button className="btn-ghost mt-1" onClick={refetch}>Retry</button>
        </div>
      ) : campaigns.length === 0 ? (
        <div className="card-surface grid place-items-center gap-2 py-20 text-center">
          <Megaphone className="h-7 w-7 text-night/25" />
          <p className="text-sm text-night/45">No outreach campaigns yet across any workspace.</p>
        </div>
      ) : (
        <div className="card-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-night/10 text-left text-xs uppercase tracking-wider text-night/40">
                  <th className="px-5 py-3 font-medium">Outreach</th>
                  <th className="px-5 py-3 font-medium">Tenant</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Progress</th>
                  <th className="px-5 py-3 font-medium">Connected</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((c, i) => {
                  const pct = c.totalContacts ? Math.round((c.dialed / c.totalContacts) * 100) : 0;
                  return (
                    <motion.tr
                      key={c.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: Math.min(i * 0.05, 0.6) }}
                      className="border-b border-night/[0.05] transition hover:bg-night/[0.03] last:border-0"
                    >
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <span className="grid h-9 w-9 place-items-center rounded-lg bg-night/[0.04] text-brand-700">
                            <Megaphone className="h-4 w-4" />
                          </span>
                          <div>
                            <p className="font-medium text-night">{c.name}</p>
                            <p className="text-xs text-night/40">{c.agentName || "—"}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-night/65">{c.company}</td>
                      <td className="px-5 py-3">
                        <Badge tone={tone[c.status] ?? "neutral"} dot>{c.status}</Badge>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-28 overflow-hidden rounded-full bg-night/[0.06]">
                            <div className="h-full rounded-full bg-brand-gradient" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-xs text-night/50">{pct}%</span>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-night/70">{c.connected.toLocaleString()}</td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
