import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Room,
  RoomEvent,
  Track,
  type RemoteTrack,
} from "livekit-client";
import {
  Radio,
  Headphones,
  Mic,
  PhoneForwarded,
  PhoneOff,
  Loader2,
  Bot,
  User,
  AlertCircle,
  Activity,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { useApi } from "@/hooks/useApi";
import { userApi, ApiError, type CallListItem } from "@/lib/api";
import { cn, formatDuration, timeAgo } from "@/lib/utils";

type Tone = "success" | "warning" | "danger" | "info" | "neutral";
const statusTone: Record<string, Tone> = {
  queued: "neutral",
  dialing: "info",
  ringing: "info",
  "in-progress": "success",
};
type MonitorState = "idle" | "connecting" | "listening" | "takeover";

export default function Monitor() {
  const { data: active, refetch } = useApi(() => userApi.listActiveCalls(), []);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Poll the active feed continuously.
  useEffect(() => {
    const t = setInterval(refetch, 2500);
    return () => clearInterval(t);
  }, [refetch]);

  const list = active ?? [];
  // Keep selection valid; default to the first active call.
  useEffect(() => {
    if (list.length === 0) {
      setSelectedId(null);
    } else if (!selectedId || !list.some((c) => c.id === selectedId)) {
      setSelectedId(list[0].id);
    }
  }, [list, selectedId]);

  return (
    <div>
      <PageHeader
        title="Live Monitor"
        subtitle="Watch calls as they happen — listen in, take over, or transfer to a human."
        actions={
          <Badge tone={list.length ? "success" : "neutral"} dot>
            {list.length} live
          </Badge>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        {/* Active feed */}
        <div className="card-surface flex max-h-[70vh] flex-col overflow-hidden">
          <div className="flex items-center gap-2 border-b border-night/10 px-4 py-3 text-sm font-medium text-night/60">
            <Radio className="h-4 w-4 text-brand-600" /> Active calls
          </div>
          <div className="flex-1 overflow-y-auto">
            {list.length === 0 ? (
              <div className="grid place-items-center gap-2 py-16 text-center">
                <Activity className="h-7 w-7 text-night/25" />
                <p className="text-sm text-night/45">No live calls right now.</p>
              </div>
            ) : (
              list.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelectedId(c.id)}
                  className={cn(
                    "flex w-full items-center gap-3 border-b border-night/[0.05] px-4 py-3 text-left transition last:border-0",
                    selectedId === c.id ? "bg-brand-50/60" : "hover:bg-night/[0.02]"
                  )}
                >
                  <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-gradient">
                    <Bot className="h-4 w-4 text-night" />
                    <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-sm font-semibold text-night">{c.toNumber}</p>
                    <p className="truncate text-xs text-night/45">{c.agentName || "—"}</p>
                  </div>
                  <Badge tone={statusTone[c.status] ?? "neutral"} dot>{c.status}</Badge>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Live call surface */}
        {selectedId ? (
          <MonitorPanel callId={selectedId} onEnded={refetch} />
        ) : (
          <div className="card-surface grid min-h-[400px] place-items-center text-center">
            <div>
              <Headphones className="mx-auto h-8 w-8 text-night/20" />
              <p className="mt-3 text-sm text-night/45">Select a live call to monitor it.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function MonitorPanel({ callId, onEnded }: { callId: string; onEnded: () => void }) {
  const { data: call, refetch } = useApi(() => userApi.getCall(callId), [callId]);
  const [state, setState] = useState<MonitorState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [transferTo, setTransferTo] = useState("");
  const [acting, setActing] = useState(false);
  const roomRef = useRef<Room | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const isLive = call ? ["queued", "dialing", "ringing", "in-progress"].includes(call.status) : false;

  // Poll the selected call's transcript/status while live.
  useEffect(() => {
    if (!isLive) return;
    const t = setInterval(refetch, 2500);
    return () => clearInterval(t);
  }, [isLive, refetch]);

  // Disconnect audio when switching calls or unmounting.
  useEffect(() => {
    return () => {
      roomRef.current?.disconnect();
      roomRef.current = null;
    };
  }, [callId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [call?.transcript.length]);

  async function connect(mode: "listen" | "takeover") {
    setError(null);
    setState("connecting");
    try {
      const { url, token } = await userApi.monitorToken(callId, mode);
      const room = new Room();
      roomRef.current = room;
      room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
        if (track.kind === Track.Kind.Audio && audioRef.current) track.attach(audioRef.current);
      });
      await room.connect(url, token);
      if (mode === "takeover") {
        try { await room.localParticipant.setMicrophoneEnabled(true); } catch { /* no mic */ }
      }
      setState(mode === "takeover" ? "takeover" : "listening");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't connect to the call");
      setState("idle");
      roomRef.current?.disconnect();
      roomRef.current = null;
    }
  }

  function disconnect() {
    roomRef.current?.disconnect();
    roomRef.current = null;
    setState("idle");
  }

  async function act(fn: () => Promise<unknown>) {
    setActing(true);
    setError(null);
    try {
      await fn();
      refetch();
      onEnded();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Action failed");
    } finally {
      setActing(false);
    }
  }

  async function transfer() {
    if (!transferTo.trim()) return;
    await act(() => userApi.transferCall(callId, transferTo.trim()));
    setTransferTo("");
  }

  function endCall() {
    disconnect();
    return act(() => userApi.hangupCall(callId));
  }

  return (
    <div className="card-surface flex min-h-[400px] flex-col">
      <audio ref={audioRef} autoPlay className="hidden" />

      <div className="flex items-center justify-between border-b border-night/10 px-5 py-4">
        <div className="min-w-0">
          <p className="font-mono font-bold text-night">{call?.toNumber ?? "Call"}</p>
          <p className="text-xs text-night/45">
            {call?.agentName || "—"}{call?.fromNumber ? ` · from ${call.fromNumber}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {state === "listening" && <Badge tone="info" dot>Listening</Badge>}
          {state === "takeover" && <Badge tone="danger" dot>You're live</Badge>}
          {call && <Badge tone={statusTone[call.status] ?? "neutral"} dot>{call.status}</Badge>}
        </div>
      </div>

      {/* live transcript */}
      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-5">
        {!call ? (
          <div className="grid h-full place-items-center"><Loader2 className="h-5 w-5 animate-spin text-brand-500" /></div>
        ) : call.transcript.length === 0 ? (
          <div className="grid h-full place-items-center text-sm text-night/40">
            {isLive ? "Waiting for the conversation…" : "Call ended."}
          </div>
        ) : (
          call.transcript.map((m) => (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn("flex items-end gap-2", m.role === "user" && "flex-row-reverse")}
            >
              <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full", m.role === "agent" ? "bg-brand-gradient" : "bg-night/10")}>
                {m.role === "agent" ? <Bot className="h-3.5 w-3.5 text-night" /> : <User className="h-3.5 w-3.5 text-night/70" />}
              </span>
              <div className={cn("max-w-[75%] rounded-2xl px-3.5 py-2.5 text-sm", m.role === "agent" ? "rounded-bl-sm bg-brand-500/15 text-night/90" : "rounded-br-sm bg-night/[0.06] text-night/80")}>
                {m.text}
              </div>
            </motion.div>
          ))
        )}
      </div>

      {error && (
        <div className="mx-5 mb-2 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4" /> {error}
        </div>
      )}

      {/* controls */}
      <div className="border-t border-night/10 p-4">
        {!isLive ? (
          <p className="text-center text-sm text-night/45">This call is no longer live.</p>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {state === "idle" || state === "connecting" ? (
              <button onClick={() => connect("listen")} disabled={state === "connecting"} className="btn-ghost">
                {state === "connecting" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Headphones className="h-4 w-4" />} Listen in
              </button>
            ) : (
              <button onClick={disconnect} className="btn-ghost text-night/70">
                <PhoneOff className="h-4 w-4" /> Stop listening
              </button>
            )}
            {state === "takeover" ? (
              <Badge tone="danger" dot>Mic live</Badge>
            ) : (
              <button onClick={() => connect("takeover")} disabled={state === "connecting"} className="btn-ghost">
                <Mic className="h-4 w-4" /> Take over
              </button>
            )}

            <div className="ml-auto flex items-center gap-2">
              <div className="relative">
                <PhoneForwarded className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-night/30" />
                <input
                  value={transferTo}
                  onChange={(e) => setTransferTo(e.target.value)}
                  placeholder="+91… transfer to"
                  className="input-field w-44 py-2 pl-9 font-mono text-sm"
                />
              </div>
              <button onClick={transfer} disabled={acting || !transferTo.trim()} className="btn-ghost disabled:opacity-40">
                {acting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Transfer"}
              </button>
              <button onClick={endCall} disabled={acting} className="grid h-9 w-9 place-items-center rounded-xl bg-rose-500/90 text-white transition hover:bg-rose-500" title="End call">
                <PhoneOff className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
