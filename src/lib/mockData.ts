import type {
  Agent,
  Campaign,
  CallLog,
  ConnectionDef,
  Extractor,
  PhoneNumber,
  PlanDef,
  PlatformUser,
  Provider,
} from "./types";

export const providers: Provider[] = [
  {
    id: "deepgram",
    name: "Deepgram",
    kind: "stt",
    models: ["nova-2", "nova-2-phonecall", "enhanced"],
    status: "active",
    logoColor: "#13ef93",
  },
  {
    id: "azure-stt",
    name: "Azure Speech",
    kind: "stt",
    models: ["azure-stt-standard", "azure-stt-conversational"],
    status: "active",
    region: "centralindia",
    logoColor: "#0078d4",
  },
  {
    id: "saamvad",
    name: "Saamvad (Sarvam)",
    kind: "stt",
    models: ["saamvad-v1", "saamvad-hi", "saamvad-multi"],
    status: "beta",
    region: "india",
    logoColor: "#ff7a59",
  },
  {
    id: "openai",
    name: "OpenAI",
    kind: "llm",
    models: ["gpt-4o", "gpt-4o-mini", "gpt-4.1"],
    status: "active",
    logoColor: "#10a37f",
  },
  {
    id: "cartesia",
    name: "Cartesia",
    kind: "tts",
    models: ["sonic-2", "sonic-turbo"],
    status: "active",
    logoColor: "#a78bfa",
  },
  {
    id: "bulbul",
    name: "Sarvam Bulbul v3",
    kind: "tts",
    models: ["bulbul-v3", "bulbul-v3-hi", "bulbul-v3-multi"],
    status: "active",
    region: "india",
    logoColor: "#ff7a59",
  },
];

export const agents: Agent[] = [
  {
    id: "agt_001",
    name: "Lead Qualifier — Riya",
    description: "Qualifies inbound SaaS leads and books demos.",
    status: "active",
    language: "English (India)",
    voice: "Riya — warm, professional",
    ttsProvider: "Cartesia · sonic-2",
    sttProvider: "Deepgram · nova-2-phonecall",
    llmModel: "gpt-4o",
    firstMessage:
      "Hi, this is Riya from Phino AI. Is this a good time to talk for a quick minute?",
    systemPrompt:
      "You are Riya, a friendly sales development rep. Qualify the lead using BANT, keep replies under 2 sentences, and book a demo if there is interest.",
    temperature: 0.6,
    calls: 4820,
    successRate: 62,
    avgDuration: 142,
    createdAt: "2026-04-02T10:00:00Z",
    updatedAt: "2026-06-09T14:21:00Z",
  },
  {
    id: "agt_002",
    name: "Payment Reminder — Arjun",
    description: "Polite EMI / invoice payment reminders in Hindi + English.",
    status: "active",
    language: "Hindi + English",
    voice: "Arjun — calm, reassuring",
    ttsProvider: "Sarvam Bulbul v3 · bulbul-v3-hi",
    sttProvider: "Saamvad (Sarvam) · saamvad-hi",
    llmModel: "gpt-4o-mini",
    firstMessage:
      "Namaste, main Phino AI se Arjun bol raha hoon. Kya aapke paas do minute hain?",
    systemPrompt:
      "You are Arjun, a respectful collections agent. Remind the customer about a pending payment, offer to share a payment link, never be aggressive.",
    temperature: 0.4,
    calls: 9120,
    successRate: 71,
    avgDuration: 98,
    createdAt: "2026-03-18T09:00:00Z",
    updatedAt: "2026-06-10T08:02:00Z",
  },
  {
    id: "agt_003",
    name: "Feedback Survey — Maya",
    description: "Post-purchase CSAT survey, 3 questions.",
    status: "paused",
    language: "English (US)",
    voice: "Maya — upbeat",
    ttsProvider: "Cartesia · sonic-turbo",
    sttProvider: "Deepgram · nova-2",
    llmModel: "gpt-4o-mini",
    firstMessage:
      "Hi! This is Maya calling about your recent order — do you have 60 seconds for 3 quick questions?",
    systemPrompt:
      "You are Maya running a CSAT survey. Ask exactly 3 questions, record a 1-5 rating, thank the customer.",
    temperature: 0.7,
    calls: 2310,
    successRate: 54,
    avgDuration: 76,
    createdAt: "2026-05-01T11:30:00Z",
    updatedAt: "2026-06-05T17:45:00Z",
  },
  {
    id: "agt_004",
    name: "Appointment Confirm — Kabir",
    description: "Confirms clinic appointments, offers reschedule.",
    status: "draft",
    language: "English (India)",
    voice: "Kabir — neutral",
    ttsProvider: "Cartesia · sonic-2",
    sttProvider: "Azure Speech · azure-stt-conversational",
    llmModel: "gpt-4.1",
    firstMessage:
      "Hello, calling from Sunrise Clinic to confirm your appointment tomorrow.",
    systemPrompt:
      "You confirm a medical appointment, offer rescheduling slots, and end politely.",
    temperature: 0.5,
    calls: 0,
    successRate: 0,
    avgDuration: 0,
    createdAt: "2026-06-08T12:00:00Z",
    updatedAt: "2026-06-08T12:00:00Z",
  },
];

