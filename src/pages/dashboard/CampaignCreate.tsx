import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import Papa from "papaparse";
import {
  ArrowLeft,
  ArrowRight,
  UploadCloud,
  FileSpreadsheet,
  Check,
  Rocket,
  Phone,
  CalendarClock,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { useApi } from "@/hooks/useApi";
import { userApi, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

const steps = ["Details", "Upload CSV", "Map columns", "Schedule"] as const;

interface ParsedCsv {
  fields: string[];
  rows: Record<string, string>[];
  fileName: string;
}

export default function CampaignCreate() {
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const { data: agents } = useApi(() => userApi.listAgents(), []);
  const { data: callerIds } = useApi(() => userApi.listCallerIds(), []);
  const [step, setStep] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [csv, setCsv] = useState<ParsedCsv | null>(null);
  const [name, setName] = useState("");
  const [agentId, setAgentId] = useState("");
  const [callerIdId, setCallerIdId] = useState("");
  const [mapping, setMapping] = useState<{ phone: string; name: string }>({ phone: "", name: "" });
  const [when, setWhen] = useState<"now" | "later">("now");
  const [launching, setLaunching] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);

  const selectableAgents = (agents ?? []).filter((a) => a.status !== "draft");

  // Default selections once data loads.
  useEffect(() => {
    if (!agentId && selectableAgents.length) setAgentId(selectableAgents[0].id);
  }, [selectableAgents, agentId]);
  useEffect(() => {
    if (!callerIdId && callerIds && callerIds.length) setCallerIdId(callerIds[0].id);
  }, [callerIds, callerIdId]);

  const callerLabel = callerIds?.find((c) => c.id === callerIdId)?.e164 ?? "default caller ID";

  async function launch() {
    if (!agentId || !csv) return;
    setLaunching(true);
    setLaunchError(null);
    try {
      const campaign = await userApi.createCampaign({
        name: name.trim() || "Untitled Outreach",
        agentId,
        callerIdId: callerIdId || null,
      });
      const contacts = csv.rows.map((r) => ({
        phone: r[mapping.phone] ?? "",
        name: mapping.name ? r[mapping.name] ?? "" : "",
      }));
      await userApi.ingestContacts(campaign.id, contacts);
      if (when === "now") await userApi.startCampaign(campaign.id);
      navigate("/dashboard/outreach");
    } catch (e) {
      setLaunchError(e instanceof ApiError ? e.message : "Failed to launch outreach");
      setLaunching(false);
    }
  }

  function handleFile(file: File) {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (res) => {
        const fields = res.meta.fields ?? [];
        setCsv({ fields, rows: res.data, fileName: file.name });
        // auto-guess mapping
        const guessPhone = fields.find((f) => /phone|mobile|number|contact/i.test(f)) ?? fields[0] ?? "";
        const guessName = fields.find((f) => /name|first|customer/i.test(f)) ?? fields[1] ?? "";
        setMapping({ phone: guessPhone, name: guessName });
      },
    });
  }

  const canNext =
    (step === 0 && name.trim().length > 0) ||
    (step === 1 && csv !== null) ||
    (step === 2 && mapping.phone !== "") ||
    step === 3;

  return (
    <div>
      <Link
        to="/dashboard/outreach"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-night/50 transition hover:text-night"
      >
        <ArrowLeft className="h-4 w-4" /> Back to outreach
      </Link>
      <PageHeader title="New Outreach" subtitle="Four quick steps to launch outbound calls." />

      {/* Stepper */}
      <div className="mb-7 flex items-center">
        {steps.map((s, i) => (
          <div key={s} className="flex flex-1 items-center last:flex-none">
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  "grid h-9 w-9 place-items-center rounded-full border text-sm font-semibold transition-colors",
                  i < step
                    ? "border-brand-500 bg-brand-500 text-night"
                    : i === step
                    ? "border-brand-500 bg-brand-500/15 text-brand-700"
                    : "border-night/15 text-night/40"
                )}
              >
                {i < step ? <Check className="h-4 w-4" /> : i + 1}
              </span>
              <span className={cn("hidden text-sm font-medium sm:block", i <= step ? "text-night" : "text-night/40")}>
                {s}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div className="mx-3 h-px flex-1 bg-night/10">
                <motion.div
                  className="h-full bg-brand-gradient"
                  initial={false}
                  animate={{ width: i < step ? "100%" : "0%" }}
                  transition={{ duration: 0.4 }}
                />
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="card-surface p-6">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3 }}
          >
            {/* STEP 1 — details */}
            {step === 0 && (
              <div className="max-w-xl space-y-5">
                <div>
                  <label className="mb-1.5 block text-sm text-night/60">Outreach name</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="input-field"
                    placeholder="e.g. Q3 Outbound — West"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm text-night/60">Agent</label>
                  {!agents ? (
                    <Loader2 className="h-5 w-5 animate-spin text-brand-500" />
                  ) : selectableAgents.length === 0 ? (
                    <p className="text-sm text-night/45">
                      No published agents yet — create and publish one first.
                    </p>
                  ) : (
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {selectableAgents.map((a) => (
                        <button
                          key={a.id}
                          onClick={() => setAgentId(a.id)}
                          className={cn(
                            "rounded-xl border px-4 py-3 text-left transition",
                            agentId === a.id ? "border-brand-500/50 bg-brand-500/10" : "border-night/10 bg-ink-950/40 hover:border-night/25"
                          )}
                        >
                          <p className="text-sm font-medium text-night">{a.name}</p>
                          <p className="mt-0.5 text-xs text-night/45">{a.language || "—"}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <label className="mb-1.5 block text-sm text-night/60">Caller ID</label>
                  {!callerIds ? (
                    <Loader2 className="h-5 w-5 animate-spin text-brand-500" />
                  ) : callerIds.length === 0 ? (
                    <p className="text-sm text-night/45">
                      No caller IDs yet — add one under Caller IDs (the workspace default will be used).
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {callerIds.map((p) => (
                        <button
                          key={p.id}
                          onClick={() => setCallerIdId(p.id)}
                          className={cn(
                            "inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm transition",
                            callerIdId === p.id ? "border-brand-500/50 bg-brand-500/10 text-night" : "border-night/10 text-night/60 hover:border-night/25"
                          )}
                        >
                          <Phone className="h-3.5 w-3.5" /> {p.e164}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STEP 2 — upload */}
            {step === 1 && (
              <div>
                {!csv ? (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragging(false);
                      const f = e.dataTransfer.files[0];
                      if (f) handleFile(f);
                    }}
                    onClick={() => fileRef.current?.click()}
                    className={cn(
                      "grid cursor-pointer place-items-center rounded-2xl border-2 border-dashed p-16 text-center transition",
                      dragging ? "border-brand-500 bg-brand-500/10" : "border-night/15 hover:border-night/30 hover:bg-night/[0.02]"
                    )}
                  >
                    <motion.span
                      animate={{ y: dragging ? -6 : 0 }}
                      className="grid h-16 w-16 place-items-center rounded-2xl bg-brand-gradient shadow-glow"
                    >
                      <UploadCloud className="h-7 w-7 text-night" />
                    </motion.span>
                    <p className="mt-5 font-medium text-night">
                      Drop your CSV here, or <span className="text-brand-600">browse</span>
                    </p>
                    <p className="mt-1 text-sm text-night/45">
                      Columns like <code className="font-mono text-night/60">name, phone</code> — up to 50,000 rows.
                    </p>
                    <input
                      ref={fileRef}
                      type="file"
                      accept=".csv"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleFile(f);
                      }}
                    />
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        loadSampleCsv(setCsv, setMapping);
                      }}
                      className="mt-5 text-sm text-night/40 underline-offset-2 hover:text-night/70 hover:underline"
                    >
                      Use a sample list instead
                    </button>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center justify-between rounded-xl border border-night/10 bg-ink-950/40 px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-500/15 text-emerald-600">
                          <FileSpreadsheet className="h-5 w-5" />
                        </span>
                        <div>
                          <p className="text-sm font-medium text-night">{csv.fileName}</p>
                          <p className="text-xs text-night/45">
                            {csv.rows.length.toLocaleString()} rows · {csv.fields.length} columns
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => setCsv(null)}
                        className="text-sm text-night/50 hover:text-night"
                      >
                        Replace
                      </button>
                    </div>
                    <CsvPreview csv={csv} />
                  </div>
                )}
              </div>
            )}

            {/* STEP 3 — mapping */}
            {step === 2 && csv && (
              <div className="max-w-2xl space-y-5">
                <p className="text-sm text-night/50">
                  Match your CSV columns to the fields the agent needs.
                </p>
                <MapRow
                  label="Phone number"
                  required
                  value={mapping.phone}
                  onChange={(v) => setMapping((m) => ({ ...m, phone: v }))}
                  fields={csv.fields}
                />
                <MapRow
                  label="Contact name"
                  value={mapping.name}
                  onChange={(v) => setMapping((m) => ({ ...m, name: v }))}
                  fields={csv.fields}
                />
                <div className="rounded-xl border border-night/[0.06] bg-ink-950/40 p-4">
                  <p className="mb-2 text-xs uppercase tracking-wider text-night/35">Preview</p>
                  <div className="space-y-1.5">
                    {csv.rows.slice(0, 3).map((r, i) => (
                      <div key={i} className="flex items-center gap-3 text-sm">
                        <span className="font-mono text-night/80">{r[mapping.phone] || "—"}</span>
                        <span className="text-night/40">{r[mapping.name] || ""}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4 — schedule */}
            {step === 3 && (
              <div className="max-w-xl space-y-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    onClick={() => setWhen("now")}
                    className={cn(
                      "rounded-xl border p-4 text-left transition",
                      when === "now" ? "border-brand-500/50 bg-brand-500/10" : "border-night/10 hover:border-night/25"
                    )}
                  >
                    <Rocket className="h-5 w-5 text-brand-700" />
                    <p className="mt-2 text-sm font-medium text-night">Start now</p>
                    <p className="text-xs text-night/45">Begin dialing immediately.</p>
                  </button>
                  <button
                    onClick={() => setWhen("later")}
                    className={cn(
                      "rounded-xl border p-4 text-left transition",
                      when === "later" ? "border-brand-500/50 bg-brand-500/10" : "border-night/10 hover:border-night/25"
                    )}
                  >
                    <CalendarClock className="h-5 w-5 text-brand-700" />
                    <p className="mt-2 text-sm font-medium text-night">Schedule</p>
                    <p className="text-xs text-night/45">Pick a date and time.</p>
                  </button>
                </div>
                {when === "later" && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-sm text-night/60">Date</label>
                      <input type="date" className="input-field" />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm text-night/60">Time</label>
                      <input type="time" className="input-field" />
                    </div>
                  </div>
                )}

                <div className="rounded-xl border border-brand-500/20 bg-brand-500/[0.06] p-5">
                  <p className="text-sm font-medium text-night">Ready to launch 🚀</p>
                  <ul className="mt-3 space-y-1.5 text-sm text-night/60">
                    <li>Outreach: <span className="text-night">{name || "Untitled"}</span></li>
                    <li>Agent: <span className="text-night">{selectableAgents.find((a) => a.id === agentId)?.name ?? "—"}</span></li>
                    <li>Contacts: <span className="text-night">{(csv?.rows.length ?? 0).toLocaleString()}</span></li>
                    <li>Caller ID: <span className="text-night">{callerLabel}</span></li>
                  </ul>
                </div>

                {launchError && (
                  <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                    <AlertCircle className="h-4 w-4" /> {launchError}
                  </div>
                )}
              </div>
            )}
          </motion.div>

        {/* Footer nav */}
        <div className="mt-8 flex items-center justify-between border-t border-night/10 pt-5">
          <button
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0}
            className="btn-ghost disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
          {step < steps.length - 1 ? (
            <button
              onClick={() => canNext && setStep((s) => s + 1)}
              disabled={!canNext}
              className="btn-primary disabled:cursor-not-allowed disabled:opacity-40"
            >
              Continue <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              onClick={launch}
              disabled={launching || !agentId || !csv}
              className="btn-primary disabled:cursor-not-allowed disabled:opacity-40"
            >
              {launching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
              {when === "now" ? "Launch outreach" : "Create outreach"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- helpers ---------- */

function CsvPreview({ csv }: { csv: ParsedCsv }) {
  return (
    <div className="mt-4 overflow-hidden rounded-xl border border-night/10">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-night/10 bg-night/[0.03]">
              {csv.fields.map((f) => (
                <th key={f} className="whitespace-nowrap px-4 py-2.5 text-left font-medium text-night/60">
                  {f}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {csv.rows.slice(0, 5).map((r, i) => (
              <tr key={i} className="border-b border-night/[0.05] last:border-0">
                {csv.fields.map((f) => (
                  <td key={f} className="whitespace-nowrap px-4 py-2.5 text-night/70">
                    {r[f]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function MapRow({
  label,
  value,
  onChange,
  fields,
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  fields: string[];
  required?: boolean;
}) {
  return (
    <div className="flex items-center gap-4">
      <div className="w-36 shrink-0 text-sm text-night/70">
        {label}
        {required && <span className="text-rose-400"> *</span>}
      </div>
      <ArrowRight className="h-4 w-4 shrink-0 text-night/25" />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="input-field cursor-pointer"
      >
        <option value="" className="bg-ink-900">Select column…</option>
        {fields.map((f) => (
          <option key={f} value={f} className="bg-ink-900">{f}</option>
        ))}
      </select>
    </div>
  );
}

function loadSampleCsv(
  setCsv: (c: ParsedCsv) => void,
  setMapping: (m: { phone: string; name: string }) => void
) {
  const rows = [
    { name: "Aarav Sharma", phone: "+91 98201 44012", city: "Mumbai" },
    { name: "Diya Patel", phone: "+91 99001 23344", city: "Ahmedabad" },
    { name: "Rohan Mehta", phone: "+91 90080 11223", city: "Pune" },
    { name: "Emily Davis", phone: "+1 415 555 0188", city: "San Francisco" },
    { name: "Liam Brown", phone: "+1 628 555 0117", city: "Austin" },
  ];
  setCsv({ fields: ["name", "phone", "city"], rows, fileName: "sample-contacts.csv" });
  setMapping({ phone: "phone", name: "name" });
}
