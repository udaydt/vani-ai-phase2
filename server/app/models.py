"""SQLAlchemy 2.0 models for the Phino AI platform.

Money is stored as integer cents; credits as whole integer units — never floats.
Account balances are kept consistent with the credit ledger (see services.py).
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


def _now() -> datetime:
    return datetime.now(timezone.utc)


# --- enum-like string constants (stored as plain strings for DB portability) ---

class AccountStatus:
    ACTIVE = "active"
    TRIAL = "trial"
    SUSPENDED = "suspended"
    ALL = (ACTIVE, TRIAL, SUSPENDED)


class CreditKind:
    GRANT = "grant"        # +  admin/system grant
    PURCHASE = "purchase"  # +  customer bought credits
    REFUND = "refund"      # +  returned to balance
    DEBIT = "debit"        # -  consumed by calls
    EXPIRY = "expiry"      # -  credits expired
    ADJUSTMENT = "adjustment"  # +/- manual correction
    POSITIVE = (GRANT, PURCHASE, REFUND)
    NEGATIVE = (DEBIT, EXPIRY)
    ALL = (GRANT, PURCHASE, REFUND, DEBIT, EXPIRY, ADJUSTMENT)


class AdminRole:
    OWNER = "owner"
    ADMIN = "admin"
    SUPPORT = "support"


class InvoiceStatus:
    PAID = "paid"
    OPEN = "open"
    VOID = "void"


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_now, onupdate=_now
    )


class Plan(Base, TimestampMixin):
    __tablename__ = "plans"

    # PK is the code: "launch" | "scale" | "enterprise"
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(64))
    price_label: Mapped[str] = mapped_column(String(32))         # "$0" | "$149" | "Custom"
    price_note: Mapped[str] = mapped_column(String(64), default="")
    minutes_label: Mapped[str] = mapped_column(String(32), default="")
    minutes_included: Mapped[int] = mapped_column(Integer, default=0)
    # Effective monthly revenue per subscriber on this plan (cents); 0 for free.
    default_monthly_value_cents: Mapped[int] = mapped_column(Integer, default=0)
    features: Mapped[list] = mapped_column(JSON, default=list)
    is_popular: Mapped[bool] = mapped_column(Boolean, default=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)

    accounts: Mapped[list[Account]] = relationship(back_populates="plan")


class Account(Base, TimestampMixin):
    """A customer workspace / tenant."""
    __tablename__ = "accounts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    company: Mapped[str] = mapped_column(String(128), index=True)
    owner_name: Mapped[str] = mapped_column(String(128))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    status: Mapped[str] = mapped_column(String(16), default=AccountStatus.ACTIVE, index=True)

    plan_id: Mapped[str] = mapped_column(ForeignKey("plans.id"), index=True)
    plan: Mapped[Plan] = relationship(back_populates="accounts")

    agents_count: Mapped[int] = mapped_column(Integer, default=0)
    minutes_used: Mapped[int] = mapped_column(Integer, default=0)
    minutes_included: Mapped[int] = mapped_column(Integer, default=0)
    monthly_value_cents: Mapped[int] = mapped_column(Integer, default=0)
    lifetime_spend_cents: Mapped[int] = mapped_column(Integer, default=0)

    # Denormalized running balance, kept in sync with the ledger transactionally.
    credit_balance: Mapped[int] = mapped_column(Integer, default=0)

    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    renews_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    trial_ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    transactions: Mapped[list[CreditTransaction]] = relationship(
        back_populates="account", cascade="all, delete-orphan"
    )
    invoices: Mapped[list[Invoice]] = relationship(
        back_populates="account", cascade="all, delete-orphan"
    )


class CreditTransaction(Base):
    """Immutable ledger entry. Balance is the running sum of `amount`."""
    __tablename__ = "credit_transactions"
    __table_args__ = (
        UniqueConstraint("idempotency_key", name="uq_credit_idempotency_key"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), index=True)
    account: Mapped[Account] = relationship(back_populates="transactions")

    kind: Mapped[str] = mapped_column(String(16))
    amount: Mapped[int] = mapped_column(Integer)         # signed: + credit, - debit
    balance_after: Mapped[int] = mapped_column(Integer)  # balance immediately after this entry
    reason: Mapped[str] = mapped_column(Text, default="")
    reference: Mapped[str | None] = mapped_column(String(128), nullable=True)

    created_by_admin_id: Mapped[str | None] = mapped_column(
        ForeignKey("admin_users.id"), nullable=True
    )
    idempotency_key: Mapped[str | None] = mapped_column(String(128), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Invoice(Base):
    __tablename__ = "invoices"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), index=True)
    account: Mapped[Account] = relationship(back_populates="invoices")

    number: Mapped[str] = mapped_column(String(32), index=True)
    amount_cents: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(16), default=InvoiceStatus.PAID)
    period_label: Mapped[str] = mapped_column(String(32), default="")
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


# --------------------------------------------------------------------------- #
# Customer domain (the user-facing app). An Account IS the workspace/tenant;
# every customer resource is scoped by account_id.
# --------------------------------------------------------------------------- #

class UserRole:
    OWNER = "owner"
    ADMIN = "admin"
    MEMBER = "member"


class User(Base, TimestampMixin):
    """A customer user who logs into a workspace (Account)."""
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), index=True)
    name: Mapped[str] = mapped_column(String(128))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(16), default=UserRole.OWNER)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    account: Mapped[Account] = relationship()


class ConnectionCategory:
    VOICE = "voice"
    TRANSCRIPTION = "transcription"
    MODEL = "model"
    ALL = (VOICE, TRANSCRIPTION, MODEL)


class ProviderConnection(Base, TimestampMixin):
    """A workspace's bring-your-own provider account (STT/LLM/TTS API key)."""
    __tablename__ = "provider_connections"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), index=True)
    provider: Mapped[str] = mapped_column(String(48))         # cartesia, deepgram, openai, ...
    category: Mapped[str] = mapped_column(String(24))
    label: Mapped[str] = mapped_column(String(120), default="")
    secret_encrypted: Mapped[str] = mapped_column(Text)        # Fernet ciphertext
    secret_last4: Mapped[str] = mapped_column(String(8), default="")
    status: Mapped[str] = mapped_column(String(16), default="connected")


