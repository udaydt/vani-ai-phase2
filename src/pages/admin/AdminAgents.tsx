import { motion } from "framer-motion";
import { AlertCircle, Bot, Loader2 } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { useApi } from "@/hooks/useApi";
import { adminApi } from "@/lib/api";
import { formatNumber } from "@/lib/utils";

const statusTone = { active: "success", draft: "neutral", paused: "warning" } as const;

export default function AdminAgents() {
  const { data, loading, error, refetch } = useApi(() => adminApi.listAllAgents({ pageSize: 100 }), []);
  const agents = data?.items ?? [];

  return (
    <div>
      <PageHeader
        title="Agents"
        subtitle="Every AI agent created across all tenants."
        actions={<Badge tone="neutral">{data?.total ?? 0} total agents</Badge>}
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
      ) : agents.length === 0 ? (
        <div className="card-surface grid place-items-center gap-2 py-20 text-center">
          <Bot className="h-7 w-7 text-night/25" />
          <p className="text-sm text-night/45">No agents created yet across any workspace.</p>
        </div>
      ) : (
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
                    transition={{ delay: Math.min(i * 0.05, 0.6) }}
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
                    <td className="px-5 py-3 text-night/65">{a.company}</td>
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {[a.sttProvider, a.llmModel, a.ttsProvider]
                          .filter(Boolean)
                          .map((chip, j) => (
                            <span key={j} className="chip font-mono text-[10px]">{chip}</span>
                          ))}
                        {!a.sttProvider && !a.llmModel && !a.ttsProvider && (
                          <span className="text-xs text-night/35">not configured</span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <Badge tone={statusTone[a.status as keyof typeof statusTone] ?? "neutral"} dot>
                        {a.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-night/70">{formatNumber(a.calls)}</td>
                    <td className="px-5 py-3 text-night/70">{a.successRate}%</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
