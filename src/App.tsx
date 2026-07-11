import { Routes, Route, useLocation, Navigate } from "react-router-dom";

import LandingPage from "@/pages/landing/LandingPage";
import LoginPage from "@/pages/auth/LoginPage";
import NotFound from "@/pages/NotFound";

import DashboardLayout from "@/pages/dashboard/DashboardLayout";
import Overview from "@/pages/dashboard/Overview";
import Agents from "@/pages/dashboard/Agents";
import AgentBuilder from "@/pages/dashboard/AgentBuilder";
import Campaigns from "@/pages/dashboard/Campaigns";
import CampaignCreate from "@/pages/dashboard/CampaignCreate";
import TestAgent from "@/pages/dashboard/TestAgent";
import CallLogs from "@/pages/dashboard/CallLogs";
import Monitor from "@/pages/dashboard/Monitor";
import PhoneNumbers from "@/pages/dashboard/PhoneNumbers";
import Extractors from "@/pages/dashboard/Extractors";
import Connections from "@/pages/dashboard/Connections";
import Settings from "@/pages/dashboard/Settings";

import { AdminAuthProvider } from "@/lib/adminAuth";
import { RequireAdmin } from "@/components/admin/RequireAdmin";
import { UserAuthProvider } from "@/lib/userAuth";
import { RequireUser } from "@/components/auth/RequireUser";
import AdminLogin from "@/pages/admin/AdminLogin";
import AdminLayout from "@/pages/admin/AdminLayout";
import AdminOverview from "@/pages/admin/AdminOverview";
import AdminUsers from "@/pages/admin/AdminUsers";
import AdminCalls from "@/pages/admin/AdminCalls";
import AdminAudit from "@/pages/admin/AdminAudit";
import AdminPlans from "@/pages/admin/AdminPlans";
import AdminAgents from "@/pages/admin/AdminAgents";
import AdminCampaigns from "@/pages/admin/AdminCampaigns";
import AdminProviders from "@/pages/admin/AdminProviders";
import AdminBilling from "@/pages/admin/AdminBilling";

export default function App() {
  const location = useLocation();
  return (
    <UserAuthProvider>
    <AdminAuthProvider>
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
    </AdminAuthProvider>
    </UserAuthProvider>
  );
}