class SipTrunkDirection:
    OUTBOUND = "outbound"
    INBOUND = "inbound"
    BOTH = "both"


class SipTrunk(Base, TimestampMixin):
    """A SIP trunk — the platform-shared Vobiz trunk, or a workspace BYO carrier."""
    __tablename__ = "sip_trunks"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    provider: Mapped[str] = mapped_column(String(32), default="vobiz")  # vobiz/twilio/plivo/generic
    direction: Mapped[str] = mapped_column(String(16), default=SipTrunkDirection.OUTBOUND)
    sip_host: Mapped[str] = mapped_column(String(255), default="")
    sip_termination_uri: Mapped[str] = mapped_column(String(255), default="")
    auth_username: Mapped[str] = mapped_column(String(120), default="")
    auth_password_encrypted: Mapped[str] = mapped_column(Text, default="")
    is_platform: Mapped[bool] = mapped_column(Boolean, default=False)
    livekit_trunk_id: Mapped[str] = mapped_column(String(64), default="")  # set in Phase 3
    status: Mapped[str] = mapped_column(String(16), default="active")


class CallerId(Base, TimestampMixin):
    """A phone number a workspace calls *from*, routed via a trunk."""
    __tablename__ = "caller_ids"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), index=True)
    e164: Mapped[str] = mapped_column(String(20))
    label: Mapped[str] = mapped_column(String(120), default="")
    trunk_id: Mapped[str | None] = mapped_column(ForeignKey("sip_trunks.id"), nullable=True)
    billing: Mapped[str] = mapped_column(String(16), default="platform")  # platform | byo
    status: Mapped[str] = mapped_column(String(16), default="active")


class AgentStatus:
    DRAFT = "draft"
    ACTIVE = "active"
    PAUSED = "paused"
    ALL = (DRAFT, ACTIVE, PAUSED)


