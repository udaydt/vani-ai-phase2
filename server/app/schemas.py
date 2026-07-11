"""Pydantic v2 request/response schemas.

Responses serialize to camelCase so they line up with the frontend's existing
TypeScript types (minutesUsed, renewsAt, …) with no client-side remapping.
"""
from __future__ import annotations

from datetime import datetime
from typing import Generic, TypeVar

from pydantic import BaseModel, ConfigDict, Field, field_validator
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
    )


# --- auth ---

class LoginIn(BaseModel):
    email: str
    password: str


class AdminOut(CamelModel):
    id: str
    name: str
    email: str
    role: str


class TokenOut(CamelModel):
    access_token: str
    token_type: str = "bearer"
    admin: AdminOut


# --- plans ---

class PlanOut(CamelModel):
    id: str
    name: str
    price: str = Field(validation_alias="price_label")
    price_note: str
    minutes: str = Field(validation_alias="minutes_label")
    features: list[str]
    popular: bool = Field(validation_alias="is_popular")
    subscribers: int = 0
    mrr: float = 0.0


# --- accounts ---

class AccountBase(CamelModel):
    id: str
    company: str
    name: str = Field(validation_alias="owner_name")
    email: str
    status: str
    agents: int = Field(validation_alias="agents_count")
    minutes_used: int
    minutes_included: int
    credits: int = Field(validation_alias="credit_balance")
    joined_at: datetime
    renews_at: datetime | None = None


class AccountListItem(AccountBase):
    plan: str          # plan display name
    plan_code: str     # plan id/code
    spend: float       # lifetime spend, dollars
    mrr: float         # monthly recurring revenue, dollars


class CreditTransactionOut(CamelModel):
    id: str
    kind: str
    amount: int
    balance_after: int
    reason: str
    reference: str | None = None
    created_at: datetime


class InvoiceOut(CamelModel):
    id: str
    number: str
    amount: float       # dollars
    status: str
    period_label: str
    issued_at: datetime


class AccountDetail(AccountListItem):
    usage_pct: int
    transactions: list[CreditTransactionOut] = []
    invoices: list[InvoiceOut] = []


# --- mutations ---

class StatusUpdateIn(BaseModel):
    status: str  # active | suspended | trial


class PlanChangeIn(BaseModel):
    plan_code: str = Field(alias="planCode")
    model_config = ConfigDict(populate_by_name=True)


class GrantCreditIn(BaseModel):
    amount: int                       # positive grant; negative allowed for adjustment
    reason: str = ""
    kind: str = "grant"               # grant | adjustment | refund | debit
    idempotency_key: str | None = Field(default=None, alias="idempotencyKey")
    model_config = ConfigDict(populate_by_name=True)


class CreditsOut(CamelModel):
    balance: int
    transactions: list[CreditTransactionOut]


# --- overview ---

class OverviewStats(CamelModel):
    total_accounts: int
    active_accounts: int
    trial_accounts: int
    suspended_accounts: int
    total_mrr: float
    credits_outstanding: int
    total_calls: int = 0
    active_calls: int = 0
    total_minutes: int = 0
    credits_consumed: int = 0


class MonthPoint(CamelModel):
    """One month of platform history (revenue from paid invoices, call minutes)."""
    month: str      # short label, e.g. "Feb"
    revenue: float  # dollars — paid invoices issued that month
    minutes: int    # call minutes processed that month


class AdminAgentItem(CamelModel):
    id: str
    account_id: str
    company: str
    name: str
    status: str
    stt_provider: str
    llm_model: str
    tts_provider: str
    calls: int
    success_rate: int
    created_at: datetime


class AdminCampaignItem(CamelModel):
    id: str
    account_id: str
    company: str
    name: str
    agent_name: str
    status: str
    total_contacts: int
    dialed: int
    connected: int
    created_at: datetime


class AdminInvoiceItem(CamelModel):
    id: str
    number: str
    company: str
    amount: float   # dollars
    status: str
    period_label: str
    issued_at: datetime


# --- generic pagination ---

T = TypeVar("T")