export const campaigns: Campaign[] = [
  {
    id: "cmp_001",
    name: "Q2 SaaS Outbound — North",
    agentId: "agt_001",
    agentName: "Lead Qualifier — Riya",
    status: "running",
    totalContacts: 5000,
    dialed: 3120,
    connected: 1840,
    completed: 1610,
    failed: 230,
    startDate: "2026-06-09T09:00:00Z",
    callerId: "+91 80 4718 2200",
  },
  {
    id: "cmp_002",
    name: "June EMI Reminders",
    agentId: "agt_002",
    agentName: "Payment Reminder — Arjun",
    status: "running",
    totalContacts: 12000,
    dialed: 9450,
    connected: 6700,
    completed: 6210,
    failed: 490,
    startDate: "2026-06-01T08:00:00Z",
    callerId: "+91 22 6101 4500",
  },
  {
    id: "cmp_003",
    name: "Order CSAT — May cohort",
    agentId: "agt_003",
    agentName: "Feedback Survey — Maya",
    status: "completed",
    totalContacts: 2400,
    dialed: 2400,
    connected: 1290,
    completed: 1180,
    failed: 110,
    startDate: "2026-05-20T10:00:00Z",
    callerId: "+1 415 555 0142",
  },
  {
    id: "cmp_004",
    name: "Clinic Confirmations — Week 24",
    agentId: "agt_004",
    agentName: "Appointment Confirm — Kabir",
    status: "scheduled",
    totalContacts: 860,
    dialed: 0,
    connected: 0,
    completed: 0,
    failed: 0,
    startDate: "2026-06-14T09:30:00Z",
    callerId: "+91 80 4718 2255",
  },
];

const names = [
  "Aarav Sharma", "Diya Patel", "Vivaan Reddy", "Ananya Iyer", "Kabir Singh",
  "Sara Khan", "Rohan Mehta", "Ishita Nair", "Aditya Rao", "Meera Joshi",
  "John Carter", "Emily Davis", "Liam Brown", "Olivia Wilson", "Noah Garcia",
];
const phones = [
  "+91 98201 44012", "+91 99001 23344", "+91 90080 11223", "+1 415 555 0188",
  "+1 628 555 0117", "+91 88001 99220", "+91 70420 33119", "+1 332 555 0143",
];
const statuses: CallLog["status"][] = [
  "completed", "completed", "completed", "no-answer", "voicemail", "failed", "in-progress",
];
const sentiments: CallLog["sentiment"][] = ["positive", "neutral", "negative"];

type CallStatus = CallLog["status"];

export const callLogs: CallLog[] = Array.from({ length: 28 }).map((_, i) => {
  const agent = agents[i % agents.length];
  const campaign = campaigns[i % campaigns.length];
  const status = statuses[i % statuses.length];
  const duration = status === "completed" ? 60 + ((i * 37) % 240) : (i % 4) * 12;
  return {
    id: `call_${(1000 + i).toString()}`,
    agentName: agent.name,
    campaignName: campaign.name,
    phone: phones[i % phones.length],
    contactName: names[i % names.length],
    direction: "outbound",
    status,
    duration,
    sentiment: sentiments[i % sentiments.length],
    cost: +(duration * 0.0021 + 0.01).toFixed(3),
    startedAt: new Date(Date.now() - i * 1000 * 60 * 17).toISOString(),
  } satisfies CallLog;
});

export const phoneNumbers: PhoneNumber[] = [
  {
    id: "ph_01",
    number: "+91 80 4718 2200",
    label: "India · Sales",
    provider: "Twilio",
    country: "🇮🇳 India",
    status: "active",
    assignedAgent: "Lead Qualifier — Riya",
  },
  {
    id: "ph_02",
    number: "+91 22 6101 4500",
    label: "India · Collections",
    provider: "Plivo",
    country: "🇮🇳 India",
    status: "active",
    assignedAgent: "Payment Reminder — Arjun",
  },
  {
    id: "ph_03",
    number: "+1 415 555 0142",
    label: "US · Surveys",
    provider: "Twilio",
    country: "🇺🇸 USA",
    status: "active",
    assignedAgent: "Feedback Survey — Maya",
  },
  {
    id: "ph_04",
    number: "+91 80 4718 2255",
    label: "India · Clinic",
    provider: "Twilio",
    country: "🇮🇳 India",
    status: "pending",
  },
];