class Agent(Base, TimestampMixin):
    """A voice agent. `draft_config` is the editable config; publishing snapshots
    it into an immutable AgentVersion."""
    __tablename__ = "agents"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(String(16), default=AgentStatus.DRAFT)
    draft_config: Mapped[dict] = mapped_column(JSON, default=dict)
    published_version_no: Mapped[int] = mapped_column(Integer, default=0)  # 0 = unpublished

    # stats — updated from real calls in Phase 5
    calls: Mapped[int] = mapped_column(Integer, default=0)
    success_rate: Mapped[int] = mapped_column(Integer, default=0)  # percent
    avg_duration: Mapped[int] = mapped_column(Integer, default=0)  # seconds

    versions: Mapped[list[AgentVersion]] = relationship(
        back_populates="agent", cascade="all, delete-orphan"
    )


class AgentVersion(Base):
    """Immutable published snapshot of an agent's config."""
    __tablename__ = "agent_versions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    agent_id: Mapped[str] = mapped_column(ForeignKey("agents.id"), index=True)
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), index=True)
    version: Mapped[int] = mapped_column(Integer)
    config: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    agent: Mapped[Agent] = relationship(back_populates="versions")


# --------------------------------------------------------------------------- #
# Call domain (Phase 3 — outbound calling). A Call is one dial attempt; events
# form the state-machine audit trail; transcript segments are the conversation.
# All account-scoped (tenant key = account_id), mirrored in the RLS policies.
# --------------------------------------------------------------------------- #

class CallDirection:
    OUTBOUND = "outbound"
    INBOUND = "inbound"


class CallStatus:
    QUEUED = "queued"            # row created, not yet dialed
    DIALING = "dialing"          # SIP INVITE sent
    RINGING = "ringing"          # remote ringing
    IN_PROGRESS = "in-progress"  # answered, conversation underway
    COMPLETED = "completed"      # ended normally
    FAILED = "failed"            # dial/SIP error
    NO_ANSWER = "no-answer"
    BUSY = "busy"
    VOICEMAIL = "voicemail"      # answering machine detected
    CANCELED = "canceled"        # hung up before/at dial
    ALL = (
        QUEUED, DIALING, RINGING, IN_PROGRESS, COMPLETED,
        FAILED, NO_ANSWER, BUSY, VOICEMAIL, CANCELED,
    )
    # States that mean the call is over (no further transitions expected).
    TERMINAL = (COMPLETED, FAILED, NO_ANSWER, BUSY, VOICEMAIL, CANCELED)


class CallMode:
    TEST = "test"            # one-off Playground/manual test call
    CAMPAIGN = "campaign"    # dialed by the campaign engine (Phase 4)


class Call(Base, TimestampMixin):
    """A single outbound (later also inbound) phone call attempt."""
    __tablename__ = "calls"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), index=True)
    agent_id: Mapped[str | None] = mapped_column(ForeignKey("agents.id"), nullable=True, index=True)
    caller_id_id: Mapped[str | None] = mapped_column(ForeignKey("caller_ids.id"), nullable=True)

    direction: Mapped[str] = mapped_column(String(12), default=CallDirection.OUTBOUND)
    mode: Mapped[str] = mapped_column(String(16), default=CallMode.TEST)
    status: Mapped[str] = mapped_column(String(16), default=CallStatus.QUEUED, index=True)

    to_number: Mapped[str] = mapped_column(String(20))
    from_number: Mapped[str] = mapped_column(String(20), default="")

    # LiveKit / SIP correlation handles.
    room_name: Mapped[str] = mapped_column(String(96), default="", index=True)
    livekit_trunk_id: Mapped[str] = mapped_column(String(64), default="")
    sip_participant_id: Mapped[str] = mapped_column(String(96), default="")
    sip_call_id: Mapped[str] = mapped_column(String(128), default="")

    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    answered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    duration_seconds: Mapped[int] = mapped_column(Integer, default=0)

    ended_reason: Mapped[str] = mapped_column(String(48), default="")
    error: Mapped[str] = mapped_column(Text, default="")

    # Recording (LiveKit Egress -> S3). recording_status: ""|recording|completed|failed
    recording_egress_id: Mapped[str] = mapped_column(String(64), default="")
    recording_status: Mapped[str] = mapped_column(String(16), default="")
    recording_url: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Post-call intelligence (Phase 5). processed_at marks the runner has analyzed it.
    sentiment: Mapped[str] = mapped_column(String(16), default="")
    summary: Mapped[str] = mapped_column(Text, default="")
    disposition: Mapped[str] = mapped_column(String(32), default="")
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    cost_cents: Mapped[int] = mapped_column(Integer, default=0)

    # Compliance / privacy (Phase 9). consent_disclosed: a recording disclosure was
    # configured for this recorded call. redacted_at: PII (recording/transcript/number)
    # erased by retention sweep or an on-demand right-to-deletion request.
    consent_disclosed: Mapped[bool] = mapped_column(Boolean, default=False)
    redacted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    events: Mapped[list[CallEvent]] = relationship(
        back_populates="call", cascade="all, delete-orphan"
    )
    transcript: Mapped[list[TranscriptSegment]] = relationship(
        back_populates="call", cascade="all, delete-orphan"
    )


