import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Plus,
  Megaphone,
  Play,
  Pause,
  Square,
  Phone,
  PhoneOutgoing,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { useApi } from "@/hooks/useApi";
import { userApi, ApiError, type CampaignRow, type CampaignStatus } from "@/lib/api";

const tone: Record<CampaignStatus, "success" | "info" | "neutral" | "warning"> = {
  running: "success",
  scheduled: "info",
  completed: "neutral",
  draft: "neutral",
  paused: "warning",
};

export default function Campaigns() {
  const { data: campaigns, loading, error, refetch } = useApi(() => userApi.listCampaigns(), []);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Poll while any campaign is actively dialing.
  const hasRunning = (campaigns ?? []).some((c) => c.status === "running");
  useEffect(() => {
    if (!hasRunning) return;
    const t = setInterval(refetch, 4000);
    return () => clearInterval(t);
  }, [hasRunning, refetch]);

  async function act(id: string, fn: (id: string) => Promise<unknown>) {
    setBusyId(id);
    setActionError(null);
    try {
      await fn(id);
      refetch();
    } catch (e) {
      setActionError(e instanceof ApiError ? e.message : "Action failed");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Outreach"
        subtitle="Upload your contact list, pick an agent and dial at scale."
        actions={
          <Link to="/dashboard/outreach/new" className="btn-primary">
            <Plus className="h-4 w-4" /> New Outreach
          </Link>
        }
      />

      {actionError && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4" /> {actionError}
        </div>
      )}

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
      ) : (campaigns ?? []).length === 0 ? (
        <div className="card-surface grid place-items-center gap-3 py-20 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-gradient shadow-glow">
            <Megaphone className="h-6 w-6 text-night" />
          </span>
          <div>
            <p className="font-display text-lg font-semibold text-night">No outreach yet</p>
            <p className="mx-auto mt-1 max-w-xs text-sm text-night/45">
              Upload a contact list, pick an agent, and launch your first calling campaign.
            </p>
          </div>
          <Link to="/dashboard/outreach/new" className="btn-primary mt-1">
            <Plus className="h-4 w-4" /> New Outreach
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {(campaigns ?? []).map((c) => (
            <CampaignCard
              key={c.id}
              c={c}
              busy={busyId === c.id}
              onStart={() => act(c.id, userApi.startCampaign)}
              onPause={() => act(c.id, userApi.pauseCampaign)}
              onStop={() => act(c.id, userApi.stopCampaign)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function CampaignCard({
  c,
  busy,
  onStart,
  onPause,
  onStop,
}: {
  c: CampaignRow;
  busy: boolean;
  onStart: () => void;
  onPause: () => void;
  onStop: () => void;
}) {
  const pct = c.totalContacts ? Math.round((c.dialed / c.totalContacts) * 100) : 0;
  const connectRate = c.dialed ? Math.round((c.connected / c.dialed) * 100) : 0;
  const done = c.status === "completed";

  return (
    <motion.div
      whileHover={{ y: -3 }}
      transition={{ type: "spring", stiffness: 300, damping: 24 }}
      className="card-surface p-5"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-night/[0.04] text-brand-700">
            <Megaphone className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="truncate font-semibold text-night">{c.name}</h3>
              <Badge tone={tone[c.status]} dot>{c.status}</Badge>
            </div>
            <p className="truncate text-sm text-night/45">
              {c.agentName || "—"} · {c.callerId || "default caller ID"}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-5 lg:w-[420px]">
          <Metric icon={Phone} value={c.totalContacts} label="Contacts" />
          <Metric icon={PhoneOutgoing} value={c.dialed} label="Dialed" />
          <Metric icon={CheckCircle2} value={c.connected} label="Connected" tone="text-emerald-600" />
          <Metric icon={XCircle} value={c.failed} label="Failed" tone="text-rose-600" />
        </div>

        <div className="flex items-center gap-2">
          {busy ? (
            <span className="grid h-9 w-9 place-items-center"><Loader2 className="h-4 w-4 animate-spin text-night/40" /></span>
          ) : done ? (
            <span className="text-xs text-night/35">Finished</span>
          ) : (
            <>
              {c.status === "running" ? (
                <button onClick={onPause} className="btn-ghost px-3 py-2" title="Pause">
                  <Pause className="h-4 w-4" />
                </button>
              ) : (
                <button onClick={onStart} className="btn-ghost px-3 py-2" title="Start dialing">
                  <Play className="h-4 w-4" />
                </button>
              )}
              <button onClick={onStop} className="btn-ghost px-3 py-2" title="Stop">
                <Square className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex justify-between text-xs text-night/45">
          <span>Progress · {pct}%</span>
          <span>{connectRate}% connect rate</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-night/[0.06]">
          <motion.div
            initial={false}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.6, ease: "easeOut" }}
            className="h-full rounded-full bg-brand-gradient"
          />
        </div>
      </div>
    </motion.div>
  );
}

function Metric({
  icon: Icon,
  value,
  label,
  tone = "text-night",
}: {
  icon: typeof Phone;
  value: number;
  label: string;
  tone?: string;
}) {
  return (
    <div className="text-center">
      <Icon className="mx-auto h-3.5 w-3.5 text-night/30" />
      <p className={"mt-1 text-sm font-semibold " + tone}>{value.toLocaleString()}</p>
      <p className="text-[11px] text-night/40">{label}</p>
    </div>
  );
}
