/**
 * Typed client for the Phino AI backend (FastAPI).
 * Responses are camelCase and line up with these interfaces 1:1.
 */

const API_BASE =
  ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://127.0.0.1:8000").replace(
    /\/$/,
    ""
  );

const TOKEN_KEY = "phino_admin_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

interface RequestOpts {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  auth?: boolean;
}

async function apiFetch<T>(path: string, opts: RequestOpts = {}): Promise<T> {
  const { method = "GET", body, auth = true } = opts;
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth) {
    const token = getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Can't reach the API. Is the backend running on " + API_BASE + "?");
  }

  if (!res.ok) {
    let detail: string = res.statusText;
    try {
      const data = await res.json();
      if (typeof data?.detail === "string") {
        detail = data.detail;
      } else if (Array.isArray(data?.detail) && data.detail.length) {
        // FastAPI validation errors (422) come as a list — surface the first message.
        const first = data.detail[0];
        if (typeof first?.msg === "string") detail = first.msg.replace(/^Value error,\s*/, "");
      }
    } catch {
      /* non-JSON error body */
    }
    if (res.status === 401 && auth) setToken(null);
    throw new ApiError(res.status, detail);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

// --- response types (mirror server/app/schemas.py) ---

export interface AdminProfile {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface LoginResponse {
  accessToken: string;
  tokenType: string;
  admin: AdminProfile;
}

export interface OverviewStats {
  totalAccounts: number;
  activeAccounts: number;
  trialAccounts: number;
  suspendedAccounts: number;
  totalMrr: number;
  creditsOutstanding: number;
  totalCalls: number;
  activeCalls: number;
  totalMinutes: number;
  creditsConsumed: number;
}

export interface AdminCall {
  id: string;
  accountId: string;
  company: string;
  agentName: string;
  direction: string;
  mode: string;
  status: string;
  toNumber: string;
  fromNumber: string;
  durationSeconds: number;
  cost: number;
  sentiment: string;
  disposition: string;
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  accountId: string | null;
  company: string;
  detail: string;
  createdAt: string;
}

export interface PlatformHealth {
  services: Record<string, boolean>;
  accounts: number;
  activeCalls: number;
  callsToday: number;
  totalMinutes: number;
  creditsOutstanding: number;
}

export type AccountStatus = "active" | "trial" | "suspended";

export interface AccountListItem {
  id: string;
  company: string;
  name: string;
  email: string;
  status: AccountStatus;
  agents: number;
  minutesUsed: number;
  minutesIncluded: number;
  credits: number;
  joinedAt: string;
  renewsAt: string | null;
  plan: string;
  planCode: string;
  spend: number;
  mrr: number;
}

export interface CreditTransaction {
  id: string;
  kind: string;
  amount: number;
  balanceAfter: number;
  reason: string;
  reference: string | null;
  createdAt: string;
}

export interface Invoice {
  id: string;
  number: string;
  amount: number;
  status: string;
  periodLabel: string;
  issuedAt: string;
}

export interface AccountDetail extends AccountListItem {
  usagePct: number;
  transactions: CreditTransaction[];
  invoices: Invoice[];
}

export interface Plan {
  id: string;
  name: string;
  price: string;
  priceNote: string;
  minutes: string;
  features: string[];
  popular: boolean;
  subscribers: number;
  mrr: number;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface MonthPoint {
  month: string;
  revenue: number; // dollars — paid invoices issued that month
  minutes: number; // call minutes processed that month
}

export interface AdminAgentItem {
  id: string;
  accountId: string;
  company: string;
  name: string;
  status: string;
  sttProvider: string;
  llmModel: string;
  ttsProvider: string;
  calls: number;
  successRate: number;
  createdAt: string;
}

export interface AdminCampaignItem {
  id: string;
  accountId: string;
  company: string;
  name: string;
  agentName: string;
  status: string;
  totalContacts: number;
  dialed: number;
  connected: number;
  createdAt: string;
}

export interface AdminInvoiceItem {
  id: string;
  number: string;
  company: string;
  amount: number; // dollars
  status: string;
  periodLabel: string;
  issuedAt: string;
}

// --- admin API surface ---

export const adminApi = {
  login(email: string, password: string) {
    return apiFetch<LoginResponse>("/api/admin/auth/login", {
      method: "POST",
      body: { email, password },
      auth: false,
    });
  },
  me() {
    return apiFetch<AdminProfile>("/api/admin/auth/me");
  },
  overview() {
    return apiFetch<OverviewStats>("/api/admin/overview");
  },
  overviewSeries(months: number = 6) {
    return apiFetch<MonthPoint[]>(`/api/admin/overview/series?months=${months}`);
  },
  listAllAgents(params: { page?: number; pageSize?: number } = {}) {
    const qs = new URLSearchParams();
    qs.set("page", String(params.page ?? 1));
    qs.set("pageSize", String(params.pageSize ?? 50));
    return apiFetch<Page<AdminAgentItem>>(`/api/admin/agents?${qs.toString()}`);
  },
  listAllCampaigns(params: { page?: number; pageSize?: number } = {}) {
    const qs = new URLSearchParams();
    qs.set("page", String(params.page ?? 1));
    qs.set("pageSize", String(params.pageSize ?? 50));
    return apiFetch<Page<AdminCampaignItem>>(`/api/admin/campaigns?${qs.toString()}`);
  },
  listInvoices(params: { page?: number; pageSize?: number } = {}) {
    const qs = new URLSearchParams();
    qs.set("page", String(params.page ?? 1));
    qs.set("pageSize", String(params.pageSize ?? 25));
    return apiFetch<Page<AdminInvoiceItem>>(`/api/admin/invoices?${qs.toString()}`);
  },
  listAccounts(params: { status?: string; q?: string; page?: number; pageSize?: number } = {}) {
    const qs = new URLSearchParams();
    if (params.status && params.status !== "all") qs.set("status", params.status);
    if (params.q) qs.set("q", params.q);
    qs.set("page", String(params.page ?? 1));
    qs.set("pageSize", String(params.pageSize ?? 25));
    return apiFetch<Page<AccountListItem>>(`/api/admin/accounts?${qs.toString()}`);
  },
  getAccount(id: string) {
    return apiFetch<AccountDetail>(`/api/admin/accounts/${id}`);
  },
  setStatus(id: string, status: AccountStatus) {
    return apiFetch<AccountListItem>(`/api/admin/accounts/${id}/status`, {
      method: "PATCH",
      body: { status },
    });
  },
  changePlan(id: string, planCode: string) {
    return apiFetch<AccountListItem>(`/api/admin/accounts/${id}/plan`, {
      method: "POST",
      body: { planCode },
    });
  },
  grantCredits(id: string, amount: number, reason: string, kind: string = "grant") {
    return apiFetch<CreditTransaction>(`/api/admin/accounts/${id}/credits`, {
      method: "POST",
      body: { amount, reason, kind },
    });
  },
  listPlans() {
    return apiFetch<Plan[]>("/api/admin/plans");
  },
  listAllCalls(params: { status?: string; q?: string; page?: number; pageSize?: number } = {}) {
    const qs = new URLSearchParams();
    if (params.status && params.status !== "all") qs.set("status", params.status);
    if (params.q) qs.set("q", params.q);
    qs.set("page", String(params.page ?? 1));
    qs.set("pageSize", String(params.pageSize ?? 25));
    return apiFetch<Page<AdminCall>>(`/api/admin/calls?${qs.toString()}`);
  },
  impersonate(accountId: string) {
    return apiFetch<{ accessToken: string; accountId: string; company: string; email: string }>(
      `/api/admin/accounts/${accountId}/impersonate`,
      { method: "POST" }
    );
  },
  listAudit(params: { page?: number; pageSize?: number } = {}) {
    const qs = new URLSearchParams();
    qs.set("page", String(params.page ?? 1));
    qs.set("pageSize", String(params.pageSize ?? 50));
    return apiFetch<Page<AuditEntry>>(`/api/admin/audit?${qs.toString()}`);
  },
  platformHealth() {
    return apiFetch<PlatformHealth>("/api/admin/platform-health");
  },
};

// =========================================================================== //
// Customer (user-facing) API — separate token from admin.
// =========================================================================== //

const USER_TOKEN_KEY = "phino_user_token";

export function getUserToken(): string | null {
  return localStorage.getItem(USER_TOKEN_KEY);
}

export function setUserToken(token: string | null): void {
  if (token) localStorage.setItem(USER_TOKEN_KEY, token);
  else localStorage.removeItem(USER_TOKEN_KEY);
}

async function userFetch<T>(path: string, opts: RequestOpts = {}): Promise<T> {
  const { method = "GET", body, auth = true } = opts;
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth) {
    const token = getUserToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Can't reach the API. Is the backend running on " + API_BASE + "?");
  }
  if (!res.ok) {
    let detail: string = res.statusText;
    try {
      const data = await res.json();
      if (typeof data?.detail === "string") {
        detail = data.detail;
      } else if (Array.isArray(data?.detail) && data.detail.length) {
        // FastAPI validation errors (422) come as a list — surface the first message.
        const first = data.detail[0];
        if (typeof first?.msg === "string") detail = first.msg.replace(/^Value error,\s*/, "");
      }
    } catch {
      /* non-JSON */
    }
    if (res.status === 401 && auth) setUserToken(null);
    throw new ApiError(res.status, detail);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

// --- customer types (mirror server/app/schemas.py customer section) ---

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface Workspace {
  id: string;
  company: string;
  plan: string;
  planCode: string;
  status: string;
  credits: number;
  minutesUsed: number;
  minutesIncluded: number;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: string;
  user: UserProfile;
  workspace: Workspace;
}

export interface Me {
  user: UserProfile;
  workspace: Workspace;
}

export interface Connection {
  id: string;
  provider: string;
  category: string;
  label: string;
  secretLast4: string;
  status: string;
  createdAt: string;
}

export interface SipTrunk {
  id: string;
  name: string;
  provider: string;
  direction: string;
  sipHost: string;
  isPlatform: boolean;
  status: string;
  createdAt: string;
}

export interface CallerIdRow {
  id: string;
  e164: string;
  label: string;
  trunkId: string | null;
  billing: string;
  status: string;
  createdAt: string;
}

export interface AgentConfig {
  description: string;
  language: string;
  voice: string;
  ttsProvider: string;
  sttProvider: string;
  llmModel: string;
  firstMessage: string;
  systemPrompt: string;
  temperature: number;
  recordingDisclosure: string;
}

export interface ApiAgent extends AgentConfig {
  id: string;
  name: string;
  status: string;
  calls: number;
  successRate: number;
  avgDuration: number;
  publishedVersion: number;
  versionCount: number;
  createdAt: string;
  updatedAt: string;
}

// --- calls (Phase 3) ---

export type CallStatus =
  | "queued"
  | "dialing"
  | "ringing"
  | "in-progress"
  | "completed"
  | "failed"
  | "no-answer"
  | "busy"
  | "voicemail"
  | "canceled";

export interface CallListItem {
  id: string;
  direction: string;
  mode: string;
  status: CallStatus;
  toNumber: string;
  fromNumber: string;
  agentId: string | null;
  agentName: string;
  durationSeconds: number;
  endedReason: string;
  sentiment: string;
  disposition: string;
  cost: number;
  recordingStatus: string;
  recordingUrl: string | null;
  consentDisclosed: boolean;
  redactedAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
}

export interface CallEvent {
  id: string;
  kind: string;
  status: string;
  detail: string;
  createdAt: string;
}

export interface TranscriptSegment {
  id: string;
  role: "agent" | "user";
  text: string;
  isFinal: boolean;
  startMs: number;
  createdAt: string;
}

export interface CapturedData {
  extractorId: string;
  extractorName: string;
  data: Record<string, unknown>;
  createdAt: string;
}

export interface CallDetail extends CallListItem {
  roomName: string;
  sipParticipantId: string;
  error: string;
  summary: string;
  events: CallEvent[];
  transcript: TranscriptSegment[];
  captured: CapturedData[];
}

// --- campaigns / dialer (Phase 4) ---

export type CampaignStatus = "draft" | "scheduled" | "running" | "paused" | "completed";

export interface CampaignRow {
  id: string;
  name: string;
  status: CampaignStatus;
  agentId: string | null;
  agentName: string;
  callerId: string;
  totalContacts: number;
  dialed: number;
  connected: number;
  failed: number;
  concurrency: number;
  maxAttempts: number;
  createdAt: string;
  startedAt: string | null;
}

export interface CampaignContact {
  id: string;
  name: string;
  e164: string;
  status: string;
  attempts: number;
  lastCallId: string | null;
  createdAt: string;
}

export interface CampaignDetail extends CampaignRow {
  retryMinutes: number;
  quietStartHour: number;
  quietEndHour: number;
  timezone: string;
  contacts: CampaignContact[];
}

export interface IngestResult {
  added: number;
  duplicates: number;
  invalid: number;
  suppressed: number;
  totalContacts: number;
}

// --- extractors (Phase 5) ---

export type ExtractorFieldType = "string" | "boolean" | "date" | "number" | "enum";

export interface ExtractorField {
  key: string;
  type: ExtractorFieldType;
  description: string;
  options: string[];
}

export interface Extractor {
  id: string;
  name: string;
  description: string;
  status: string;
  fields: ExtractorField[];
  agentIds: string[];
  agentNames: string[];
  captures: number;
  latestCapture: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

// --- billing (Phase 6) ---

export interface BillingTxn {
  id: string;
  kind: string;
  amount: number;
  balanceAfter: number;
  reason: string;
  createdAt: string;
}

export interface BillingSummary {
  balance: number;
  plan: string;
  planCode: string;
  status: string;
  minutesUsed: number;
  minutesIncluded: number;
  creditsPerMinute: number;
  centsPerMinute: number;
  lowBalance: boolean;
  recentDebits: number;
  paymentsEnabled: boolean;
  devTopupEnabled: boolean;
  transactions: BillingTxn[];
}

// --- customer overview (dashboard home) ---

export interface DayVolumePoint {
  day: string;
  calls: number;
  connected: number;
}

export interface SentimentSplit {
  positive: number;
  neutral: number;
  negative: number;
}

export interface CustomerOverview {
  callsPlaced: number;
  callsPlacedPrev: number;
  connectRate: number; // percent 0-100
  connectRatePrev: number;
  avgDurationMinutes: number;
  avgDurationMinutesPrev: number;
  spend: number; // dollars
  spendPrev: number;
  volume: DayVolumePoint[]; // last 7 days, oldest first
  sentiment: SentimentSplit; // counts across the window
}

export const userApi = {
  signup(body: { company: string; name: string; email: string; password: string; inviteCode?: string }) {
    return userFetch<AuthResponse>("/api/auth/signup", { method: "POST", body, auth: false });
  },
  createOrder(credits: number) {
    return userFetch<{ orderId: string; amount: number; currency: string; keyId: string; credits: number }>(
      "/api/billing/order",
      { method: "POST", body: { credits } }
    );
  },
  overview() {
    return userFetch<CustomerOverview>("/api/overview");
  },
  login(email: string, password: string) {
    return userFetch<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: { email, password },
      auth: false,
    });
  },
  me() {
    return userFetch<Me>("/api/auth/me");
  },

  listConnections() {
    return userFetch<Connection[]>("/api/connections");
  },
  createConnection(body: { provider: string; category: string; label?: string; secret: string }) {
    return userFetch<Connection>("/api/connections", { method: "POST", body });
  },
  deleteConnection(id: string) {
    return userFetch<void>(`/api/connections/${id}`, { method: "DELETE" });
  },
  testConnection(id: string) {
    return userFetch<{ ok: boolean; message: string }>(`/api/connections/${id}/test`, { method: "POST" });
  },

  listSipTrunks() {
    return userFetch<SipTrunk[]>("/api/sip-trunks");
  },
  createSipTrunk(body: {
    name: string;
    provider?: string;
    direction?: string;
    sipHost?: string;
    sipTerminationUri?: string;
    authUsername?: string;
    authPassword?: string;
  }) {
    return userFetch<SipTrunk>("/api/sip-trunks", { method: "POST", body });
  },
  deleteSipTrunk(id: string) {
    return userFetch<void>(`/api/sip-trunks/${id}`, { method: "DELETE" });
  },

  listCallerIds() {
    return userFetch<CallerIdRow[]>("/api/caller-ids");
  },
  createCallerId(body: { e164: string; label?: string; trunkId?: string | null; billing?: string }) {
    return userFetch<CallerIdRow>("/api/caller-ids", { method: "POST", body });
  },
  deleteCallerId(id: string) {
    return userFetch<void>(`/api/caller-ids/${id}`, { method: "DELETE" });
  },

  listAgents() {
    return userFetch<ApiAgent[]>("/api/agents");
  },
  getAgent(id: string) {
    return userFetch<ApiAgent>(`/api/agents/${id}`);
  },
  createAgent(body: { name: string; config: AgentConfig }) {
    return userFetch<ApiAgent>("/api/agents", { method: "POST", body });
  },
  updateAgent(id: string, body: { name?: string; status?: string; config?: AgentConfig }) {
    return userFetch<ApiAgent>(`/api/agents/${id}`, { method: "PATCH", body });
  },
  publishAgent(id: string) {
    return userFetch<ApiAgent>(`/api/agents/${id}/publish`, { method: "POST" });
  },
  deleteAgent(id: string) {
    return userFetch<void>(`/api/agents/${id}`, { method: "DELETE" });
  },

  playgroundToken(agentId: string) {
    return userFetch<{ url: string; token: string; room: string; agentName: string }>(
      "/api/playground/token",
      { method: "POST", body: { agentId } }
    );
  },

  listCalls() {
    return userFetch<CallListItem[]>("/api/calls");
  },
  getCall(id: string) {
    return userFetch<CallDetail>(`/api/calls/${id}`);
  },
  placeTestCall(body: { agentId: string; toNumber: string; callerIdId?: string | null }) {
    return userFetch<CallDetail>("/api/calls/test", { method: "POST", body });
  },
  hangupCall(id: string) {
    return userFetch<CallDetail>(`/api/calls/${id}/hangup`, { method: "POST" });
  },
  eraseCall(id: string) {
    return userFetch<CallDetail>(`/api/calls/${id}/erase`, { method: "POST" });
  },
  getRecordingUrl(id: string) {
    return userFetch<{ status: string; url: string | null }>(`/api/calls/${id}/recording`);
  },
  listActiveCalls() {
    return userFetch<CallListItem[]>("/api/calls/active");
  },
  monitorToken(id: string, mode: "listen" | "takeover") {
    return userFetch<{ url: string; token: string; room: string; mode: string }>(
      `/api/calls/${id}/monitor-token`,
      { method: "POST", body: { mode } }
    );
  },
  transferCall(id: string, toNumber: string) {
    return userFetch<CallDetail>(`/api/calls/${id}/transfer`, { method: "POST", body: { toNumber } });
  },

  listCampaigns() {
    return userFetch<CampaignRow[]>("/api/campaigns");
  },
  getCampaign(id: string) {
    return userFetch<CampaignDetail>(`/api/campaigns/${id}`);
  },
  createCampaign(body: {
    name: string;
    agentId: string;
    callerIdId?: string | null;
    concurrency?: number;
    maxAttempts?: number;
    retryMinutes?: number;
    quietStartHour?: number;
    quietEndHour?: number;
    scheduledAt?: string | null;
  }) {
    return userFetch<CampaignRow>("/api/campaigns", { method: "POST", body });
  },
  ingestContacts(id: string, contacts: { phone: string; name?: string; fields?: Record<string, string> }[]) {
    return userFetch<IngestResult>(`/api/campaigns/${id}/contacts`, {
      method: "POST",
      body: { contacts },
    });
  },
  startCampaign(id: string) {
    return userFetch<CampaignRow>(`/api/campaigns/${id}/start`, { method: "POST" });
  },
  pauseCampaign(id: string) {
    return userFetch<CampaignRow>(`/api/campaigns/${id}/pause`, { method: "POST" });
  },
  stopCampaign(id: string) {
    return userFetch<CampaignRow>(`/api/campaigns/${id}/stop`, { method: "POST" });
  },
  deleteCampaign(id: string) {
    return userFetch<void>(`/api/campaigns/${id}`, { method: "DELETE" });
  },

  listExtractors() {
    return userFetch<Extractor[]>("/api/extractors");
  },
  getExtractor(id: string) {
    return userFetch<Extractor>(`/api/extractors/${id}`);
  },
  createExtractor(body: {
    name: string;
    description?: string;
    fields: ExtractorField[];
    agentIds?: string[];
    status?: string;
  }) {
    return userFetch<Extractor>("/api/extractors", { method: "POST", body });
  },
  updateExtractor(
    id: string,
    body: Partial<{ name: string; description: string; fields: ExtractorField[]; agentIds: string[]; status: string }>
  ) {
    return userFetch<Extractor>(`/api/extractors/${id}`, { method: "PATCH", body });
  },
  deleteExtractor(id: string) {
    return userFetch<void>(`/api/extractors/${id}`, { method: "DELETE" });
  },

  billingSummary() {
    return userFetch<BillingSummary>("/api/billing/summary");
  },
  topUp(credits: number) {
    return userFetch<BillingSummary>("/api/billing/topup", { method: "POST", body: { credits } });
  },
};