class CallEvent(Base):
    """An immutable state-machine / webhook audit entry for a call."""
    __tablename__ = "call_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), index=True)
    call_id: Mapped[str] = mapped_column(ForeignKey("calls.id"), index=True)

    kind: Mapped[str] = mapped_column(String(32))   # status | webhook | system | error
    status: Mapped[str] = mapped_column(String(16), default="")
    detail: Mapped[str] = mapped_column(Text, default="")
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    call: Mapped[Call] = relationship(back_populates="events")


class TranscriptSegment(Base):
    """One utterance in a call transcript (agent or caller)."""
    __tablename__ = "transcript_segments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), index=True)
    call_id: Mapped[str] = mapped_column(ForeignKey("calls.id"), index=True)

    role: Mapped[str] = mapped_column(String(8))    # agent | user
    text: Mapped[str] = mapped_column(Text, default="")
    is_final: Mapped[bool] = mapped_column(Boolean, default=True)
    start_ms: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    call: Mapped[Call] = relationship(back_populates="transcript")


# --------------------------------------------------------------------------- #
# Campaign / dialer domain (Phase 4 — power-dial a contact list at scale).
# Account-scoped; mirrored in the RLS policies.
# --------------------------------------------------------------------------- #

class CampaignStatus:
    DRAFT = "draft"
    SCHEDULED = "scheduled"
    RUNNING = "running"
    PAUSED = "paused"
    COMPLETED = "completed"
    ALL = (DRAFT, SCHEDULED, RUNNING, PAUSED, COMPLETED)
    ACTIVE = (RUNNING,)


class ContactStatus:
    PENDING = "pending"        # not yet attempted (or waiting for retry)
    QUEUED = "queued"          # picked by the dialer this tick
    DIALING = "dialing"        # call in flight
    DONE = "done"              # answered / completed
    FAILED = "failed"          # exhausted attempts
    NO_ANSWER = "no-answer"    # last attempt didn't connect (may retry)
    SUPPRESSED = "suppressed"  # blocked by DNC
    ALL = (PENDING, QUEUED, DIALING, DONE, FAILED, NO_ANSWER, SUPPRESSED)
    TERMINAL = (DONE, FAILED, SUPPRESSED)


class Campaign(Base, TimestampMixin):
    """An outbound calling campaign (Outreach) that power-dials its contacts."""
    __tablename__ = "campaigns"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), index=True)
    name: Mapped[str] = mapped_column(String(160))
    agent_id: Mapped[str | None] = mapped_column(ForeignKey("agents.id"), nullable=True, index=True)
    caller_id_id: Mapped[str | None] = mapped_column(ForeignKey("caller_ids.id"), nullable=True)
    status: Mapped[str] = mapped_column(String(16), default=CampaignStatus.DRAFT, index=True)

    # Pacing / dialing controls.
    concurrency: Mapped[int] = mapped_column(Integer, default=1)   # simultaneous calls
    max_attempts: Mapped[int] = mapped_column(Integer, default=1)  # retries per contact
    retry_minutes: Mapped[int] = mapped_column(Integer, default=30)  # backoff between attempts

    # Scheduling + quiet hours (local to `timezone`, India by default).
    scheduled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    timezone: Mapped[str] = mapped_column(String(48), default="Asia/Kolkata")
    quiet_start_hour: Mapped[int] = mapped_column(Integer, default=9)   # inclusive
    quiet_end_hour: Mapped[int] = mapped_column(Integer, default=21)    # exclusive

    # Denormalized progress counters (updated by the dialer as calls transition).
    total_contacts: Mapped[int] = mapped_column(Integer, default=0)
    dialed: Mapped[int] = mapped_column(Integer, default=0)
    connected: Mapped[int] = mapped_column(Integer, default=0)
    failed: Mapped[int] = mapped_column(Integer, default=0)

    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    contacts: Mapped[list[Contact]] = relationship(
        back_populates="campaign", cascade="all, delete-orphan"
    )


