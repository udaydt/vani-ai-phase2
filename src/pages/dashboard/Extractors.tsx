import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus,
  Braces,
  Bot,
  X,
  ToggleLeft,
  CalendarDays,
  Hash,
  Type,
  ListFilter,
  CheckCircle2,
  Database,
  Loader2,
  AlertCircle,
  Trash2,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { useApi } from "@/hooks/useApi";
import { userApi, ApiError, type Extractor, type ExtractorField, type ExtractorFieldType } from "@/lib/api";
import { cn, formatNumber, timeAgo } from "@/lib/utils";

const typeMeta: Record<ExtractorFieldType, { icon: typeof Type; tint: string }> = {
  string: { icon: Type, tint: "text-sky-600 bg-sky-500/10" },
  boolean: { icon: ToggleLeft, tint: "text-emerald-600 bg-emerald-500/10" },
  date: { icon: CalendarDays, tint: "text-brand-700 bg-brand-100" },
  number: { icon: Hash, tint: "text-violet-600 bg-violet-500/10" },
  enum: { icon: ListFilter, tint: "text-rose-600 bg-rose-500/10" },
};
const FIELD_TYPES: ExtractorFieldType[] = ["string", "boolean", "date", "number", "enum"];

export default function Extractors() {
  const { data: extractors, loading, error, refetch } = useApi(() => userApi.listExtractors(), []);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const list = extractors ?? [];
  const activeCount = list.filter((e) => e.status === "active").length;
  const fieldsCount = list.reduce((n, e) => n + e.fields.length, 0);
  const capturesCount = list.reduce((n, e) => n + e.captures, 0);
  const selected = list.find((e) => e.id === selectedId) ?? null;

  return (
    <div>
      <PageHeader
        title="Extractors"
        subtitle="Turn every conversation into clean, structured data — booked slots, payment promises, scores."
        actions={
          <button className="btn-primary" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> New Extractor
          </button>
        }
      />

      <div className="mb-6 grid grid-cols-3 gap-4">
        {[
          { label: "Active extractors", value: String(activeCount) },
          { label: "Fields defined", value: String(fieldsCount) },
          { label: "Total captures", value: formatNumber(capturesCount) },
        ].map((s) => (
          <div key={s.label} className="card-surface px-5 py-4">
            <p className="text-xs text-night/45">{s.label}</p>
            <p className="mt-1 font-display text-2xl font-bold text-night">{s.value}</p>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="grid place-items-center py-20"><Loader2 className="h-6 w-6 animate-spin text-brand-500" /></div>
      ) : error ? (
        <div className="card-surface grid place-items-center gap-2 py-16 text-center">
          <AlertCircle className="h-7 w-7 text-rose-500" />
          <p className="text-sm text-night/60">{error}</p>
          <button className="btn-ghost mt-1" onClick={refetch}>Retry</button>
        </div>
      ) : list.length === 0 ? (
        <div className="card-surface grid place-items-center gap-3 py-20 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-gradient shadow-glow">
            <Braces className="h-6 w-6 text-night" />
          </span>
          <div>
            <p className="font-display text-lg font-semibold text-night">No extractors yet</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-night/45">
              Define a schema and attach it to an agent — every completed call gets mined into structured data automatically.
            </p>
          </div>
          <button className="btn-primary mt-1" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> New Extractor
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {list.map((ex) => (
            <motion.button
              key={ex.id}
              whileHover={{ y: -3 }}
              transition={{ type: "spring", stiffness: 300, damping: 24 }}
              onClick={() => setSelectedId(ex.id)}
              className="card-surface block w-full p-5 text-left"
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
                <div className="flex min-w-0 flex-1 items-start gap-3.5">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-100 text-brand-700">
                    <Braces className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-mono text-[15px] font-bold text-night">{ex.name}</h3>
                      <Badge tone={ex.status === "active" ? "success" : "neutral"} dot>{ex.status}</Badge>
                    </div>
                    <p className="mt-1 line-clamp-1 text-sm text-night/50">{ex.description || "—"}</p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {ex.fields.map((f) => {
                        const m = typeMeta[f.type] ?? typeMeta.string;
                        return (
                          <span key={f.key} className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-medium", m.tint)}>
                            <m.icon className="h-3 w-3" />
                            {f.key}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-6 lg:gap-8">
                  <Meta label="Agents" value={String(ex.agentIds.length)} icon={Bot} />
                  <Meta label="Captures" value={formatNumber(ex.captures)} icon={Database} />
                  <Meta label="Updated" value={timeAgo(ex.updatedAt)} icon={CalendarDays} />
                </div>
              </div>
            </motion.button>
          ))}
        </div>
      )}

      <ExtractorDrawer
        extractor={selected}
        onClose={() => setSelectedId(null)}
        onDeleted={() => { setSelectedId(null); refetch(); }}
      />
      <NewExtractorModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={() => { setModalOpen(false); refetch(); }}
      />
    </div>
  );
}

function ExtractorDrawer({
  extractor,
  onClose,
  onDeleted,
}: {
  extractor: Extractor | null;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [deleting, setDeleting] = useState(false);
  async function del() {
    if (!extractor) return;
    setDeleting(true);
    try {
      await userApi.deleteExtractor(extractor.id);
      onDeleted();
    } finally {
      setDeleting(false);
    }
  }
  return (
    <AnimatePresence>
      {extractor && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}
            className="fixed inset-0 z-40 bg-night/40 backdrop-blur-sm" />
          <motion.div initial={{ x: 480 }} animate={{ x: 0 }} exit={{ x: 480 }}
            transition={{ type: "spring", stiffness: 320, damping: 34 }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-night/10 bg-white">
            <div className="flex items-center justify-between border-b border-night/[0.07] px-5 py-4">
              <div>
                <p className="font-mono text-[15px] font-bold text-night">{extractor.name}</p>
                <p className="text-xs text-night/45">{extractor.captures.toLocaleString()} captures</p>
              </div>
              <button onClick={onClose} className="text-night/50 hover:text-night"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex-1 space-y-6 overflow-y-auto p-5">
              <p className="text-sm leading-relaxed text-night/60">{extractor.description || "No description."}</p>
              <div>
                <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-night/40">Schema · {extractor.fields.length} fields</p>
                <div className="space-y-2">
                  {extractor.fields.map((f) => {
                    const m = typeMeta[f.type] ?? typeMeta.string;
                    return (
                      <div key={f.key} className="flex items-start gap-3 rounded-xl border border-night/[0.07] bg-ink-800 p-3.5">
                        <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg", m.tint)}><m.icon className="h-4 w-4" /></span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="font-mono text-sm font-bold text-night">{f.key}</p>
                            <span className="rounded bg-night/[0.05] px-1.5 font-mono text-[10px] text-night/50">{f.type}</span>
                          </div>
                          <p className="mt-0.5 text-xs text-night/50">{f.description}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-night/40">Attached agents</p>
                {extractor.agentNames.length === 0 ? (
                  <p className="text-sm text-night/45">Not attached to any agent yet.</p>
                ) : (
                  extractor.agentNames.map((a) => (
                    <div key={a} className="mb-2 flex items-center gap-2.5 rounded-xl border border-night/[0.07] p-3 last:mb-0">
                      <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-gradient"><Bot className="h-4 w-4 text-night" /></span>
                      <span className="text-sm font-medium text-night">{a}</span>
                      <CheckCircle2 className="ml-auto h-4 w-4 text-emerald-500" />
                    </div>
                  ))
                )}
              </div>
              <div>
                <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-night/40">Latest capture</p>
                {extractor.latestCapture ? (
                  <div className="overflow-hidden rounded-xl bg-navy-900 p-4 font-mono text-xs leading-relaxed">
                    <span className="text-white/40">{"{"}</span>
                    {Object.entries(extractor.latestCapture).map(([k, v], i, arr) => (
                      <div key={k} className="pl-4">
                        <span className="text-brand-300">"{k}"</span>
                        <span className="text-white/40">: </span>
                        <span className={typeof v === "boolean" ? "text-emerald-400" : typeof v === "number" ? "text-violet-300" : "text-amber-200"}>
                          {v === null ? "null" : typeof v === "string" ? `"${v}"` : String(v)}
                        </span>
                        {i < arr.length - 1 && <span className="text-white/40">,</span>}
                      </div>
                    ))}
                    <span className="text-white/40">{"}"}</span>
                  </div>
                ) : (
                  <p className="text-sm text-night/45">No captures yet — runs automatically when an attached agent completes a call.</p>
                )}
              </div>
            </div>
            <div className="border-t border-night/[0.07] p-4">
              <button onClick={del} disabled={deleting} className="btn-ghost w-full justify-center py-2.5 text-rose-600 hover:bg-rose-50">
                {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Delete extractor
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

interface DraftField {
  key: string;
  type: ExtractorFieldType;
  description: string;
  options: string;
}

function NewExtractorModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const { data: agents } = useApi(() => userApi.listAgents(), []);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [agentIds, setAgentIds] = useState<string[]>([]);
  const [fields, setFields] = useState<DraftField[]>([{ key: "", type: "string", description: "", options: "" }]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setName(""); setDescription(""); setAgentIds([]);
      setFields([{ key: "", type: "string", description: "", options: "" }]); setErr(null);
    }
  }, [open]);

  function toggleAgent(id: string) {
    setAgentIds((prev) => (prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]));
  }
  function setField(i: number, patch: Partial<DraftField>) {
    setFields((prev) => prev.map((f, idx) => (idx === i ? { ...f, ...patch } : f)));
  }

  async function save() {
    setErr(null);
    const cleanFields: ExtractorField[] = fields
      .filter((f) => f.key.trim())
      .map((f) => ({
        key: f.key.trim(),
        type: f.type,
        description: f.description.trim(),
        options: f.type === "enum" ? f.options.split(",").map((o) => o.trim()).filter(Boolean) : [],
      }));
    if (!name.trim()) return setErr("Name is required");
    if (cleanFields.length === 0) return setErr("Add at least one field");
    setSaving(true);
    try {
      await userApi.createExtractor({ name: name.trim(), description: description.trim(), fields: cleanFields, agentIds });
      onCreated();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Failed to create extractor");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}
            className="fixed inset-0 z-40 bg-night/40 backdrop-blur-sm" />
          <motion.div initial={{ opacity: 0, scale: 0.96, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 8 }}
            className="fixed left-1/2 top-1/2 z-50 max-h-[88vh] w-[min(94vw,560px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-night/10 bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-night">New Extractor</h2>
              <button onClick={onClose} className="text-night/50 hover:text-night"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-night/70">Name</label>
                <input value={name} onChange={(e) => setName(e.target.value)} className="input-field py-2.5 font-mono" placeholder="payment_commitment" />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-night/70">Description</label>
                <input value={description} onChange={(e) => setDescription(e.target.value)} className="input-field py-2.5" placeholder="What this captures…" />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-night/70">Attach to agents</label>
                {!agents ? (
                  <Loader2 className="h-5 w-5 animate-spin text-brand-500" />
                ) : agents.length === 0 ? (
                  <p className="text-sm text-night/45">No agents yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {agents.map((a) => (
                      <button key={a.id} type="button" onClick={() => toggleAgent(a.id)}
                        className={cn("rounded-xl border px-3 py-2 text-sm transition",
                          agentIds.includes(a.id) ? "border-brand-500/50 bg-brand-500/10 text-night" : "border-night/10 text-night/60 hover:border-night/25")}>
                        {a.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-sm font-medium text-night/70">Fields</label>
                  <button type="button" onClick={() => setFields((p) => [...p, { key: "", type: "string", description: "", options: "" }])}
                    className="text-xs font-medium text-brand-700 hover:underline">+ Add field</button>
                </div>
                <div className="space-y-2.5">
                  {fields.map((f, i) => (
                    <div key={i} className="rounded-xl border border-night/[0.08] p-3">
                      <div className="flex gap-2">
                        <input value={f.key} onChange={(e) => setField(i, { key: e.target.value })}
                          className="input-field py-2 font-mono" placeholder="field_key" />
                        <select value={f.type} onChange={(e) => setField(i, { type: e.target.value as ExtractorFieldType })}
                          className="input-field w-32 cursor-pointer py-2">
                          {FIELD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                        </select>
                        {fields.length > 1 && (
                          <button type="button" onClick={() => setFields((p) => p.filter((_, idx) => idx !== i))}
                            className="grid w-9 shrink-0 place-items-center rounded-lg text-night/40 hover:bg-rose-50 hover:text-rose-600">
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                      <input value={f.description} onChange={(e) => setField(i, { description: e.target.value })}
                        className="input-field mt-2 py-2 text-sm" placeholder="Description (helps the model)" />
                      {f.type === "enum" && (
                        <input value={f.options} onChange={(e) => setField(i, { options: e.target.value })}
                          className="input-field mt-2 py-2 text-sm" placeholder="Options, comma-separated: hot, warm, cold" />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {err && (
                <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-sm text-rose-700">
                  <AlertCircle className="h-4 w-4" /> {err}
                </div>
              )}
              <div className="flex gap-2 pt-1">
                <button className="btn-ghost flex-1" onClick={onClose} disabled={saving}>Cancel</button>
                <button className="btn-primary flex-1" onClick={save} disabled={saving}>
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Create
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function Meta({ label, value, icon: Icon }: { label: string; value: string; icon: typeof Bot }) {
  return (
    <div className="text-center">
      <Icon className="mx-auto h-3.5 w-3.5 text-night/30" />
      <p className="mt-1 text-sm font-bold text-night">{value}</p>
      <p className="text-[11px] text-night/40">{label}</p>
    </div>
  );
}
