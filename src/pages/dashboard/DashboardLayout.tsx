import { Outlet, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  Bot,
  Megaphone,
  Headphones,
  PhoneCall,
  Radio,
  Hash,
  Braces,
  Plug,
  Settings as SettingsIcon,
  Zap,
} from "lucide-react";
import { AppShell, type NavSection } from "@/components/layout/AppShell";
import { useUserAuth } from "@/lib/userAuth";

const sections: NavSection[] = [
  {
    items: [{ label: "Home", to: "/dashboard", icon: LayoutDashboard, end: true }],
  },
  {
    title: "Build",
    items: [
      { label: "AI Agents", to: "/dashboard/agents", icon: Bot },
      { label: "Caller IDs", to: "/dashboard/caller-ids", icon: Hash },
    ],
  },
  {
    title: "Launch",
    items: [
      { label: "Outreach", to: "/dashboard/outreach", icon: Megaphone },
      { label: "Playground", to: "/dashboard/playground", icon: Headphones },
    ],
  },
  {
    title: "Observe",
    items: [
      { label: "Live Monitor", to: "/dashboard/monitor", icon: Radio },
      { label: "Conversations", to: "/dashboard/conversations", icon: PhoneCall },
      { label: "Extractors", to: "/dashboard/extractors", icon: Braces },
    ],
  },
  {
    title: "Manage",
    items: [
      { label: "Connections", to: "/dashboard/connections", icon: Plug },
      { label: "Settings", to: "/dashboard/settings", icon: SettingsIcon },
    ],
  },
];

const roleLabel: Record<string, string> = {
  owner: "Workspace Owner",
  admin: "Workspace Admin",
  member: "Member",
};

function CreditsCard({
  credits,
  used,
  total,
  plan,
}: {
  credits: number;
  used: number;
  total: number;
  plan: string;
}) {
  const pct = total ? Math.min(Math.round((used / total) * 100), 100) : 0;
  return (
    <div className="rounded-2xl border border-night/[0.08] bg-gradient-to-b from-brand-50 to-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-night/45">
          <Zap className="h-3 w-3 text-brand-500" /> Credits
        </span>
        <span className="rounded-md bg-night px-1.5 py-0.5 text-[10px] font-bold text-brand-300">{plan}</span>
      </div>
      <p className="mt-2 font-display text-2xl font-bold text-night">{credits.toLocaleString()}</p>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-night/[0.07]">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 1, ease: "easeOut" }}
          className="h-full rounded-full bg-brand-gradient"
        />
      </div>
      <p className="mt-1.5 text-[11px] text-night/45">
        {used.toLocaleString()} / {total.toLocaleString()} min used
      </p>
      <button className="btn-primary mt-3 w-full py-2 text-xs">Top up credits</button>
    </div>
  );
}

export default function DashboardLayout() {
  const navigate = useNavigate();
  const { user, workspace, logout } = useUserAuth();

  return (
    <AppShell
      variant="user"
      sections={sections}
      user={{
        name: user?.name ?? "You",
        email: user?.email ?? "",
        role: user ? roleLabel[user.role] ?? "Member" : "Member",
      }}
      workspace={{
        name: workspace?.company ?? "Workspace",
        plan: workspace ? `${workspace.plan} plan` : "",
      }}
      footer={
        <CreditsCard
          credits={workspace?.credits ?? 0}
          used={workspace?.minutesUsed ?? 0}
          total={workspace?.minutesIncluded ?? 0}
          plan={workspace?.plan ?? ""}
        />
      }
      onSignOut={() => {
        logout();
        navigate("/login", { replace: true });
      }}
    >
      <Outlet />
    </AppShell>
  );
}
