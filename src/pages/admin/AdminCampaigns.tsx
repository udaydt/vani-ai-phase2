import { motion } from "framer-motion";
import { Megaphone } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { campaigns, platformUsers } from "@/lib/mockData";
import type { CampaignStatus } from "@/lib/types";

const tone: Record<CampaignStatus, "success" | "info" | "neutral" | "warning"> = {
  running: "success",
  scheduled: "info",
  completed: "neutral",
  draft: "neutral",
  paused: "warning",
};

export default function AdminCampaigns() {
  return (
    <div>
      <PageHeader
        title="Outreach"
        subtitle="Outbound calling running across the platform."
        actions={<Badge tone="success" dot>{campaigns.filter((c) => c.status === "running").length} live now</Badge>}
      />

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
                    transition={{ delay: i * 0.05 }}
                    className="border-b border-night/[0.05] transition hover:bg-night/[0.03] last:border-0"
                  >
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-9 w-9 place-items-center rounded-lg bg-night/[0.04] text-brand-700">
                          <Megaphone className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="font-medium text-night">{c.name}</p>
                          <p className="text-xs text-night/40">{c.agentName}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-night/65">{platformUsers[i % platformUsers.length].company}</td>
                    <td className="px-5 py-3"><Badge tone={tone[c.status]} dot>{c.status}</Badge></td>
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
    </div>
  );
}
