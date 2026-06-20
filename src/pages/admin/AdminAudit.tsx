import { Loader2, AlertCircle, ScrollText } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { useApi } from "@/hooks/useApi";
import { adminApi } from "@/lib/api";
import { timeAgo } from "@/lib/utils";

type Tone = "success" | "warning" | "danger" | "info" | "neutral";
const actionTone: Record<string, Tone> = {
  grant_credits: "success",
  change_plan: "info",
  set_status: "warning",
  impersonate: "danger",
};

export default function AdminAudit() {
  const { data, loading, error } = useApi(() => adminApi.listAudit({ pageSize: 100 }), []);
  const entries = data?.items ?? [];

  return (
    <div>
      <PageHeader
        title="Audit Log"
        subtitle="Every platform-team action — credit grants, plan changes, suspensions, impersonations."
        actions={<Badge tone="neutral">{data?.total ?? 0} events</Badge>}
      />

      <div className="card-surface overflow-hidden">
        {loading ? (
          <div className="grid place-items-center py-20"><Loader2 className="h-6 w-6 animate-spin text-brand-500" /></div>
        ) : error ? (
          <div className="grid place-items-center gap-2 py-16 text-center"><AlertCircle className="h-7 w-7 text-rose-500" /><p className="text-sm text-night/60">{error}</p></div>
        ) : entries.length === 0 ? (
          <div className="grid place-items-center gap-2 py-16 text-center"><ScrollText className="h-7 w-7 text-night/25" /><p className="text-sm text-night/45">No admin actions recorded yet.</p></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-night/10 text-left text-xs uppercase tracking-wider text-night/40">
                  <th className="px-5 py-3 font-medium">Action</th>
                  <th className="px-5 py-3 font-medium">Admin</th>
                  <th className="px-5 py-3 font-medium">Workspace</th>
                  <th className="px-5 py-3 font-medium">Detail</th>
                  <th className="px-5 py-3 font-medium">When</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id} className="border-b border-night/[0.05] last:border-0">
                    <td className="px-5 py-3"><Badge tone={actionTone[e.action] ?? "neutral"}>{e.action.replace(/_/g, " ")}</Badge></td>
                    <td className="px-5 py-3 text-night/65">{e.adminEmail || "—"}</td>
                    <td className="px-5 py-3 text-night/80">{e.company || (e.accountId ? e.accountId.slice(0, 8) : "—")}</td>
                    <td className="px-5 py-3 text-night/60">{e.detail}</td>
                    <td className="px-5 py-3 text-night/40">{timeAgo(e.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
