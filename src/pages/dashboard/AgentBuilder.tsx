import { useEffect, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Save,
  Play,
  Bot,
  Brain,
  Mic,
  AudioLines,
  Sliders,
  Sparkles,
  Phone,
  Copy,
  Check,
  Rocket,
  Loader2,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { VoiceWave } from "@/components/shared/VoiceWave";
import { useApi } from "@/hooks/useApi";
import { userApi, type ApiAgent } from "@/lib/api";
import { providers } from "@/lib/mockData";
import { cn } from "@/lib/utils";

const tabs = [
  { id: "model", label: "Model", icon: Brain },
  { id: "transcriber", label: "Transcriber", icon: Mic },
  { id: "voice", label: "Voice", icon: AudioLines },
  { id: "advanced", label: "Advanced", icon: Sliders },
] as const;

type TabId = (typeof tabs)[number]["id"];

const sttProviders = providers.filter((p) => p.kind === "stt");
const llmProvider = providers.find((p) => p.id === "openai")!;
const ttsProviders = providers.filter((p) => p.kind === "tts");

export default function AgentBuilder() {
  const { id } = useParams();
  const navigate = useNavigate();

  const { data: loaded } = useApi(
    () => (id ? userApi.getAgent(id) : Promise.resolve(null as ApiAgent | null)),
    [id]
  );

  const [tab, setTab] = useState<TabId>("model");
  const [name, setName] = useState("Untitled Agent");
  const [status, setStatus] = useState("draft");
  const [description, setDescription] = useState("");
  const [firstMessage, setFirstMessage] = useState(
    "Hi, this is your AI assistant calling. Is now a good time?"
  );
  const [systemPrompt, setSystemPrompt] = useState(
    "You are a friendly, concise outbound calling assistant. Keep replies under two sentences and always sound natural."
  );
  const [recordingDisclosure, setRecordingDisclosure] = useState("");
  const [llmModel, setLlmModel] = useState("gpt-4o");
  const [temperature, setTemperature] = useState(0.6);
  const [stt, setStt] = useState("Deepgram");
  const [tts, setTts] = useState("Cartesia");
  const [language, setLanguage] = useState("English (India)");
  const [busy, setBusy] = useState<null | "save" | "publish">(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loaded) return;
    setName(loaded.name);
    setStatus(loaded.status);
    setDescription(loaded.description);
    setFirstMessage(loaded.firstMessage);
    setSystemPrompt(loaded.systemPrompt);
    setRecordingDisclosure(loaded.recordingDisclosure || "");
    setLlmModel(loaded.llmModel);
    setTemperature(loaded.temperature);
    setStt(loaded.sttProvider || "Deepgram");
    setTts(loaded.ttsProvider || "Cartesia");
    setLanguage(loaded.language || "English (India)");
  }, [loaded]);

  async function persist(): Promise<string> {
    const config = {
      description,
      language,
      voice: loaded?.voice ?? "",
      ttsProvider: tts,
      sttProvider: stt,
      llmModel,
      firstMessage,
      systemPrompt,
      temperature,
      recordingDisclosure,
    };
    if (id) {
      await userApi.updateAgent(id, { name, config });
      return id;
    }
    const created = await userApi.createAgent({ name, config });
    return created.id;
  }

  async function onSave() {
    setBusy("save");
    setError(null);
    try {
      await persist();
      navigate("/dashboard/agents");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(null);
    }
  }

  async function onPublish() {
    setBusy("publish");
    setError(null);
    try {
      const aid = await persist();
      await userApi.publishAgent(aid);
      navigate("/dashboard/agents");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Publish failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <Link
        to="/dashboard/agents"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-night/50 transition hover:text-night"
      >
        <ArrowLeft className="h-4 w-4" /> Back to agents
      </Link>

      {/* Premium header */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="card-surface mb-5 p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center gap-4">
          <span className="relative grid h-12 w-12 place-items-center rounded-2xl bg-brand-gradient text-night shadow-glow">
            <Bot className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl font-bold tracking-tight text-night sm:text-2xl">
                {name}
              </h1>
              <Badge
                tone={status === "active" ? "success" : status === "paused" ? "warning" : "neutral"}
                dot
              >
                {status === "active" ? "Published" : status === "paused" ? "Paused" : "Draft"}
              </Badge>
            </div>
            <IdChip id={id ?? "draft"} />
          </div>
          <div className="flex items-center gap-2">
            <button onClick={onSave} disabled={busy !== null} className="btn-ghost disabled:opacity-60">
              {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
            </button>
            <button onClick={onPublish} disabled={busy !== null} className="btn-primary disabled:opacity-60">
              {busy === "publish" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />} Publish
            </button>
          </div>
        </div>

        {error && (
          <p className="mt-4 rounded-lg border border-rose-500/20 bg-rose-500/[0.06] px-3 py-2 text-sm text-rose-600">
            {error}
          </p>
        )}

        {/* Cost & latency strips */}
        <div className="mt-6 grid gap-6 border-t border-night/[0.07] pt-5 sm:grid-cols-2">
          <MetricStrip
            label="Average cost"
            value="~$0.08"
            unit="/min"
            segments={[
              { color: "#13ef93", pct: 18, label: "Transcriber" },
              { color: "#f5a623", pct: 30, label: "Model" },
              { color: "#a78bfa", pct: 36, label: "Voice" },
              { color: "#cbd5e1", pct: 16, label: "Platform" },
            ]}
          />
          <MetricStrip
            label="Average latency"
            value="~850"
            unit="ms"
            segments={[
              { color: "#13ef93", pct: 14, label: "Transcriber" },
              { color: "#f5a623", pct: 48, label: "Model" },
              { color: "#a78bfa", pct: 30, label: "Voice" },
              { color: "#cbd5e1", pct: 8, label: "Network" },
            ]}
          />
        </div>
      </motion.div>

      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        {/* Config */}
        <div className="space-y-5">
          {/* Identity */}
          <div className="card-surface p-6">
            <SectionTitle icon={Bot} title="Identity" />
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Agent name">
                <input value={name} onChange={(e) => setName(e.target.value)} className="input-field" />
              </Field>
              <Field label="Language">
                <Select
                  value={language}
                  onChange={setLanguage}
                  options={["English (India)", "English (US)", "Hindi + English", "Hindi", "Tamil", "Telugu"]}
                />
              </Field>
            </div>
            <Field label="First message" className="mt-4">
              <textarea
                value={firstMessage}
                onChange={(e) => setFirstMessage(e.target.value)}
                rows={2}
                className="input-field resize-none"
              />
            </Field>
            <Field label="Recording disclosure" className="mt-4">
              <textarea
                value={recordingDisclosure}
                onChange={(e) => setRecordingDisclosure(e.target.value)}
                rows={2}
                placeholder="Spoken before the first message on recorded calls. Leave blank to disable."
                className="input-field resize-none"
              />
              <div className="mt-1.5 flex items-center justify-between">
                <p className="text-xs text-night/50">
                  Played at call start when the call is recorded — required for compliance.
                </p>
                {!recordingDisclosure && (
                  <button
                    type="button"
                    onClick={() =>
                      setRecordingDisclosure(
                        "This call is being recorded for quality and training purposes."
                      )
                    }
                    className="text-xs font-medium text-brand-600 hover:text-brand-700"
                  >
                    Use recommended
                  </button>
                )}
              </div>
            </Field>
          </div>

          {/* Tabs */}
          <div className="card-surface overflow-hidden">
            <div className="flex border-b border-night/10">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "relative flex flex-1 items-center justify-center gap-2 px-3 py-3.5 text-sm font-medium transition",
                    tab === t.id ? "text-night" : "text-night/45 hover:text-night/75"
                  )}
                >
                  <t.icon className="h-4 w-4" />
                  <span className="hidden sm:inline">{t.label}</span>
                  {tab === t.id && (
                    <motion.span
                      layoutId="builder-tab"
                      className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brand-gradient"
                    />
                  )}
                </button>
              ))}
            </div>

            <div className="p-6">
                <motion.div
                  key={tab}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                >
                  {tab === "model" && (
                    <div className="space-y-4">
                      <Field label="LLM provider">
                        <div className="flex items-center gap-2 rounded-xl border border-night/10 bg-ink-950/40 px-3.5 py-2.5">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ background: llmProvider.logoColor }} />
                          <span className="text-sm text-night">OpenAI</span>
                          <Badge tone="success" className="ml-auto">connected</Badge>
                        </div>
                      </Field>
                      <Field label="Model">
                        <Select value={llmModel} onChange={setLlmModel} options={llmProvider.models} />
                      </Field>
                      <Field label="System prompt">
                        <textarea
                          value={systemPrompt}
                          onChange={(e) => setSystemPrompt(e.target.value)}
                          rows={7}
                          className="input-field resize-none font-mono text-[13px] leading-relaxed"
                        />
                      </Field>
                      <button className="inline-flex items-center gap-1.5 text-sm text-brand-600 hover:text-brand-700">
                        <Sparkles className="h-3.5 w-3.5" /> Improve prompt with AI
                      </button>
                    </div>
                  )}

                  {tab === "transcriber" && (
                    <div className="space-y-4">
                      <Field label="Speech-to-text provider">
                        <div className="grid gap-2.5 sm:grid-cols-3">
                          {sttProviders.map((p) => (
                            <ProviderTile
                              key={p.id}
                              name={p.name}
                              color={p.logoColor}
                              active={stt === p.name}
                              beta={p.status === "beta"}
                              onClick={() => setStt(p.name)}
                            />
                          ))}
                        </div>
                      </Field>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Model">
                          <Select
                            value={sttProviders.find((p) => p.name === stt)?.models[0] ?? ""}
                            onChange={() => {}}
                            options={sttProviders.find((p) => p.name === stt)?.models ?? []}
                          />
                        </Field>
                        <Field label="Endpointing">
                          <Select value="Smart (recommended)" onChange={() => {}} options={["Smart (recommended)", "Fixed 500ms", "Fixed 800ms"]} />
                        </Field>
                      </div>
                      <Toggle label="Denoise background audio" defaultOn />
                    </div>
                  )}

                  {tab === "voice" && (
                    <div className="space-y-4">
                      <Field label="Text-to-speech provider">
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {ttsProviders.map((p) => (
                            <ProviderTile
                              key={p.id}
                              name={p.name}
                              color={p.logoColor}
                              active={tts === p.name}
                              onClick={() => setTts(p.name)}
                            />
                          ))}
                        </div>
                      </Field>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Voice model">
                          <Select
                            value={ttsProviders.find((p) => p.name === tts)?.models[0] ?? ""}
                            onChange={() => {}}
                            options={ttsProviders.find((p) => p.name === tts)?.models ?? []}
                          />
                        </Field>
                        <Field label="Voice">
                          <Select value="Riya — warm" onChange={() => {}} options={["Riya — warm", "Arjun — calm", "Maya — upbeat", "Kabir — neutral"]} />
                        </Field>
                      </div>
                      <div className="flex items-center justify-between rounded-xl border border-night/10 bg-ink-950/40 px-4 py-3">
                        <div className="flex items-center gap-3">
                          <button className="grid h-9 w-9 place-items-center rounded-full bg-brand-gradient text-night">
                            <Play className="h-4 w-4" />
                          </button>
                          <span className="text-sm text-night/70">Preview voice</span>
                        </div>
                        <VoiceWave bars={18} />
                      </div>
                    </div>
                  )}

                  {tab === "advanced" && (
                    <div className="space-y-5">
                      <Field label={`Temperature · ${temperature.toFixed(2)}`}>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={temperature}
                          onChange={(e) => setTemperature(parseFloat(e.target.value))}
                          className="w-full accent-brand-500"
                        />
                      </Field>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Max call duration">
                          <Select value="5 minutes" onChange={() => {}} options={["2 minutes", "5 minutes", "10 minutes", "No limit"]} />
                        </Field>
                        <Field label="Silence timeout">
                          <Select value="10 seconds" onChange={() => {}} options={["5 seconds", "10 seconds", "20 seconds"]} />
                        </Field>
                      </div>
                      <Toggle label="Allow interruptions (barge-in)" defaultOn />
                      <Toggle label="Voicemail detection" defaultOn />
                      <Toggle label="Record calls" />
                      <Field label="End-call phrases">
                        <input className="input-field" defaultValue="goodbye, talk later, not interested" />
                      </Field>
                    </div>
                  )}
                </motion.div>
            </div>
          </div>
        </div>

        {/* Live preview */}
        <div className="lg:sticky lg:top-20 lg:self-start">
          <div className="card-surface overflow-hidden">
            <div className="border-b border-night/10 px-5 py-3.5">
              <p className="text-sm font-medium text-night">Live preview</p>
            </div>
            <div className="space-y-4 p-5">
              <div className="flex items-center gap-3">
                <span className="relative grid h-12 w-12 place-items-center rounded-full bg-brand-gradient">
                  <Bot className="h-5 w-5 text-night" />
                  <span className="absolute inset-0 animate-pulse-ring rounded-full border border-brand-400/60" />
                </span>
                <div>
                  <p className="font-semibold text-night">{name}</p>
                  <p className="text-xs text-night/45">{language}</p>
                </div>
              </div>

              <div className="rounded-xl bg-ink-950/50 p-4">
                <p className="text-xs uppercase tracking-wider text-night/35">Opening line</p>
                <p className="mt-1.5 text-sm text-night/85">“{firstMessage}”</p>
              </div>

              <div className="space-y-2">
                <PipelineRow icon={Mic} label="Transcriber" value={stt} color="#13ef93" meta="$0.01/min · 100ms" />
                <PipelineRow icon={Brain} label="Model" value={`OpenAI · ${llmModel}`} color="#10a37f" meta="$0.02/min · 400ms" />
                <PipelineRow icon={AudioLines} label="Voice" value={tts} color="#a78bfa" meta="$0.03/min · 250ms" />
              </div>

              <div className="flex items-center justify-center rounded-xl bg-ink-950/50 py-4">
                <VoiceWave bars={26} />
              </div>

              <Link to="/dashboard/playground" className="btn-primary w-full py-2.5">
                <Phone className="h-4 w-4" /> Talk to this agent
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- small building blocks ---------- */

