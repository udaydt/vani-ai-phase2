import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Room,
  RoomEvent,
  Track,
  ConnectionState,
  type RemoteTrack,
  type RemoteTrackPublication,
  type RemoteParticipant,
  type TranscriptionSegment,
  type Participant,
} from "livekit-client";
import { Phone, PhoneOff, Mic, MicOff, Bot, User, Loader2, Settings2, AlertCircle } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { VoiceWave } from "@/components/shared/VoiceWave";
import { useApi } from "@/hooks/useApi";
import { userApi, type ApiAgent } from "@/lib/api";
import { cn, formatDuration } from "@/lib/utils";

type CallState = "idle" | "connecting" | "active" | "ended" | "error";
interface Line {
  id: string;
  who: "agent" | "user";
  text: string;
  final: boolean;
}

export default function TestAgent() {
  const { data: agents } = useApi(() => userApi.listAgents(), []);
  const [agentId, setAgentId] = useState<string>("");
  const [state, setState] = useState<CallState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [seconds, setSeconds] = useState(0);
  const [micOn, setMicOn] = useState(false);
  const [agentJoined, setAgentJoined] = useState(false);

  const roomRef = useRef<Room | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const agent = agents?.find((a) => a.id === agentId) ?? agents?.[0];

  // default selection once agents load
  useEffect(() => {
    if (!agentId && agents && agents.length) setAgentId(agents[0].id);
  }, [agents, agentId]);

  // call timer
  useEffect(() => {
    if (state !== "active") return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [state]);

  // autoscroll transcript
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [lines]);

  // tear down on unmount
  useEffect(() => () => void roomRef.current?.disconnect(), []);

  function upsertSegments(segs: TranscriptionSegment[], who: "agent" | "user") {
    setLines((prev) => {
      const next = [...prev];
      for (const s of segs) {
        const idx = next.findIndex((l) => l.id === s.id);
        const line: Line = { id: s.id, who, text: s.text, final: s.final };
        if (idx >= 0) next[idx] = line;
        else next.push(line);
      }
      return next;
    });
  }

  async function startCall() {
    if (!agent) return;
    setState("connecting");
    setError(null);
    setLines([]);
    setSeconds(0);
    setAgentJoined(false);

    try {
      const { url, token } = await userApi.playgroundToken(agent.id);
      const room = new Room({ adaptiveStream: true, dynacast: true });
      roomRef.current = room;

      room
        .on(RoomEvent.ConnectionStateChanged, (s) => {
          if (s === ConnectionState.Connected) setState("active");
          if (s === ConnectionState.Disconnected) setState((cur) => (cur === "error" ? cur : "ended"));
        })
        .on(RoomEvent.ParticipantConnected, () => {
          // any remote participant in a playground room is the agent worker
          setAgentJoined(true);
        })
        .on(
          RoomEvent.TrackSubscribed,
          (track: RemoteTrack, _pub: RemoteTrackPublication, _p: RemoteParticipant) => {
            if (track.kind === Track.Kind.Audio && audioRef.current) {
              track.attach(audioRef.current);
              setAgentJoined(true);
            }
          }
        )
        .on(
          RoomEvent.TranscriptionReceived,
          (segs: TranscriptionSegment[], participant?: Participant) => {
            upsertSegments(segs, participant?.isLocal ? "user" : "agent");
          }
        );

      await room.connect(url, token);
      // try mic; ok if it fails (e.g. no device / permission) — call still connects
      try {
        await room.localParticipant.setMicrophoneEnabled(true);
        setMicOn(true);
      } catch {
        setMicOn(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to connect");
      setState("error");
      roomRef.current?.disconnect();
      roomRef.current = null;
    }
  }

  function endCall() {
    roomRef.current?.disconnect();
    roomRef.current = null;
    setState("ended");
    setMicOn(false);
    setAgentJoined(false);
  }

  async function toggleMic() {
    const room = roomRef.current;
    if (!room) return;
    const next = !micOn;
    try {
      await room.localParticipant.setMicrophoneEnabled(next);
      setMicOn(next);
    } catch {
      /* device unavailable */
    }
  }

  const busy = state === "connecting" || state === "active";

  return (
    <div>
      <PageHeader
        title="Playground"
        subtitle="Have a live conversation with your agent before going to production."
        actions={<Badge tone="info" dot>LiveKit session</Badge>}
      />

      <audio ref={audioRef} autoPlay className="hidden" />

      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        {/* Config rail */}
        <div className="space-y-4">
          <div className="card-surface p-5">
            <label className="mb-2 block text-sm text-night/60">Agent under test</label>
            {!agents ? (
              <div className="grid place-items-center py-6"><Loader2 className="h-5 w-5 animate-spin text-brand-500" /></div>
            ) : agents.length === 0 ? (
              <p className="text-sm text-night/45">No agents yet — create one first.</p>
            ) : (
              <div className="space-y-2">
                {agents.map((a) => (
                  <button
                    key={a.id}
                    disabled={busy}
                    onClick={() => setAgentId(a.id)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition disabled:opacity-50",
                      agent?.id === a.id ? "border-brand-500/50 bg-brand-500/10" : "border-night/10 hover:border-night/25"
                    )}
                  >
                    <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-gradient">
                      <Bot className="h-4 w-4 text-night" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-night">{a.name}</p>
                      <p className="truncate text-xs text-night/40">{a.language || "—"}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {agent && (
            <div className="card-surface p-5">
              <div className="mb-3 flex items-center gap-2 text-sm text-night/60">
                <Settings2 className="h-4 w-4" /> Pipeline
              </div>
              <div className="space-y-2 text-sm">
                <Row label="Transcriber" value={agent.sttProvider} />
                <Row label="Model" value={`OpenAI · ${agent.llmModel}`} />
                <Row label="Voice" value={agent.ttsProvider} />
                <Row label="Temperature" value={agent.temperature.toFixed(2)} />
              </div>
            </div>
          )}
        </div>

        {/* Call surface */}
        <div className="card-surface relative flex min-h-[560px] flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-night/10 px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="relative grid h-11 w-11 place-items-center rounded-full bg-brand-gradient">
                <Bot className="h-5 w-5 text-night" />
                {state === "active" && (
                  <span className="absolute inset-0 animate-pulse-ring rounded-full border border-brand-400/60" />
                )}
              </span>
              <div>
                <p className="font-semibold text-night">{agent?.name ?? "Agent"}</p>
                <p className="text-xs text-night/45">
                  {state === "active" ? (
                    <span className="text-emerald-600">● Live · {formatDuration(seconds)}{agentJoined ? "" : " · waiting for agent"}</span>
                  ) : state === "connecting" ? (
                    "Connecting…"
                  ) : state === "ended" ? (
                    `Call ended · ${formatDuration(seconds)}`
                  ) : state === "error" ? (
                    <span className="text-rose-600">Connection failed</span>
                  ) : (
                    "Ready"
                  )}
                </p>
              </div>
            </div>
            {state === "active" && <VoiceWave bars={16} active={agentJoined} />}
          </div>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-5">
            {state === "idle" && (
              <div className="grid h-full place-items-center text-center">
                <div>
                  <motion.span
                    animate={{ scale: [1, 1.05, 1] }}
                    transition={{ duration: 2.5, repeat: Infinity }}
                    className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-brand-gradient shadow-glow"
                  >
                    <Phone className="h-8 w-8 text-night" />
                  </motion.span>
                  <p className="mt-5 font-display text-lg font-semibold text-night">Start a test call</p>
                  <p className="mx-auto mt-1 max-w-xs text-sm text-night/45">
                    Connects you to a live LiveKit room with your agent. Allow microphone access to talk.
                  </p>
                </div>
              </div>
            )}

            {state === "connecting" && (
              <div className="grid h-full place-items-center">
                <div className="flex flex-col items-center gap-3 text-night/60">
                  <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
                  <p className="text-sm">Establishing LiveKit session…</p>
                </div>
              </div>
            )}

            {state === "error" && (
              <div className="grid h-full place-items-center text-center">
                <div className="max-w-sm">
                  <AlertCircle className="mx-auto h-8 w-8 text-rose-500" />
                  <p className="mt-3 text-sm text-night/70">{error}</p>
                </div>
              </div>
            )}

            {(state === "active" || state === "ended") && lines.length === 0 && (
              <div className="grid h-full place-items-center text-sm text-night/40">
                {agentJoined ? "Say hello…" : "Connected. Waiting for the agent to join…"}
              </div>
            )}

            {(state === "active" || state === "ended") &&
              lines.map((m) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 10, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  className={cn("flex items-end gap-2", m.who === "user" && "flex-row-reverse")}
                >
                  <span
                    className={cn(
                      "grid h-7 w-7 shrink-0 place-items-center rounded-full",
                      m.who === "agent" ? "bg-brand-gradient" : "bg-night/10"
                    )}
                  >
                    {m.who === "agent" ? <Bot className="h-3.5 w-3.5 text-night" /> : <User className="h-3.5 w-3.5 text-night/70" />}
                  </span>
                  <div
                    className={cn(
                      "max-w-[75%] rounded-2xl px-3.5 py-2.5 text-sm",
                      m.who === "agent" ? "rounded-bl-sm bg-brand-500/15 text-night/90" : "rounded-br-sm bg-night/[0.06] text-night/80",
                      !m.final && "opacity-60"
                    )}
                  >
                    {m.text}
                  </div>
                </motion.div>
              ))}
          </div>

          {/* controls */}
          <div className="border-t border-night/10 p-4">
            {state === "idle" || state === "ended" || state === "error" ? (
              <button onClick={startCall} disabled={!agent} className="btn-primary w-full py-3 disabled:opacity-50">
                <Phone className="h-4 w-4" /> {state === "idle" ? "Start test call" : "Call again"}
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={toggleMic}
                  className={cn(
                    "grid h-11 w-11 shrink-0 place-items-center rounded-xl border transition",
                    micOn ? "border-brand-500/40 bg-brand-500/10 text-brand-700" : "border-night/10 bg-night/[0.03] text-night/60 hover:bg-night/[0.07]"
                  )}
                  title={micOn ? "Mute" : "Unmute"}
                >
                  {micOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                </button>
                <div className="flex-1 text-center text-sm text-night/45">
                  {micOn ? "Listening — just talk" : "Mic off"}
                </div>
                <button
                  onClick={endCall}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-rose-500/90 text-white transition hover:bg-rose-500"
                  title="End call"
                >
                  <PhoneOff className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-night/45">{label}</span>
      <span className="truncate text-right text-night/80">{value}</span>
    </div>
  );
}
