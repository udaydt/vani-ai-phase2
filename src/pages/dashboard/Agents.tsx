import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Plus,
  Bot,
  Play,
  Pencil,
  Phone,
  TrendingUp,
  Clock,
  Search,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { StaggerGroup, StaggerItem } from "@/components/shared/AnimatedSection";
import { useApi } from "@/hooks/useApi";
import { userApi } from "@/lib/api";
import { formatDuration, formatNumber } from "@/lib/utils";

const statusTone: Record<string, "success" | "neutral" | "warning"> = {
  active: "success",
  draft: "neutral",
  paused: "warning",
};

const filters = ["All", "Active", "Draft", "Paused"] as const;

export default function Agents() {
  const [filter, setFilter] = useState<(typeof filters)[number]>("All");
  const [query, setQuery] = useState("");
  const { data: agents, loading, error, refetch } = useApi(() => userApi.listAgents(), []);

  const visible = (agents ?? []).filter((a) => {
    const matchFilter = filter === "All" || a.status === filter.toLowerCase();
    const matchQuery = a.name.toLowerCase().includes(query.toLowerCase());
    return matchFilter && matchQuery;
  });

  return (
    <div>
      <PageHeader
        title="AI Agents"
        subtitle="Create, configure and test your outbound calling agents."
        actions={
          <Link to="/dashboard/agents/new" className="btn-primary">
            <Plus className="h-4 w-4" /> New Agent
          </Link>
        }
      />

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1 rounded-xl border border-night/10 bg-night/[0.02] p-1">
          {filters.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={
                "relative rounded-lg px-3.5 py-1.5 text-sm font-medium transition " +
                (filter === f ? "text-night" : "text-night/50 hover:text-night/80")
              }
            >
              {filter === f && (
                <motion.span layoutId="agent-filter" className="absolute inset-0 rounded-lg bg-night/[0.08]" />
              )}
              <span className="relative">{f}</span>
            </button>
          ))}
        </div>
        <div className="relative sm:w-64">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-night/30" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="input-field pl-10"
            placeholder="Search agents…"
          />
        </div>
      </div>

      {loading && !agents ? (
        <div className="grid place-items-center py-24">
          <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
        </div>
      ) : error ? (
        <div className="card-surface flex items-center gap-3 p-8 text-sm text-rose-600">
          <AlertCircle className="h-5 w-5" />
          <div>
            <p className="font-semibold">Couldn't load agents</p>
            <p className="text-night/50">{error}</p>
          </div>
          <button onClick={refetch} className="btn-ghost ml-auto">Retry</button>
        </div>
      ) : (agents?.length ?? 0) === 0 ? (
        <div className="card-surface grid place-items-center p-16 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-gradient">
            <Bot className="h-7 w-7 text-night" />
          </span>
          <p className="mt-4 font-display text-lg font-semibold text-night">Create your first agent</p>
          <p className="mt-1 max-w-sm text-sm text-night/50">
            An AI agent makes your calls — give it a voice, a brain and a script, then publish.
          </p>
          <Link to="/dashboard/agents/new" className="btn-primary mt-5">
            <Plus className="h-4 w-4" /> New Agent
          </Link>
        </div>
      ) : (
        <>
          <StaggerGroup className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((a) => (
              <StaggerItem key={a.id}>
                <motion.div
                  whileHover={{ y: -4 }}
                  transition={{ type: "spring", stiffness: 300, damping: 24 }}
                  className="card-surface flex h-full flex-col p-5"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-gradient">
                        <Bot className="h-5 w-5 text-night" />
                      </span>
                      <div>
                        <h3 className="font-semibold text-night">{a.name}</h3>
                        <Badge tone={statusTone[a.status] ?? "neutral"} dot className="mt-1">
                          {a.status}
                        </Badge>
                      </div>
                    </div>
                    {a.publishedVersion > 0 && (
                      <span className="rounded-md bg-night/[0.05] px-2 py-0.5 font-mono text-[10px] text-night/45">
                        v{a.publishedVersion}
                      </span>
                    )}
                  </div>

                  <p className="mt-3 line-clamp-2 text-sm text-night/50">
                    {a.description || a.systemPrompt || "No description yet."}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    <span className="chip font-mono text-[11px]">{a.sttProvider}</span>
                    <span className="chip font-mono text-[11px]">{a.llmModel}</span>
                    <span className="chip font-mono text-[11px]">{a.ttsProvider}</span>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 border-t border-night/[0.06] pt-4">
                    <Stat icon={Phone} label="Calls" value={formatNumber(a.calls)} />
                    <Stat icon={TrendingUp} label="Success" value={`${a.successRate}%`} />
                    <Stat icon={Clock} label="Avg" value={a.avgDuration ? formatDuration(a.avgDuration) : "—"} />
                  </div>

                  <div className="mt-4 flex gap-2">
                    <Link to="/dashboard/playground" className="btn-ghost flex-1 py-2">
                      <Play className="h-3.5 w-3.5" /> Test
                    </Link>
                    <Link to={`/dashboard/agents/${a.id}`} className="btn-primary flex-1 py-2">
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </Link>
                  </div>
                </motion.div>
              </StaggerItem>
            ))}
          </StaggerGroup>

          {visible.length === 0 && (
            <div className="card-surface mt-4 grid place-items-center p-16 text-center">
              <Bot className="h-10 w-10 text-night/20" />
              <p className="mt-3 text-night/60">No agents match your filters.</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: typeof Phone; label: string; value: string }) {
  return (
    <div className="text-center">
      <Icon className="mx-auto h-3.5 w-3.5 text-night/35" />
      <p className="mt-1 text-sm font-semibold text-night">{value}</p>
      <p className="text-[11px] text-night/40">{label}</p>
    </div>
  );
}