export const platformUsers: PlatformUser[] = [
  { id: "usr_01", name: "Nidhi Kapoor", email: "nidhi@brightloop.io", company: "BrightLoop", plan: "Scale", status: "active", agents: 6, minutesUsed: 6420, minutesIncluded: 10000, credits: 1248, spend: 3120, joinedAt: "2026-01-12T00:00:00Z", renewsAt: "2026-07-12T00:00:00Z" },
  { id: "usr_02", name: "Marcus Lee", email: "marcus@finovate.co", company: "Finovate", plan: "Enterprise", status: "active", agents: 14, minutesUsed: 192400, minutesIncluded: 250000, credits: 18200, spend: 11800, joinedAt: "2025-11-03T00:00:00Z", renewsAt: "2026-11-03T00:00:00Z" },
  { id: "usr_03", name: "Priya Desai", email: "priya@medicare-plus.in", company: "MediCare Plus", plan: "Launch", status: "trial", agents: 2, minutesUsed: 142, minutesIncluded: 200, credits: 0, spend: 0, joinedAt: "2026-06-02T00:00:00Z", renewsAt: "2026-07-02T00:00:00Z" },
  { id: "usr_04", name: "Tom Becker", email: "tom@swiftcollect.eu", company: "SwiftCollect", plan: "Scale", status: "active", agents: 9, minutesUsed: 8930, minutesIncluded: 10000, credits: 412, spend: 5240, joinedAt: "2026-02-21T00:00:00Z", renewsAt: "2026-07-21T00:00:00Z" },
  { id: "usr_05", name: "Sana Rahman", email: "sana@edgecart.com", company: "EdgeCart", plan: "Launch", status: "suspended", agents: 1, minutesUsed: 198, minutesIncluded: 200, credits: 0, spend: 0, joinedAt: "2026-05-28T00:00:00Z", renewsAt: "2026-06-28T00:00:00Z" },
  { id: "usr_06", name: "David Okoro", email: "david@telereach.africa", company: "TeleReach", plan: "Enterprise", status: "active", agents: 21, minutesUsed: 311200, minutesIncluded: 500000, credits: 42100, spend: 18450, joinedAt: "2025-09-14T00:00:00Z", renewsAt: "2026-09-14T00:00:00Z" },
];

/* ---- Extractors: structured data captured from calls ---- */

export const extractors: Extractor[] = [
  {
    id: "ext_01",
    name: "payment_commitment",
    description: "Did the customer commit to pay, for how much, and by when.",
    fields: [
      { key: "will_pay", type: "boolean", description: "Customer agreed to pay" },
      { key: "commitment_date", type: "date", description: "Promised payment date" },
      { key: "amount", type: "number", description: "Amount committed (INR)" },
      { key: "payment_mode", type: "enum", description: "UPI · card · netbanking" },
    ],
    agents: ["Payment Reminder — Arjun"],
    status: "active",
    captures: 6210,
    updatedAt: "2026-06-10T11:20:00Z",
  },
  {
    id: "ext_02",
    name: "meeting_booked",
    description: "Captures demo bookings made during qualification calls.",
    fields: [
      { key: "meeting_booked", type: "boolean", description: "A meeting was scheduled" },
      { key: "meeting_time", type: "date", description: "Scheduled slot" },
      { key: "interest_level", type: "enum", description: "hot · warm · cold" },
      { key: "objection", type: "string", description: "Primary objection, if any" },
    ],
    agents: ["Lead Qualifier — Riya"],
    status: "active",
    captures: 1610,
    updatedAt: "2026-06-09T16:05:00Z",
  },
  {
    id: "ext_03",
    name: "csat_response",
    description: "Survey scores and verbatim feedback from CSAT calls.",
    fields: [
      { key: "score", type: "number", description: "1–5 satisfaction score" },
      { key: "would_recommend", type: "boolean", description: "NPS-style intent" },
      { key: "feedback", type: "string", description: "Verbatim comment" },
    ],
    agents: ["Feedback Survey — Maya"],
    status: "paused",
    captures: 1180,
    updatedAt: "2026-05-28T09:40:00Z",
  },
];

