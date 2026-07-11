import { useState } from "react";
import { motion } from "framer-motion";
import { Mic, Brain, AudioLines, Globe } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { StaggerGroup, StaggerItem } from "@/components/shared/AnimatedSection";
import { providers } from "@/lib/mockData";
import type { Provider, ProviderKind } from "@/lib/types";
import { cn } from "@/lib/utils";

const kindMeta: Record<ProviderKind, { label: string; icon: typeof Mic }> = {
  stt: { label: "Speech-to-Text", icon: Mic },
  llm: { label: "Language Models", icon: Brain },
  tts: { label: "Text-to-Speech", icon: AudioLines },
};

export default function AdminProviders() {
  return (
    <div>
      <PageHeader
        title="Providers"
        subtitle="Configure the STT, LLM and TTS providers available to all tenants."
        actions={<Badge tone="info" dot>LiveKit media plane</Badge>}
      />

      <div className="space-y-8">
        {(Object.keys(kindMeta) as ProviderKind[]).map((kind) => {
          const Meta = kindMeta[kind];
          const list = providers.filter((p) => p.kind === kind);
          return (
            <section key={kind}>
              <div className="mb-3 flex items-center gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-night/[0.04] text-brand-700">
                  <Meta.icon className="h-4 w-4" />
                </span>
                <h2 className="font-display text-lg font-semibold text-night">{Meta.label}</h2>
                <span className="text-sm text-night/35">· {list.length} providers</span>
              </div>
              <StaggerGroup className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {list.map((p) => (
                  <StaggerItem key={p.id}>
                    <ProviderCard provider={p} />
                  </StaggerItem>
                ))}
              </StaggerGroup>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function ProviderCard({ provider: p }: { provider: Provider }) {
  const [enabled, setEnabled] = useState(p.status !== "disabled");
  return (
    <motion.div whileHover={{ y: -4 }} className="card-surface p-5">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <span
            className="grid h-11 w-11 place-items-center rounded-xl text-base font-bold text-night"
            style={{ background: `${p.logoColor}26`, color: p.logoColor }}
          >
            {p.name.charAt(0)}
          </span>
          <div>
            <h3 className="font-semibold text-night">{p.name}</h3>
            <div className="mt-1 flex items-center gap-1.5">
              {p.status === "beta" && <Badge tone="warning">beta</Badge>}
              {p.region && (
                <span className="inline-flex items-center gap-1 text-[11px] text-night/40">
                  <Globe className="h-3 w-3" /> {p.region}
                </span>
              )}
            </div>
          </div>
        </div>
        <button
          onClick={() => setEnabled((e) => !e)}
          className={cn("relative h-6 w-11 rounded-full transition-colors", enabled ? "bg-emerald-500" : "bg-night/15")}
        >
          <motion.span
            layout
            transition={{ type: "spring", stiffness: 500, damping: 30 }}
            className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white", enabled ? "left-[1.375rem]" : "left-0.5")}
          />
        </button>
      </div>

      <div className="mt-4">
        <p className="mb-1.5 text-[11px] uppercase tracking-wider text-night/35">Models</p>
        <div className="flex flex-wrap gap-1.5">
          {p.models.map((m) => (
            <span key={m} className="chip font-mono text-[10px]">{m}</span>
          ))}
        </div>
      </div>

    </motion.div>
  );
}