class Page(CamelModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int


# =========================================================================== #
# Customer (user-facing) schemas
# =========================================================================== #

class SignupIn(CamelModel):
    company: str
    name: str
    email: str
    password: str
    invite_code: str = ""   # required only when SIGNUP_INVITE_CODE is set (beta gating)

    @field_validator("password")
    @classmethod
    def _password_policy(cls, v: str) -> str:
        if len(v) < 10:
            raise ValueError("Password must be at least 10 characters")
        if v.isdigit():
            raise ValueError("Password must not be all numbers")
        return v


class UserOut(CamelModel):
    id: str
    name: str
    email: str
    role: str


class WorkspaceOut(CamelModel):
    id: str
    company: str
    plan: str          # plan display name
    plan_code: str
    status: str
    credits: int
    minutes_used: int
    minutes_included: int


class UserTokenOut(CamelModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
    workspace: WorkspaceOut


class MeOut(CamelModel):
    user: UserOut
    workspace: WorkspaceOut


# --- connections (BYO provider keys) ---

class ConnectionCreateIn(CamelModel):
    provider: str
    category: str
    label: str = ""
    secret: str


class ConnectionOut(CamelModel):
    id: str
    provider: str
    category: str
    label: str
    secret_last4: str
    status: str
    created_at: datetime


# --- SIP trunks (self-serve telephony) ---

class SipTrunkCreateIn(CamelModel):
    name: str
    provider: str = "vobiz"
    direction: str = "outbound"
    sip_host: str = ""
    sip_termination_uri: str = ""
    auth_username: str = ""
    auth_password: str | None = None


class SipTrunkOut(CamelModel):
    id: str
    name: str
    provider: str
    direction: str
    sip_host: str
    is_platform: bool
    status: str
    created_at: datetime


# --- caller IDs ---

class CallerIdCreateIn(CamelModel):
    e164: str
    label: str = ""
    trunk_id: str | None = None
    billing: str = "platform"


class CallerIdOut(CamelModel):
    id: str
    e164: str
    label: str
    trunk_id: str | None = None
    billing: str
    status: str
    created_at: datetime


# --- agents (persist + publish) ---

class AgentConfig(CamelModel):
    description: str = ""
    language: str = "English (India)"
    voice: str = ""
    tts_provider: str = "Cartesia"
    stt_provider: str = "Deepgram"
    llm_model: str = "gpt-4o"
    first_message: str = ""
    system_prompt: str = ""
    temperature: float = 0.6
    # Spoken before the first message on recorded calls (compliance, Phase 9).
    recording_disclosure: str = ""


class AgentCreateIn(CamelModel):
    name: str
    config: AgentConfig = Field(default_factory=AgentConfig)


class AgentUpdateIn(CamelModel):
    name: str | None = None
    status: str | None = None
    config: AgentConfig | None = None


class AgentOut(CamelModel):
    id: str
    name: str
    description: str
    status: str
    language: str
    voice: str
    tts_provider: str
    stt_provider: str
    llm_model: str
    first_message: str
    system_prompt: str
    temperature: float
    recording_disclosure: str = ""
    calls: int
    success_rate: int
    avg_duration: int
    published_version: int   # 0 = unpublished
    version_count: int
    created_at: datetime
    updated_at: datetime


# --- calls (Phase 3 — outbound calling) ---

class TestCallIn(CamelModel):
    agent_id: str
    to_number: str
    caller_id_id: str | None = None


class CallEventOut(CamelModel):
    id: str
    kind: str
    status: str
    detail: str
    created_at: datetime


class TranscriptSegmentOut(CamelModel):
    id: str
    role: str
    text: str
    is_final: bool
    start_ms: int
    created_at: datetime


class CallListItem(CamelModel):
    id: str
    direction: str
    mode: str
    status: str
    to_number: str
    from_number: str
    agent_id: str | None = None
    agent_name: str = ""
    duration_seconds: int
    ended_reason: str
    sentiment: str
    disposition: str = ""
    cost: float                      # dollars (cost_cents / 100)
    recording_status: str = ""       # ""|recording|completed|failed
    recording_url: str | None = None
    consent_disclosed: bool = False  # recording disclosure configured (Phase 9)
    redacted_at: datetime | None = None  # PII erased (retention / right-to-deletion)
    started_at: datetime | None = None
    ended_at: datetime | None = None
    created_at: datetime


class CallDetail(CallListItem):
    room_name: str
    sip_participant_id: str
    error: str
    summary: str
    events: list[CallEventOut] = []
    transcript: list[TranscriptSegmentOut] = []
    captured: list["CapturedDataOut"] = []


# --- internal (worker -> backend) call reporting ---

class CallEventIn(CamelModel):
    status: str | None = None        # optional call status transition
    kind: str = "system"             # status | system | error
    detail: str = ""
    ended_reason: str | None = None
    answered: bool = False


class TranscriptIn(CamelModel):
    role: str                        # agent | user
    text: str
    is_final: bool = True
    start_ms: int = 0


# --- campaigns / dialer (Phase 4) ---

class CampaignCreateIn(CamelModel):
    name: str
    agent_id: str
    caller_id_id: str | None = None
    concurrency: int = 1
    max_attempts: int = 1
    retry_minutes: int = 30
    quiet_start_hour: int = 9
    quiet_end_hour: int = 21
    scheduled_at: datetime | None = None


class ContactIn(CamelModel):
    phone: str                       # raw; normalized to E.164 server-side
    name: str = ""
    fields: dict = Field(default_factory=dict)


class ContactsIngestIn(CamelModel):
    contacts: list[ContactIn]


class IngestResultOut(CamelModel):
    added: int
    duplicates: int
    invalid: int
    suppressed: int
    total_contacts: int


class CampaignOut(CamelModel):
    id: str
    name: str
    status: str
    agent_id: str | None = None
    agent_name: str = ""
    caller_id: str = ""              # display E.164 of the caller id
    total_contacts: int
    dialed: int
    connected: int
    failed: int
    concurrency: int
    max_attempts: int
    created_at: datetime
    started_at: datetime | None = None


class ContactOut(CamelModel):
    id: str
    name: str
    e164: str
    status: str
    attempts: int
    last_call_id: str | None = None
    created_at: datetime


class CampaignDetail(CampaignOut):
    retry_minutes: int
    quiet_start_hour: int
    quiet_end_hour: int
    timezone: str
    contacts: list[ContactOut] = []


class DncEntryIn(CamelModel):
    e164: str
    reason: str = ""


class DncEntryOut(CamelModel):
    id: str
    e164: str
    reason: str
    created_at: datetime


# --- extractors (Phase 5 — structured outputs) ---

class ExtractorFieldSchema(CamelModel):
    key: str
    type: str = "string"             # string | boolean | date | number | enum
    description: str = ""
    options: list[str] = Field(default_factory=list)  # for type=enum


class ExtractorCreateIn(CamelModel):
    name: str
    description: str = ""
    fields: list[ExtractorFieldSchema] = Field(default_factory=list)
    agent_ids: list[str] = Field(default_factory=list)
    status: str = "active"


class ExtractorUpdateIn(CamelModel):
    name: str | None = None
    description: str | None = None
    fields: list[ExtractorFieldSchema] | None = None
    agent_ids: list[str] | None = None
    status: str | None = None


class ExtractorOut(CamelModel):
    id: str
    name: str
    description: str
    status: str
    fields: list[ExtractorFieldSchema]
    agent_ids: list[str]
    agent_names: list[str] = []
    captures: int = 0
    latest_capture: dict | None = None
    created_at: datetime
    updated_at: datetime


class CapturedDataOut(CamelModel):
    extractor_id: str
    extractor_name: str
    data: dict
    created_at: datetime


# --- billing / metering (Phase 6) ---

class BillingTxnOut(CamelModel):
    id: str
    kind: str
    amount: int
    balance_after: int
    reason: str
    created_at: datetime


class BillingSummaryOut(CamelModel):
    balance: int
    plan: str
    plan_code: str
    status: str
    minutes_used: int
    minutes_included: int
    credits_per_minute: int
    cents_per_minute: int
    low_balance: bool
    recent_debits: int
    payments_enabled: bool = False   # real Razorpay checkout available
    dev_topup_enabled: bool = False  # free dev top-up allowed (non-production)
    transactions: list[BillingTxnOut]


class TopUpIn(CamelModel):
    credits: int


# --- monitoring & control (Phase 7) ---

class MonitorTokenIn(CamelModel):
    mode: str = "listen"             # listen | takeover


class MonitorTokenOut(CamelModel):
    url: str
    token: str
    room: str
    mode: str


class TransferIn(CamelModel):
    to_number: str


# --- admin platform ops (Phase 8) ---

class AdminCallItem(CamelModel):
    id: str
    account_id: str
    company: str
    agent_name: str = ""
    direction: str
    mode: str
    status: str
    to_number: str
    from_number: str
    duration_seconds: int
    cost: float
    sentiment: str
    disposition: str
    created_at: datetime


class ImpersonateOut(CamelModel):
    access_token: str
    token_type: str = "bearer"
    account_id: str
    company: str
    email: str


class AuditOut(CamelModel):
    id: str
    admin_email: str
    action: str
    target_type: str
    target_id: str
    account_id: str | None = None
    company: str = ""
    detail: str
    created_at: datetime


class PlatformHealthOut(CamelModel):
    services: dict[str, bool]      # livekit | vobiz | s3 | openai -> configured?
    accounts: int
    active_calls: int
    calls_today: int
    total_minutes: int
    credits_outstanding: int


# --- customer overview (dashboard home) ---

class DayVolumePoint(CamelModel):
    day: str        # short weekday label, e.g. "Mon"
    calls: int
    connected: int


class SentimentSplitOut(CamelModel):
    positive: int
    neutral: int
    negative: int


class CustomerOverviewOut(CamelModel):
    """Real per-workspace KPIs for the dashboard home page.

    `*_prev` fields cover the 7 days before the current 7-day window so the
    frontend can show week-over-week deltas.
    """
    calls_placed: int
    calls_placed_prev: int
    connect_rate: float              # percent 0-100
    connect_rate_prev: float
    avg_duration_minutes: float
    avg_duration_minutes_prev: float
    spend: float                     # dollars
    spend_prev: float
    volume: list[DayVolumePoint]     # last 7 days, oldest first
    sentiment: SentimentSplitOut     # counts across the current window


# CallDetail forward-references CapturedDataOut (defined above) — resolve it now.
CallDetail.model_rebuild()
