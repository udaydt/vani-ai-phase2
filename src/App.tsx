import { lazy, Suspense } from "react";
import { Routes, Route, useLocation, Navigate } from "react-router-dom";

import { AdminAuthProvider } from "@/lib/adminAuth";
import { RequireAdmin } from "@/components/admin/RequireAdmin";
import { UserAuthProvider } from "@/lib/userAuth";
import { RequireUser } from "@/components/auth/RequireUser";

// Eager: entry routes needed on first paint (small).
import LandingPage from "@/pages/landing/LandingPage";
import LoginPage from "@/pages/auth/LoginPage";
import NotFound from "@/pages/NotFound";

// Lazy: the dashboard + admin apps are code-split so the initial bundle stays small.
const DashboardLayout = lazy(() => import("@/pages/dashboard/DashboardLayout"));
const Overview = lazy(() => import("@/pages/dashboard/Overview"));
const Agents = lazy(() => import("@/pages/dashboard/Agents"));
const AgentBuilder = lazy(() => import("@/pages/dashboard/AgentBuilder"));
const Campaigns = lazy(() => import("@/pages/dashboard/Campaigns"));
const CampaignCreate = lazy(() => import("@/pages/dashboard/CampaignCreate"));
const TestAgent = lazy(() => import("@/pages/dashboard/TestAgent"));
const CallLogs = lazy(() => import("@/pages/dashboard/CallLogs"));
const Monitor = lazy(() => import("@/pages/dashboard/Monitor"));
const PhoneNumbers = lazy(() => import("@/pages/dashboard/PhoneNumbers"));
const Extractors = lazy(() => import("@/pages/dashboard/Extractors"));
const Connections = lazy(() => import("@/pages/dashboard/Connections"));
const Settings = lazy(() => import("@/pages/dashboard/Settings"));

const AdminLogin = lazy(() => import("@/pages/admin/AdminLogin"));
const AdminLayout = lazy(() => import("@/pages/admin/AdminLayout"));
const AdminOverview = lazy(() => import("@/pages/admin/AdminOverview"));
const AdminUsers = lazy(() => import("@/pages/admin/AdminUsers"));
const AdminCalls = lazy(() => import("@/pages/admin/AdminCalls"));
const AdminAudit = lazy(() => import("@/pages/admin/AdminAudit"));
const AdminPlans = lazy(() => import("@/pages/admin/AdminPlans"));
const AdminAgents = lazy(() => import("@/pages/admin/AdminAgents"));
const AdminCampaigns = lazy(() => import("@/pages/admin/AdminCampaigns"));
const AdminProviders = lazy(() => import("@/pages/admin/AdminProviders"));
const AdminBilling = lazy(() => import("@/pages/admin/AdminBilling"));

function RouteFallback() {
  return (
    <div className="grid min-h-screen place-items-center bg-white">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
    </div>
  );
}

export default function App() {
  const location = useLocation();
  return (
    <UserAuthProvider>
      <AdminAuthProvider>
        <Suspense fallback={<RouteFallback />}>
          <Routes location={location} key={location.pathname}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />

            <Route
              path="/dashboard"
              element={
                <RequireUser>
                  <DashboardLayout />
                </RequireUser>
              }
            >
              <Route index element={<Overview />} />
              <Route path="agents" element={<Agents />} />
              <Route path="agents/new" element={<AgentBuilder />} />
              <Route path="agents/:id" element={<AgentBuilder />} />
              <Route path="outreach" element={<Campaigns />} />
              <Route path="outreach/new" element={<CampaignCreate />} />
              <Route path="playground" element={<TestAgent />} />
              <Route path="conversations" element={<CallLogs />} />
              <Route path="monitor" element={<Monitor />} />
              <Route path="caller-ids" element={<PhoneNumbers />} />
              <Route path="extractors" element={<Extractors />} />
              <Route path="connections" element={<Connections />} />
              <Route path="settings" element={<Settings />} />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Route>

            <Route path="/admin/login" element={<AdminLogin />} />
            <Route
              path="/admin"
              element={
                <RequireAdmin>
                  <AdminLayout />
                </RequireAdmin>
              }
            >
              <Route index element={<AdminOverview />} />
              <Route path="accounts" element={<AdminUsers />} />
              <Route path="calls" element={<AdminCalls />} />
              <Route path="audit" element={<AdminAudit />} />
              <Route path="users" element={<Navigate to="/admin/accounts" replace />} />
              <Route path="plans" element={<AdminPlans />} />
              <Route path="agents" element={<AdminAgents />} />
              <Route path="campaigns" element={<AdminCampaigns />} />
              <Route path="providers" element={<AdminProviders />} />
              <Route path="billing" element={<AdminBilling />} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </AdminAuthProvider>
    </UserAuthProvider>
  );
}
