import { Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Building2,
  CreditCard,
  Layers,
  Bot,
  Megaphone,
  Server,
  ShieldCheck,
  PhoneCall,
  ScrollText,
} from "lucide-react";
import { AppShell, type NavSection } from "@/components/layout/AppShell";
import { useAdminAuth } from "@/lib/adminAuth";

const sections: NavSection[] = [
  {
    title: "Operate",
    items: [
      { label: "Overview", to: "/admin", icon: LayoutDashboard, end: true },
      { label: "Accounts", to: "/admin/accounts", icon: Building2 },
      { label: "Call Oversight", to: "/admin/calls", icon: PhoneCall },
      { label: "Audit Log", to: "/admin/audit", icon: ScrollText },
    ],
  },
  {
    title: "Revenue",
    items: [
      { label: "Plans", to: "/admin/plans", icon: Layers },
      { label: "Billing", to: "/admin/billing", icon: CreditCard },
    ],
  },
  {
    title: "Platform",
    items: [
      { label: "Agents", to: "/admin/agents", icon: Bot },
      { label: "Outreach", to: "/admin/campaigns", icon: Megaphone },
      { label: "Providers", to: "/admin/providers", icon: Server },
    ],
  },
];

function StatusCard() {
  return (
    <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.06] p-3.5">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-emerald-600" />
        <p className="text-xs font-bold text-emerald-700">All systems operational</p>
      </div>
      <p className="mt-1 text-[11px] text-night/45">99.98% uptime · no incidents in 30 days</p>
    </div>
  );
}

const roleLabel: Record<string, string> = {
  owner: "Platform Owner",
  admin: "Platform Admin",
  support: "Support",
};

export default function AdminLayout() {
  const { admin, logout } = useAdminAuth();
  const navigate = useNavigate();

  return (
    <AppShell
      variant="admin"
      sections={sections}
      user={{
        name: admin?.name ?? "Admin",
        email: admin?.email ?? "",
        role: admin ? roleLabel[admin.role] ?? "Admin" : "Admin",
      }}
      workspace={{ name: "Phino AI HQ", plan: "Internal" }}
      footer={<StatusCard />}
      onSignOut={() => {
        logout();
        navigate("/admin/login", { replace: true });
      }}
    >
      <Outlet />
    </AppShell>
  );
}
