from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

# Insecure defaults that must never survive into a production boot. Referenced by
# Settings.validate_production() so the checks and the defaults can't drift apart.
DEFAULT_JWT_SECRET = "change-me-in-production-please"
DEFAULT_INTERNAL_TOKEN = "dev-internal-token"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Database — defaults to a local SQLite file so the API runs with no infra.
    database_url: str = "sqlite:///./phino_dev.db"

    # Tenant DB connection (Phase 9 RLS). Customer requests are served through a
    # non-owner role (phino_app) so Postgres row-level security actually applies;
    # admin/internal/background work uses the owner connection (database_url) which
    # bypasses RLS by design. Empty -> reuse the main connection (dev/SQLite, where
    # RLS is inert). Provision the role with `python -m app.provision_db_role`.
    tenant_database_url: str = ""
    tenant_db_role: str = "phino_app"
    tenant_db_password: str = ""

    # Auth
    jwt_secret: str = DEFAULT_JWT_SECRET
    jwt_alg: str = "HS256"
    access_token_expire_minutes: int = 60 * 24

    # CORS (comma-separated)
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Beta gating: when set, new signups must supply this exact invite code. Keeps a
    # public deployment invite-only for internal + selected external testers. Empty =
    # open signup (dev / full public launch).
    signup_invite_code: str = ""

    # Seed admin + dev convenience
    seed_admin_name: str = "Phino Admin"
    seed_admin_email: str = "admin@phino.ai"
    seed_admin_password: str = "admin12345"
    auto_seed: bool = True

    # --- Deployment ---
    environment: str = "development"  # development | staging | production

    # --- Infra (used from later phases; safe defaults for local dev) ---
    redis_url: str = "redis://localhost:6379/0"

    # --- Observability (Phase 10) ---
    # Structured logging: LOG_FORMAT=json emits one JSON object per line (prod);
    # LOG_FORMAT=text is the human-readable dev format. LOG_LEVEL is stdlib level name.
    log_level: str = "INFO"
    log_format: str = "text"  # text | json
    # Sentry error tracking — inert unless a DSN is set (optional dep: sentry-sdk).
    sentry_dsn: str = ""
    sentry_traces_sample_rate: float = 0.0
    # OpenTelemetry traces — exported to an OTLP/HTTP collector when the endpoint is
    # set (optional deps: opentelemetry-*). Empty = tracing disabled.
    otel_exporter_otlp_endpoint: str = ""
    otel_service_name: str = "phino-api"

    # --- Dialer backend (Phase 10 scale) ---
    # "inprocess" = the asyncio loop in app/dialer.py (single instance, dev default).
    # "arq" = disable the in-process loop; run dedicated workers via app.arq_worker.
    # A Redis lock (below) makes the in-process loop safe across replicas either way.
    dialer_backend: str = "inprocess"  # inprocess | arq
    dialer_lock_ttl: int = 15          # seconds; must exceed the dialer tick interval

    # --- KMS envelope encryption (Phase 10) ---
    # When set, tenant secrets are encrypted with AWS KMS instead of the local
    # Fernet key. Existing Fernet ciphertext still decrypts (backwards-compatible);
    # re-encrypt to KMS with `python -m app.rotate_secrets`. Empty = Fernet (default).
    kms_key_id: str = ""
    kms_region: str = ""

    # Fernet key(s) for encrypting tenant provider credentials (Connections, Phase 1).
    # Generate with: python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
    # ENCRYPTION_KEYS is a comma-separated list for zero-downtime rotation: the first
    # key encrypts; all keys are tried on decrypt. ENCRYPTION_KEY is the legacy
    # single-key alias (still honored). See app/rotate_secrets.py.
    encryption_key: str = ""
    encryption_keys: str = ""

    # --- LiveKit (Phase 2+) ---
    livekit_url: str = ""
    livekit_api_key: str = ""
    livekit_api_secret: str = ""

    # Shared secret the agent worker uses to fetch runtime config (service-to-service).
    internal_api_token: str = DEFAULT_INTERNAL_TOKEN

    # OpenAI key for the post-call intelligence runner (Phase 5). Falls back to a
    # tenant's connected OpenAI key when this is empty.
    openai_api_key: str = ""
    post_call_model: str = "gpt-4o-mini"

    # --- Security: rate limiting & abuse controls (Phase 9) ---
    # In-process limiter (single worker). Swapped for Redis at scale (Phase 10).
    auth_rate_per_minute: int = 10            # login attempts per IP per minute
    signup_rate_per_hour: int = 20            # signups per IP per hour
    login_max_failures: int = 5               # consecutive failures before lockout
    login_lockout_seconds: int = 300          # lockout duration after max failures
    account_action_rate_per_minute: int = 30  # per-account write actions (dial/topup/start)
    max_concurrent_calls_per_account: int = 20  # 0 = unlimited
    daily_call_cap_per_account: int = 1000      # rolling 24h cap; 0 = unlimited
    dialable_country_codes: str = ""          # comma-separated E.164 prefixes (e.g. "91"); empty = all

    @property
    def dialable_country_list(self) -> list[str]:
        return [c.strip() for c in self.dialable_country_codes.split(",") if c.strip()]

    # --- Privacy / data retention (Phase 9). 0 = keep forever / disabled. ---
    recording_retention_days: int = 0    # delete call recordings older than N days
    transcript_retention_days: int = 0   # delete transcript segments older than N days
    pii_redact_after_days: int = 0       # mask to_/from_number on calls older than N days
    retention_sweep_minutes: int = 60    # how often the retention sweeper runs

    @property
    def retention_enabled(self) -> bool:
        return bool(
            self.recording_retention_days
            or self.transcript_retention_days
            or self.pii_redact_after_days
        )

    # --- Billing / metering (Phase 6) ---
    # 1 credit = 1 billable minute of AI calling. cents_per_minute is the blended
    # rate used for the dollar cost shown per call. min_balance_credits gates dialing.
    credits_per_minute: int = 1
    cents_per_minute: int = 8
    min_balance_credits: int = 1

    # --- Payments (Razorpay, Phase 10) ---
    # Set these to accept real top-up payments. Empty = payments disabled (and the
    # dev-simulated top-up is only allowed OUTSIDE production). Webhook secret is used
    # to verify the signature on Razorpay's payment.captured callback.
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: str = ""
    # Credits granted per 1 unit of currency paid (e.g. 1 credit per ₹1). Tune to price.
    credits_per_currency_unit: int = 1

    @property
    def payments_configured(self) -> bool:
        return bool(self.razorpay_key_id and self.razorpay_key_secret)

    # --- Vobiz SIP trunk (Phase 3+) ---
    vobiz_sip_host: str = ""
    vobiz_sip_username: str = ""
    vobiz_sip_password: str = ""
    vobiz_outbound_trunk_id: str = ""  # Vobiz's own trunk id (their portal/CDRs)

    # LiveKit-side SIP outbound trunk id (lk_ST_...), created once from the Vobiz
    # creds by `python -m app.provision_trunk`. The dialer uses this to place calls.
    livekit_outbound_trunk_id: str = ""

    # Public base URL LiveKit Cloud posts webhooks to (e.g. an ngrok tunnel in dev).
    # Empty in local dev — the worker reports call state via internal endpoints.
    public_base_url: str = ""

    # Default destination country for outbound SIP (E.164 region hint).
    default_destination_country: str = "IN"

    # --- Object storage / recordings (Phase 3+) ---
    # S3-compatible (AWS S3, Cloudflare R2, MinIO, …). Egress uploads call audio here.
    s3_endpoint_url: str = ""
    s3_region: str = "auto"
    s3_bucket: str = ""
    s3_access_key: str = ""
    s3_secret_key: str = ""
    # Public base for constructing playback URLs (e.g. an R2 public bucket / CDN URL).
    # If empty, the dev playback URL is derived from the endpoint + bucket.
    s3_public_base_url: str = ""

    @property
    def recording_configured(self) -> bool:
        return bool(self.s3_bucket and self.s3_access_key and self.s3_secret_key)

    @property
    def kms_configured(self) -> bool:
        return bool(self.kms_key_id)

    @property
    def dialer_inprocess(self) -> bool:
        """True when the API process should run the in-process dialer loop."""
        return self.dialer_backend.strip().lower() != "arq"

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def sqlalchemy_url(self) -> str:
        """Normalize a plain ``postgresql://`` URL to the psycopg v3 driver."""
        url = self.database_url
        if url.startswith("postgresql://"):
            return url.replace("postgresql://", "postgresql+psycopg://", 1)
        return url

    @property
    def is_sqlite(self) -> bool:
        return self.sqlalchemy_url.startswith("sqlite")

    @property
    def tenant_sqlalchemy_url(self) -> str:
        """The non-owner tenant connection, or the main URL when unset."""
        url = self.tenant_database_url
        if not url:
            return self.sqlalchemy_url
        if url.startswith("postgresql://"):
            return url.replace("postgresql://", "postgresql+psycopg://", 1)
        return url

    @property
    def has_tenant_engine(self) -> bool:
        """True when a distinct, RLS-enforced tenant connection is configured."""
        return bool(self.tenant_database_url) and not self.is_sqlite

    @property
    def is_production(self) -> bool:
        return self.environment.strip().lower() == "production"

    @property
    def encryption_key_list(self) -> list[str]:
        """Active key first, older keys after — for MultiFernet decrypt fallback."""
        raw = self.encryption_keys or self.encryption_key
        return [k.strip() for k in raw.split(",") if k.strip()]

    def validate_production(self) -> list[str]:
        """Misconfigurations that must block a production boot. Empty list == OK.

        Only enforced when ``environment == production`` so local/dev keep their
        convenient defaults (derived encryption key, permissive CORS, etc.).
        """
        if not self.is_production:
            return []
        problems: list[str] = []
        if self.jwt_secret == DEFAULT_JWT_SECRET or len(self.jwt_secret) < 32:
            problems.append("JWT_SECRET must be a unique value of at least 32 characters")
        if not self.encryption_key_list:
            problems.append("ENCRYPTION_KEYS (or ENCRYPTION_KEY) must be set")
        if self.internal_api_token == DEFAULT_INTERNAL_TOKEN or len(self.internal_api_token) < 16:
            problems.append("INTERNAL_API_TOKEN must be a unique value of at least 16 characters")
        if any(("localhost" in o or "127.0.0.1" in o) for o in self.cors_origins_list):
            problems.append("CORS_ORIGINS must not include localhost/127.0.0.1 in production")
        return problems


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
