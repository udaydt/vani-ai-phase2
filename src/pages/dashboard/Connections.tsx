import { useState } from "react";
import { motion } from "framer-motion";
import {
  Search,
  Check,
  AudioLines,
  Mic,
  Brain,
  PhoneCall,
  KeyRound,
  Plug,
  Loader2,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { StaggerGroup, StaggerItem } from "@/components/shared/AnimatedSection";
import { useApi } from "@/hooks/useApi";
import { userApi, type Connection, type SipTrunk } from "@/lib/api";
import { connections as catalog } from "@/lib/mockData";
import type { ConnectionCategory, ConnectionDef } from "@/lib/types";
import { cn } from "@/lib/utils";

const categories: { id: ConnectionCategory; label: string; icon: typeof Mic; blurb: string }[] = [
  { id: "voice", label: "Voice", icon: AudioLines, blurb: "Text-to-speech voices your agents speak with" },
  { id: "transcription", label: "Transcription", icon: Mic, blurb: "Speech recognition that hears your customers" },
  { id: "model", label: "Models", icon: Brain, blurb: "The brains behind every conversation" },
  { id: "telephony", label: "Telephony", icon: PhoneCall, blurb: "Carriers and SIP trunks that place your calls" },
];

export default function Connections() {
  const [query, setQuery] = useState("");
  const connQ = useApi(() => userApi.listConnections(), []);
  const trunkQ = useApi(() => userApi.listSipTrunks(), []);

  const refetch = () => {
    connQ.refetch();
    trunkQ.refetch();
  };

  const connByProvider = new Map((connQ.data ?? []).map((c) => [c.provider, c]));
  const trunkByProvider = new Map((trunkQ.data ?? []).map((t) => [t.provider, t]));
  const connectedCount = (connQ.data?.length ?? 0) + (trunkQ.data?.length ?? 0);

  const visible = (cat: ConnectionCategory) =>
    catalog.filter((c) => c.category === cat && c.name.toLowerCase().includes(query.toLowerCase()));

  return (
    <div>
      <PageHeader
        title="Connections"
        subtitle="Bring your own provider accounts — your keys, your rates, your data."
        actions={
          <div className="relative w-64">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-night/30" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="input-field pl-10"
              placeholder="Search providers…"
            />
          </div>
        }
      />

      <div className="mb-8 flex items-center gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] px-5 py-4">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-500/15 text-emerald-600">
          <Plug className="h-5 w-5" />
        </span>
        <div>
          <p className="text-sm font-bold text-night">{connectedCount} connected</p>
          <p className="text-xs text-night/50">
            Your agents can use any connected provider or trunk in their pipeline.
          </p>
        </div>
      </div>

      <div className="space-y-10">
        {categories.map((cat) => {
          const list = visible(cat.id);
          if (list.length === 0) return null;
          return (
            <section key={cat.id}>
              <div className="mb-4 flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-100 text-brand-700">
                  <cat.icon className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-bold text-night">{cat.label}</h2>
                  <p className="text-xs text-night/45">{cat.blurb}</p>
                </div>
              </div>

              <StaggerGroup className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {list.map((c) => {
                  const isTelephony = c.category === "telephony";
                  const conn = connByProvider.get(c.id);
                  const trunk = trunkByProvider.get(c.id);
                  return (
                    <StaggerItem key={c.id}>
                      <ProviderCard
                        def={c}
                        connection={conn}
                        trunk={trunk}
                        isTelephony={isTelephony}
                        onChanged={refetch}
                      />
                    </StaggerItem>
                  );
                })}
              </StaggerGroup>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function ProviderCard({
  def,
  connection,
  trunk,
  isTelephony,
  onChanged,
}: {
  def: ConnectionDef;
  connection?: Connection;
  trunk?: SipTrunk;
  isTelephony: boolean;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // form fields
  const [apiKey, setApiKey] = useState("");
  const [host, setHost] = useState("");
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");

  const connected = isTelephony ? !!trunk : !!connection;

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      setOpen(false);
      setApiKey(""); setHost(""); setUser(""); setPass("");
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  const connect = () =>
    run(() =>
      isTelephony
        ? userApi.createSipTrunk({
            name: def.name,
            provider: def.id,
            direction: "outbound",
            sipHost: host,
            authUsername: user,
            authPassword: pass || undefined,
          })
        : userApi.createConnection({ provider: def.id, category: def.category, label: def.name, secret: apiKey })
    );

  const disconnect = () =>
    run(() =>
      isTelephony
        ? userApi.deleteSipTrunk(trunk!.id)
        : userApi.deleteConnection(connection!.id)
    );

  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ type: "spring", stiffness: 300, damping: 24 }}
      className={cn("card-surface relative flex h-full flex-col p-5", connected && "border-emerald-500/25")}
    >
      {connected && (
        <span className="absolute right-4 top-4 grid h-6 w-6 place-items-center rounded-full bg-emerald-500 text-white shadow-sm">
          <Check className="h-3.5 w-3.5" strokeWidth={3} />
        </span>
      )}

      <div className="flex items-center gap-3">
        <span
          className="grid h-11 w-11 place-items-center rounded-xl text-base font-bold"
          style={{ background: `${def.color}1f`, color: def.color }}
        >
          {def.name.charAt(0)}
        </span>
        <div>
          <h3 className="font-bold text-night">{def.name}</h3>
          {connected ? (
            <Badge tone="success" dot className="mt-0.5">connected</Badge>
          ) : (
            <Badge tone="neutral" className="mt-0.5">available</Badge>
          )}
        </div>
      </div>

      <p className="mt-3 flex-1 text-sm leading-relaxed text-night/55">{def.blurb}</p>

      {error && <p className="mt-2 text-xs text-rose-600">{error}</p>}

      {open ? (
        <motion.div
          key="form"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          className="mt-4 space-y-2 overflow-hidden"
        >
            {isTelephony ? (
              <>
                <input className="input-field text-xs" placeholder="SIP host (e.g. abc.sip.vobiz.ai)" value={host} onChange={(e) => setHost(e.target.value)} autoFocus />
                <input className="input-field text-xs" placeholder="SIP username" value={user} onChange={(e) => setUser(e.target.value)} />
                <input className="input-field text-xs" type="password" placeholder="SIP password" value={pass} onChange={(e) => setPass(e.target.value)} />
              </>
            ) : (
              <div className="relative">
                <KeyRound className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-night/30" />
                <input autoFocus className="input-field pl-10 font-mono text-xs" placeholder={`${def.name} API key`} value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
              </div>
            )}
            <div className="flex gap-2">
              <button onClick={connect} disabled={busy} className="btn-primary flex-1 py-2 text-xs disabled:opacity-60">
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Save & connect"}
              </button>
              <button onClick={() => { setOpen(false); setError(null); }} className="btn-ghost px-4 py-2 text-xs">Cancel</button>
            </div>
          </motion.div>
      ) : (
        <motion.div key="actions" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-4">
          {connected ? (
            <button onClick={disconnect} disabled={busy} className="btn-ghost w-full py-2 text-xs text-rose-600 disabled:opacity-60">
              {busy ? <Loader2 className="mx-auto h-3.5 w-3.5 animate-spin" /> : "Disconnect"}
            </button>
          ) : (
            <button onClick={() => setOpen(true)} className="btn-primary w-full py-2 text-xs">Connect</button>
          )}
        </motion.div>
      )}
    </motion.div>
  );
}