/** Sample captured values shown in the Conversations drawer. */
export const sampleCapture: Record<string, string | boolean | number> = {
  will_pay: true,
  commitment_date: "2026-06-14",
  amount: 4500,
  payment_mode: "UPI",
};

/* ---- Connections: bring-your-own provider accounts ---- */

export const connections: ConnectionDef[] = [
  // voice
  { id: "cartesia", name: "Cartesia", category: "voice", blurb: "Lightning-fast text-to-speech with ultra-low latency.", color: "#a78bfa", connected: true },
  { id: "bulbul", name: "Sarvam Bulbul", category: "voice", blurb: "Natural Indian voices across 11 languages.", color: "#ff7a59", connected: true },
  { id: "elevenlabs", name: "ElevenLabs", category: "voice", blurb: "AI voice cloning and expressive speech synthesis.", color: "#0e0f13", connected: false },
  { id: "rime", name: "Rime AI", category: "voice", blurb: "Real-time speech with emotional voice control.", color: "#22c55e", connected: false },
  // transcription
  { id: "deepgram", name: "Deepgram", category: "transcription", blurb: "Real-time speech recognition built for phone audio.", color: "#13ef93", connected: true },
  { id: "azure", name: "Azure Speech", category: "transcription", blurb: "Enterprise speech-to-text by Microsoft.", color: "#0078d4", connected: false },
  { id: "saamvad", name: "Saamvad", category: "transcription", blurb: "Sarvam's speech recognition tuned for Indian languages.", color: "#ff7a59", connected: true },
  // models
  { id: "openai", name: "OpenAI", category: "model", blurb: "GPT models for natural, goal-driven conversation.", color: "#10a37f", connected: true },
  { id: "anthropic", name: "Anthropic", category: "model", blurb: "Claude models with long context and safe outputs.", color: "#d97757", connected: false },
  { id: "gemini", name: "Google Gemini", category: "model", blurb: "Multimodal models with competitive latency.", color: "#4285f4", connected: false },
  // telephony
  { id: "twilio", name: "Twilio", category: "telephony", blurb: "Buy numbers and route calls over Twilio.", color: "#f22f46", connected: true },
  { id: "plivo", name: "Plivo", category: "telephony", blurb: "Global carrier network for outbound calling.", color: "#6abf4b", connected: false },
  { id: "sip", name: "SIP Trunk", category: "telephony", blurb: "Bring your own SIP trunk or carrier.", color: "#64748b", connected: false },
];

/* ---- Subscription plans (admin) ---- */

export const plans: PlanDef[] = [
  {
    id: "plan_launch",
    name: "Launch",
    price: "$0",
    priceNote: "free forever",
    minutes: "200 min",
    subscribers: 412,
    mrr: 0,
    features: ["1 AI agent", "Playground access", "1 caller ID", "Email support"],
  },
  {
    id: "plan_scale",
    name: "Scale",
    price: "$149",
    priceNote: "per month",
    minutes: "10,000 min",
    subscribers: 689,
    mrr: 102661,
    features: ["Unlimited agents", "Bulk outreach", "Extractors", "5 caller IDs", "Priority support"],
    popular: true,
  },
  {
    id: "plan_enterprise",
    name: "Enterprise",
    price: "Custom",
    priceNote: "annual contract",
    minutes: "Volume",
    subscribers: 38,
    mrr: 41200,
    features: ["Volume pricing", "SSO & roles", "Compliance tooling", "99.9% SLA", "Success manager"],
  },
];

// ---- chart series ----
export const callVolumeSeries = [
  { day: "Mon", calls: 4200, connected: 2600 },
  { day: "Tue", calls: 5100, connected: 3100 },
  { day: "Wed", calls: 4800, connected: 2950 },
  { day: "Thu", calls: 6200, connected: 4050 },
  { day: "Fri", calls: 7400, connected: 5100 },
  { day: "Sat", calls: 3100, connected: 1700 },
  { day: "Sun", calls: 2400, connected: 1200 },
];

export const sentimentSplit = [
  { name: "Positive", value: 54, color: "#fb923c" },
  { name: "Neutral", value: 33, color: "#f5a623" },
  { name: "Negative", value: 13, color: "#f472b6" },
];

export const platformRevenueSeries = [
  { month: "Jan", revenue: 42000, minutes: 980000 },
  { month: "Feb", revenue: 51000, minutes: 1120000 },
  { month: "Mar", revenue: 63000, minutes: 1390000 },
  { month: "Apr", revenue: 71000, minutes: 1560000 },
  { month: "May", revenue: 88000, minutes: 1840000 },
  { month: "Jun", revenue: 104000, minutes: 2110000 },
];
