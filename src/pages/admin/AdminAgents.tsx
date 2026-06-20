import { motion } from "framer-motion";
import { Bot } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { agents, platformUsers } from "@/lib/mockData";
import { formatNumber } from "@/lib/utils";

const statusTone = { active: "success", draft: "neutral", paused: "warning" } as const;

export default function AdminAgents() {
  return (
    <div>
      <PageHeader
        title="Agents"
        subtitle="Every AI agent created across all tenants."
        actions={<Badge tone="neutral">{agents.length * 312} total agents</Badge>}
      />

      <div className="card-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-night/10 text-left text-xs uppercase tracking-wider text-night/40">
                <th className="px-5 py-3 font-medium">Agent</th>
                <th className="px-5 py-3 font-medium">Tenant</th>
                <th className="px-5 py-3 font-medium">Pipeline</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium">Calls</th>
                <th className="px-5 py-3 font-medium">Success</th>
              </tr>
            </thead>
            <tbody>
              {agents.map((a, i) => (
                <motion.tr
                  key={a.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: i * 0.05 }}
                  className="border-b border-night/[0.05] transition hover:bg-night/[0.03] last:border-0"
                >
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-gradient">
                        <Bot className="h-4 w-4 text-night" />
                      </span>
                      <span className="font-medium text-night">{a.name}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-night/65">
                    {platformUsers[i % platformUsers.length].company}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <span className="chip font-mono text-[10px]">{a.sttProvider.split(" · ")[0]}</span>
                      <span className="chip font-mono text-[10px]">{a.llmModel}</span>
                      <span className="chip font-mono text-[10px]">{a.ttsProvider.split(" · ")[0]}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3"><Badge tone={statusTone[a.status]} dot>{a.status}</Badge></td>
                  <td className="px-5 py-3 text-night/70">{formatNumber(a.calls)}</td>
                  <td className="px-5 py-3 text-night/70">{a.successRate}%</td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
