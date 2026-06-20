export type ProviderKind = "stt" | "llm" | "tts";

export interface Provider {
  id: string;
  name: string;
  kind: ProviderKind;
  models: string[];
  status: "active" | "beta" | "disabled";
  region?: string;
  logoColor: string;
}

export interface Agent {
  id: string;
  name: string;
  description: string;
  status: "active" | "draft" | "paused";
  language: string;
  voice: string;
  ttsProvider: string;
  sttProvider: string;
  llmModel: string;
  firstMessage: string;
  systemPrompt: string;
  temperature: number;
  calls: number;
  successRate: number;
  avgDuration: number; // seconds
  createdAt: string;
  updatedAt: string;
}

export type CampaignStatus = "running" | "scheduled" | "completed" | "draft" | "paused";

export interface Campaign {
  id: string;
  name: string;
  agentId: string;
  agentName: string;
  status: CampaignStatus;
  totalContacts: number;
  dialed: number;
  connected: number;
  completed: number;
  failed: number;
  startDate: string;
  callerId: string;
}

export interface CallLog {
  id: string;
  agentName: string;
  campaignName: string;
  phone: string;
  contactName: string;
  direction: "outbound";
  status: "completed" | "no-answer" | "voicemail" | "failed" | "in-progress";
  duration: number;
  sentiment: "positive" | "neutral" | "negative";
  cost: number;
  startedAt: string;
}

export interface PhoneNumber {
  id: string;
  number: string;
  label: string;
  provider: string;
  country: string;
  status: "active" | "pending";
  assignedAgent?: string;
}

export interface PlatformUser {
  id: string;
  name: string;
  email: string;
  company: string;
  plan: "Launch" | "Scale" | "Enterprise";
  status: "active" | "suspended" | "trial";
  agents: number;
  minutesUsed: number;
  minutesIncluded: number;
  credits: number;
  spend: number;
  joinedAt: string;
  renewsAt: string;
}

/* ---- Extractors (structured data captured from calls) ---- */

export type ExtractorFieldType = "string" | "boolean" | "date" | "number" | "enum";

export interface ExtractorField {
  key: string;
  type: ExtractorFieldType;
  description: string;
}

export interface Extractor {
  id: string;
  name: string;
  description: string;
  fields: ExtractorField[];
  agents: string[];
  status: "active" | "paused";
  captures: number;
  updatedAt: string;
}

/* ---- Connections (bring-your-own provider accounts) ---- */

export type ConnectionCategory = "voice" | "transcription" | "model" | "telephony";

export interface ConnectionDef {
  id: string;
  name: string;
  category: ConnectionCategory;
  blurb: string;
  color: string;
  connected: boolean;
}

/* ---- Subscription plans (admin) ---- */

export interface PlanDef {
  id: string;
  name: string;
  price: string;
  priceNote: string;
  minutes: string;
  subscribers: number;
  mrr: number;
  features: string[];
  popular?: boolean;
}
