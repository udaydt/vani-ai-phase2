import { useState, type ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import {
  Search,
  Bell,
  Menu,
  X,
  ChevronDown,
  ChevronsUpDown,
  LogOut,
  HelpCircle,
  Sparkles,
} from "lucide-react";
import { Logo } from "@/components/shared/Logo";
import { cn } from "@/lib/utils";

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  end?: boolean;
  badge?: string;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

interface AppShellProps {
  sections: NavSection[];
  children: ReactNode;
  variant?: "user" | "admin";
  user: { name: string; email: string; role: string };
  workspace: { name: string; plan: string };
  footer?: ReactNode;
  onSignOut?: () => void;
}

export function AppShell({
  sections,
  children,
  variant = "user",
  user,
  workspace,
  footer,
  onSignOut,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const isAdmin = variant === "admin";
  const handleSignOut = () => (onSignOut ? onSignOut() : navigate("/"));

  const SidebarContent = (
    <div className="flex h-full flex-col">
      {/* Logo */}
      <div className="flex h-16 items-center gap-2 px-5">
        <Logo to={isAdmin ? "/admin" : "/dashboard"} />
        {isAdmin && (
          <span className="rounded-md border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-600">
            Admin
          </span>
        )}
      </div>

      {/* Workspace switcher */}
      <div className="px-3 pb-1">
        <button className="flex w-full items-center gap-2.5 rounded-xl border border-night/[0.08] bg-white px-3 py-2.5 text-left shadow-sm transition hover:border-night/20">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-gradient text-xs font-bold text-night">
            {workspace.name.charAt(0)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-night">{workspace.name}</span>
            <span className="block text-[11px] text-night/40">{workspace.plan}</span>
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-night/35" />
        </button>
      </div>

      {/* Search */}
      <div className="px-3 py-2">
        <button className="flex w-full items-center gap-2.5 rounded-xl border border-night/[0.08] bg-night/[0.02] px-3 py-2 text-left transition hover:bg-night/[0.04]">
          <Search className="h-3.5 w-3.5 text-night/35" />
          <span className="flex-1 text-sm text-night/40">Search</span>
          <span className="flex gap-0.5">
            <kbd className="rounded border border-night/10 bg-white px-1.5 py-0.5 font-mono text-[10px] text-night/45">⌘</kbd>
            <kbd className="rounded border border-night/10 bg-white px-1.5 py-0.5 font-mono text-[10px] text-night/45">K</kbd>
          </span>
        </button>
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-3">
        {sections.map((section, si) => (
          <div key={si}>
            {section.title && (
              <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-night/30">
                {section.title}
              </p>
            )}
            <div className="space-y-0.5">
              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all",
                      isActive
                        ? "bg-brand-50 font-semibold text-night"
                        : "text-night/55 hover:bg-night/[0.03] hover:text-night"
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId={`nav-active-${variant}`}
                          className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-brand-gradient"
                          transition={{ type: "spring", stiffness: 400, damping: 30 }}
                        />
                      )}
                      <item.icon
                        className={cn(
                          "h-[17px] w-[17px] shrink-0 transition-colors",
                          isActive ? "text-brand-600" : "text-night/40 group-hover:text-night/70"
                        )}
                      />
                      <span className="flex-1">{item.label}</span>
                      {item.badge && (
                        <span className="rounded-full bg-brand-gradient px-1.5 py-px text-[10px] font-bold text-night">
                          {item.badge}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer slot (credits card etc.) */}
      {footer && <div className="px-3 pb-2">{footer}</div>}

      {/* User row */}
      <div className="border-t border-night/[0.07] p-3">
        <div className="flex items-center gap-3 rounded-xl px-2 py-1.5">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-night">
            {user.name.charAt(0)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-night">{user.name}</p>
            <p className="truncate text-[11px] text-night/40">{user.role}</p>
          </div>
          <button
            onClick={handleSignOut}
            className="text-night/35 transition hover:text-night"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[264px] shrink-0 border-r border-night/[0.07] bg-ink-900/70 backdrop-blur-xl lg:block">
        {SidebarContent}
      </aside>

      {/* Mobile sidebar */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-40 bg-night/40 backdrop-blur-sm lg:hidden"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              className="fixed inset-y-0 left-0 z-50 w-[272px] border-r border-night/10 bg-ink-900 lg:hidden"
            >
              <button
                onClick={() => setMobileOpen(false)}
                className="absolute right-3 top-4 z-10 text-night/50"
              >
                <X className="h-5 w-5" />
              </button>
              {SidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-night/[0.07] bg-white/70 px-4 backdrop-blur-xl sm:px-6">
          <button
            className="grid h-9 w-9 place-items-center rounded-lg text-night/60 lg:hidden"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="ml-auto flex items-center gap-1.5">
            <button className="hidden items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-night/55 transition hover:text-night sm:flex">
              <Sparkles className="h-3.5 w-3.5 text-brand-500" /> What's new
            </button>
            <button className="grid h-9 w-9 place-items-center rounded-lg text-night/50 transition hover:bg-night/[0.04] hover:text-night">
              <HelpCircle className="h-[18px] w-[18px]" />
            </button>
            <button className="relative grid h-9 w-9 place-items-center rounded-lg text-night/50 transition hover:bg-night/[0.04] hover:text-night">
              <Bell className="h-[18px] w-[18px]" />
              <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-brand-500" />
            </button>
            <div className="relative ml-1">
              <button
                onClick={() => setMenuOpen((o) => !o)}
                className="flex items-center gap-2 rounded-xl border border-night/[0.08] bg-white py-1 pl-1 pr-2 text-sm shadow-sm transition hover:border-night/20"
              >
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-gradient text-xs font-bold text-night">
                  {user.name.charAt(0)}
                </span>
                <span className="hidden font-medium text-night/80 sm:block">{user.name.split(" ")[0]}</span>
                <ChevronDown className="h-3.5 w-3.5 text-night/40" />
              </button>
              <AnimatePresence>
                {menuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    className="glass-strong absolute right-0 mt-2 w-52 rounded-xl p-1.5"
                  >
                    <div className="px-3 py-2">
                      <p className="text-sm font-semibold text-night">{user.name}</p>
                      <p className="truncate text-xs text-night/40">{user.email}</p>
                    </div>
                    <div className="my-1 h-px bg-night/[0.07]" />
                    <button
                      onClick={() => navigate(isAdmin ? "/dashboard" : "/admin")}
                      className="w-full rounded-lg px-3 py-2 text-left text-sm text-night/70 hover:bg-night/[0.04]"
                    >
                      Switch to {isAdmin ? "user app" : "admin"}
                    </button>
                    <button
                      onClick={handleSignOut}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-rose-600 hover:bg-night/[0.04]"
                    >
                      <LogOut className="h-4 w-4" /> Sign out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