function SectionTitle({ icon: Icon, title }: { icon: typeof Bot; title: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-night/[0.04] text-brand-700">
        <Icon className="h-4 w-4" />
      </span>
      <h3 className="font-display text-lg font-semibold text-night">{title}</h3>
    </div>
  );
}

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="mb-1.5 block text-sm text-night/60">{label}</label>
      {children}
    </div>
  );
}

function Select({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="input-field cursor-pointer appearance-none bg-[length:14px] bg-[right_0.9rem_center] bg-no-repeat pr-9"
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='white' stroke-opacity='0.5' stroke-width='2'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E\")",
      }}
    >
      {options.map((o) => (
        <option key={o} value={o} className="bg-ink-900 text-night">
          {o}
        </option>
      ))}
    </select>
  );
}

function ProviderTile({
  name,
  color,
  active,
  beta,
  onClick,
}: {
  name: string;
  color: string;
  active: boolean;
  beta?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-left transition",
        active
          ? "border-brand-500/50 bg-brand-500/10"
          : "border-night/10 bg-ink-950/40 hover:border-night/25"
      )}
    >
      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
      <span className="flex-1 text-sm font-medium text-night">{name}</span>
      {beta && <span className="rounded bg-amber-500/15 px-1.5 text-[10px] font-semibold text-amber-600">beta</span>}
    </button>
  );
}

