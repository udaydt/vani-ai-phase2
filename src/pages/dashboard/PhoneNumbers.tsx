import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Hash, Trash2, Loader2, AlertCircle, X } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { StaggerGroup, StaggerItem } from "@/components/shared/AnimatedSection";
import { useApi } from "@/hooks/useApi";
import { userApi } from "@/lib/api";

export default function PhoneNumbers() {
  const { data: callerIds, loading, error, refetch } = useApi(() => userApi.listCallerIds(), []);
  const trunkQ = useApi(() => userApi.listSipTrunks(), []);
  const [adding, setAdding] = useState(false);

  const trunkName = (id: string | null) =>
    id ? trunkQ.data?.find((t) => t.id === id)?.name ?? "Trunk" : "Platform";

  return (
    <div>
      <PageHeader
        title="Caller IDs"
        subtitle="The numbers your customers see when your agents call."
        actions={
          <button className="btn-primary" onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" /> Add caller ID
          </button>
        }
      />

      {loading && !callerIds ? (
        <div className="grid place-items-center py-24">
          <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
        </div>
      ) : error ? (
        <div className="card-surface flex items-center gap-3 p-8 text-sm text-rose-600">
          <AlertCircle className="h-5 w-5" />
          <div>
            <p className="font-semibold">Couldn't load caller IDs</p>
            <p className="text-night/50">{error}</p>
          </div>
          <button onClick={refetch} className="btn-ghost ml-auto">Retry</button>
        </div>
      ) : (
        <StaggerGroup className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {(callerIds ?? []).map((p) => (
            <StaggerItem key={p.id}>
              <motion.div whileHover={{ y: -4 }} className="card-surface p-5">
                <div className="flex items-start justify-between">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-night/[0.04] text-brand-700">
                    <Hash className="h-5 w-5" />
                  </span>
                  <button
                    onClick={async () => { await userApi.deleteCallerId(p.id); refetch(); }}
                    className="text-night/30 transition hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-4 font-mono text-lg font-semibold text-night">{p.e164}</p>
                <p className="text-sm text-night/45">{p.label || "—"}</p>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span className="chip">{trunkName(p.trunkId)}</span>
                  <Badge tone={p.billing === "byo" ? "info" : "neutral"}>{p.billing === "byo" ? "BYO trunk" : "Platform"}</Badge>
                  <Badge tone={p.status === "active" ? "success" : "warning"} dot>{p.status}</Badge>
                </div>
              </motion.div>
            </StaggerItem>
          ))}

          <StaggerItem>
            <button
              onClick={() => setAdding(true)}
              className="flex h-full min-h-[180px] w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-night/[0.12] text-night/40 transition hover:border-brand-500/50 hover:text-night"
            >
              <span className="grid h-12 w-12 place-items-center rounded-xl bg-night/[0.04]">
                <Plus className="h-5 w-5" />
              </span>
              <span className="text-sm font-medium">Add a caller ID</span>
            </button>
          </StaggerItem>
        </StaggerGroup>
      )}

      <AnimatePresence>
        {adding && (
          <AddCallerId
            trunks={trunkQ.data ?? []}
            onClose={() => setAdding(false)}
            onAdded={() => { setAdding(false); refetch(); }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function AddCallerId({
  trunks,
  onClose,
  onAdded,
}: {
  trunks: { id: string; name: string }[];
  onClose: () => void;
  onAdded: () => void;
}) {
  const [e164, setE164] = useState("+91");
  const [label, setLabel] = useState("");
  const [trunkId, setTrunkId] = useState<string>("");
  const [billing, setBilling] = useState("platform");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await userApi.createCallerId({
        e164: e164.trim(),
        label: label.trim(),
        trunkId: trunkId || null,
        billing,
      });
      onAdded();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to add");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="fixed inset-0 z-40 bg-night/40 backdrop-blur-sm" />
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-night/10 bg-white p-6 shadow-card"
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-lg font-bold text-night">Add caller ID</h3>
          <button onClick={onClose} className="text-night/50 hover:text-night"><X className="h-5 w-5" /></button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1.5 block text-sm text-night/60">Phone number (E.164)</label>
            <input className="input-field font-mono" value={e164} onChange={(e) => setE164(e.target.value)} placeholder="+918041234567" />
          </div>
          <div>
            <label className="mb-1.5 block text-sm text-night/60">Label</label>
            <input className="input-field" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Bangalore sales line" />
          </div>
          <div>
            <label className="mb-1.5 block text-sm text-night/60">Trunk</label>
            <select className="input-field cursor-pointer" value={trunkId} onChange={(e) => setTrunkId(e.target.value)}>
              <option value="">Platform (managed)</option>
              {trunks.map((t) => (
                <option key={t.id} value={t.id}>{t.name} (BYO)</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-sm text-night/60">Billing</label>
            <select className="input-field cursor-pointer" value={billing} onChange={(e) => setBilling(e.target.value)}>
              <option value="platform">Platform — we meter the minutes</option>
              <option value="byo">BYO — your carrier bills you</option>
            </select>
          </div>
          {error && <p className="text-sm text-rose-600">{error}</p>}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="btn-ghost">Cancel</button>
          <button onClick={submit} disabled={busy} className="btn-primary disabled:opacity-60">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Add
          </button>
        </div>
      </motion.div>
    </>
  );
}