class Contact(Base, TimestampMixin):
    """A person to dial within a campaign."""
    __tablename__ = "contacts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), index=True)
    campaign_id: Mapped[str] = mapped_column(ForeignKey("campaigns.id"), index=True)
    name: Mapped[str] = mapped_column(String(160), default="")
    e164: Mapped[str] = mapped_column(String(20), index=True)
    status: Mapped[str] = mapped_column(String(16), default=ContactStatus.PENDING, index=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    last_call_id: Mapped[str | None] = mapped_column(ForeignKey("calls.id"), nullable=True)
    next_attempt_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    fields: Mapped[dict] = mapped_column(JSON, default=dict)  # extra mapped CSV columns

    campaign: Mapped[Campaign] = relationship(back_populates="contacts")


class DncEntry(Base):
    """A do-not-call suppression entry, scoped to a workspace."""
    __tablename__ = "dnc_entries"
    __table_args__ = (
        UniqueConstraint("account_id", "e164", name="uq_dnc_account_number"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), index=True)
    e164: Mapped[str] = mapped_column(String(20), index=True)
    reason: Mapped[str] = mapped_column(String(160), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


# --------------------------------------------------------------------------- #
# Extractors (Phase 5 — structured data captured from each call's transcript).
# --------------------------------------------------------------------------- #

class ExtractorStatus:
    ACTIVE = "active"
    DISABLED = "disabled"
    ALL = (ACTIVE, DISABLED)


class ExtractorFieldType:
    STRING = "string"
    BOOLEAN = "boolean"
    DATE = "date"
    NUMBER = "number"
    ENUM = "enum"
    ALL = (STRING, BOOLEAN, DATE, NUMBER, ENUM)


class Extractor(Base, TimestampMixin):
    """A structured-output schema run over call transcripts by the post-call runner.

    ``fields`` is a list of {key, type, description, options?}; ``agent_ids`` are the
    agents this extractor is attached to.
    """
    __tablename__ = "extractors"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), index=True)
    name: Mapped[str] = mapped_column(String(80))           # snake_case identifier
    description: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(16), default=ExtractorStatus.ACTIVE)
    fields: Mapped[list] = mapped_column(JSON, default=list)
    agent_ids: Mapped[list] = mapped_column(JSON, default=list)


class ExtractorResult(Base):
    """One extractor's captured data for one call."""
    __tablename__ = "extractor_results"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"), index=True)
    call_id: Mapped[str] = mapped_column(ForeignKey("calls.id"), index=True)
    extractor_id: Mapped[str] = mapped_column(ForeignKey("extractors.id"), index=True)
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class AdminUser(Base, TimestampMixin):
    """A Phino AI team member who manages the platform."""
    __tablename__ = "admin_users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    name: Mapped[str] = mapped_column(String(128))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(16), default=AdminRole.ADMIN)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class AuditLog(Base):
    """Platform-team audit trail (Phase 8) — who did what to which account.

    Global (not tenant-scoped): admin actions like grant credits, plan change,
    suspend, and impersonation are recorded here for oversight + compliance.
    """
    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    admin_id: Mapped[str | None] = mapped_column(ForeignKey("admin_users.id"), nullable=True, index=True)
    admin_email: Mapped[str] = mapped_column(String(255), default="")
    action: Mapped[str] = mapped_column(String(48), index=True)   # grant_credits | change_plan | set_status | impersonate
    target_type: Mapped[str] = mapped_column(String(32), default="")  # account | ...
    target_id: Mapped[str] = mapped_column(String(64), default="", index=True)
    account_id: Mapped[str | None] = mapped_column(ForeignKey("accounts.id"), nullable=True, index=True)
    detail: Mapped[str] = mapped_column(Text, default="")
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, index=True)