function Toggle({ label, defaultOn = false }: { label: string; defaultOn?: boolean }) {
  const [on, setOn] = useState(defaultOn);
  return (
    <button
      onClick={() => setOn((o) => !o)}
      className="flex w-full items-center justify-between rounded-xl border border-night/[0.06] bg-ink-950/40 px-4 py-3 text-left"
    >
      <span className="text-sm text-night/75">{label}</span>
      <span
        className={cn(
          "relative h-6 w-11 rounded-full transition-colors",
          on ? "bg-brand-500" : "bg-night/15"
        )}
      >
        <motion.span
          layout
          transition={{ type: "spring", stiffness: 500, damping: 30 }}
          className={cn(
            "absolute top-0.5 h-5 w-5 rounded-full bg-white",
            on ? "left-[1.375rem]" : "left-0.5"
          )}
        />
      </span>
    </button>
  );
}

function PipelineRow({
  icon: Icon,
  label,
  value,
  color,
  meta,
}: {
  icon: typeof Bot;
  label: string;
  value: string;
  color: string;
  meta?: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-night/[0.06] bg-ink-950/40 px-3.5 py-2.5">
      <span className="grid h-8 w-8 place-items-center rounded-lg" style={{ background: `${color}22`, color }}>
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] uppercase tracking-wider text-night/35">{label}</p>
        <p className="truncate text-sm font-medium text-night/85">{value}</p>
      </div>
      {meta && (
        <span className="shrink-0 font-mono text-[10px] text-night/40">{meta}</span>
      )}
    </div>
  );
}

function IdChip({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard?.writeText(id);
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      }}
      className="mt-1 inline-flex items-center gap-1.5 rounded-md bg-night/[0.04] px-2 py-0.5 font-mono text-[11px] text-night/45 transition hover:text-night"
    >
      {id}
      {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
    </button>
  );
}

function MetricStrip({
  label,
  value,
  unit,
  segments,
}: {
  label: string;
  value: string;
  unit: string;
  segments: { color: string; pct: number; label: string }[];
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <p className="text-[11px] font-bold uppercase tracking-wider text-night/40">{label}</p>
        <p className="font-display text-lg font-bold text-night">
          {value}
          <span className="text-xs font-semibold text-night/40"> {unit}</span>
        </p>
      </div>
      <div className="mt-2 flex h-1.5 gap-1 overflow-hidden">
        {segments.map((s) => (
          <motion.span
            key={s.label}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.7, ease: "easeOut" }}
            className="h-full origin-left rounded-full"
            style={{ width: `${s.pct}%`, background: s.color }}
          />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-3">
        {segments.map((s) => (
          <span key={s.label} className="flex items-center gap-1.5 text-[10px] text-night/45">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}
