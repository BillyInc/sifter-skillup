# ============================================
# Sifter LevelUp — Backend Configuration
# Extended: device sessions, Starknet, Airtable,
#           offline sync, feed, social rewards
# ============================================
import logging
import os
from dotenv import load_dotenv

load_dotenv()



def dev_codes_enabled(debug: bool, allow_insecure: bool, flag: bool) -> bool:
    """The "000000" / devCode bypass needs every switch on, never DEBUG alone."""
    return bool(debug and allow_insecure and flag)


MIN_JWT_SECRET_LENGTH = 32
MIN_JWT_SECRET_DISTINCT_CHARS = 10
_DEFAULT_JWT_SECRET = "change-me-in-production"
# Values that ship in the repo, its docs or its public CI files. A secret that
# contains any of them is public knowledge however long it is.
_PLACEHOLDER_MARKERS = (
    "generate-a-strong", "change-me", "changeme", "ci-test-secret", "secret-must-be",
    "min_32", "min-32", "your-", "your_", "example", "placeholder",
)


def _weak_jwt_secret_reason(secret: str) -> str | None:
    """Why ``secret`` cannot sign production tokens, or None when it can."""
    if not secret:
        return "it is missing"
    if secret == _DEFAULT_JWT_SECRET:
        return "it is the default value"
    if len(secret) < MIN_JWT_SECRET_LENGTH:
        return f"it is shorter than {MIN_JWT_SECRET_LENGTH} characters"
    lowered = secret.lower()
    for marker in _PLACEHOLDER_MARKERS:
        if marker in lowered:
            return "it looks like a placeholder or a value published in the repository"
    if len(set(secret)) < MIN_JWT_SECRET_DISTINCT_CHARS:
        return f"it has fewer than {MIN_JWT_SECRET_DISTINCT_CHARS} distinct characters"
    return None


def check_jwt_secret(secret: str, debug: bool) -> None:
    """Refuse to run a production process that signs tokens with a guessable key.

    This runs when ``config`` is imported, so it applies to EVERY process that
    imports it: the API (main), the Celery worker and beat (celery_worker.py and
    workers/celery_worker.py), the database/auth helpers, scheduled jobs and
    scripts. Each of them needs the same JWT_SECRET (32+ random characters, not
    a placeholder) in its environment when DEBUG is off, or it exits at startup.
    Generate one with: python -c "import secrets;print(secrets.token_urlsafe(48))"
    """
    if debug:
        return
    reason = _weak_jwt_secret_reason(secret)
    if reason:
        message = (
            f"JWT_SECRET is not acceptable: {reason}. It must be a random value of at least "
            f"{MIN_JWT_SECRET_LENGTH} characters when DEBUG is false, set in every process "
            "that imports config (the API, the Celery worker and beat, scheduled jobs and "
            "scripts). Generate one with: python -c \"import secrets;print(secrets.token_urlsafe(48))\". "
            "Refusing to start."
        )
        # Loud, and visible even if the process manager hides the traceback.
        logging.getLogger("config").critical(message)
        raise RuntimeError(message)


class Settings:
    APP_NAME: str = "Sifter LevelUp API"
    APP_VERSION: str = "2.0.0"
    DEBUG: bool = os.getenv("DEBUG", "false").lower() == "true"

    # Dev codes return the verification code in the API response and accept
    # "000000" for any address. That is a full authentication bypass, so it
    # needs THREE independent opt-ins: DEBUG, ALLOW_INSECURE_DEV_CODES and the
    # EMAIL_VERIFICATION_DEV_CODES flag. DEBUG alone (which several deployed dev
    # servers run with) no longer enables it.
    ALLOW_INSECURE_DEV_CODES: bool = os.getenv("ALLOW_INSECURE_DEV_CODES", "false").lower() == "true"
    EMAIL_VERIFICATION_DEV_CODES: bool = dev_codes_enabled(
        DEBUG,
        ALLOW_INSECURE_DEV_CODES,
        os.getenv("EMAIL_VERIFICATION_DEV_CODES", "true").lower() == "true",
    )

    # ── Email delivery (Resend) ──────────────────────────────
    RESEND_API_KEY: str = os.getenv("RESEND_API_KEY", "")
    # Must be a domain verified in Resend, or the API rejects every send.
    # The verified domain is the SUBdomain hello.levelup.com.ng, not the root:
    # the root MX is reserved for a future mailbox provider and its SPF belongs
    # to WhoGoHost. See "Resend sender" in DEPLOY-SETUP.md.
    EMAIL_FROM: str = os.getenv(
        "EMAIL_FROM", "LevelUp <noreply@hello.levelup.com.ng>"
    )
    EMAIL_CODE_TTL_MINUTES: int = int(os.getenv("EMAIL_CODE_TTL_MINUTES", "15"))
    EMAIL_CODE_MAX_ATTEMPTS: int = int(os.getenv("EMAIL_CODE_MAX_ATTEMPTS", "5"))
    # Production uses the durable hashed Supabase table. Local development
    # keeps Redis so the existing dev-code/test workflow remains fast.
    EMAIL_CODE_STORAGE: str = os.getenv(
        "EMAIL_CODE_STORAGE", "redis" if DEBUG else "database"
    ).lower()

    # ── Supabase ─────────────────────────────────────────────
    SUPABASE_URL: str = os.getenv("SUPABASE_URL", "")
    SUPABASE_ANON_KEY: str = os.getenv("SUPABASE_ANON_KEY", "")
    SUPABASE_SERVICE_KEY: str = os.getenv("SUPABASE_SERVICE_KEY", "")
    SUPABASE_SCHEMA: str = "skillup_dev"

    # ── JWT ──────────────────────────────────────────────────
    JWT_SECRET: str = os.getenv("JWT_SECRET", "change-me-in-production")
    JWT_ALGORITHM: str = "HS256"
    # Long-lived: 90 days. App never asks user to log in again.
    # Revoked only on device violation or explicit sign-out.
    JWT_EXPIRE_HOURS: int = 24 * 90

    # ── Authentication abuse limits (in-memory, per worker process) ──
    AUTH_RATE_LIMIT_ENABLED: bool = os.getenv("AUTH_RATE_LIMIT_ENABLED", "true").lower() == "true"
    # Per-IP limits are applied only when the real client address is known.
    # Behind a reverse proxy every request arrives from loopback, so counting
    # that "address" would let one abuser lock everybody out. Set this to true
    # only when the proxy overwrites X-Forwarded-For.
    TRUST_PROXY_HEADERS: bool = os.getenv("TRUST_PROXY_HEADERS", "false").lower() == "true"
    # How many reverse proxies you run in front of the API. The client address is
    # taken that many places from the RIGHT of X-Forwarded-For (each proxy appends
    # the address it saw); entries further left are client-supplied and ignored.
    TRUSTED_PROXY_HOPS: int = max(1, int(os.getenv("TRUSTED_PROXY_HOPS", "1")))

    # ── Privy (Starknet embedded wallet auth) ────────────────
    PRIVY_APP_ID: str = os.getenv("PRIVY_APP_ID", "")
    PRIVY_APP_SECRET: str = os.getenv("PRIVY_APP_SECRET", "")
    PRIVY_VERIFICATION_KEY: str = os.getenv("PRIVY_VERIFICATION_KEY", "")

    # ── Telegram ─────────────────────────────────────────────
    TELEGRAM_BOT_TOKEN: str = os.getenv("TELEGRAM_BOT_TOKEN", "")

    # ── Blockchain ───────────────────────────────────────────
    BASE_RPC_URL: str = os.getenv("BASE_RPC_URL", "https://mainnet.base.org")
    BASE_CHAIN_ID: int = 8453

    # Starknet — RPC endpoint pool (round-robined for load)
    STARKNET_SEPOLIA_RPCS: list = [
        rpc.strip()
        for rpc in os.getenv(
            "STARKNET_SEPOLIA_RPCS",
            "https://starknet-sepolia.public.blastapi.io,"
            "https://free-rpc.nethermind.io/sepolia-juno"
        ).split(",")
        if rpc.strip()
    ]
    STARKNET_MAINNET_RPCS: list = [
        rpc.strip()
        for rpc in os.getenv(
            "STARKNET_MAINNET_RPCS",
            "https://starknet-mainnet.public.blastapi.io,"
            "https://free-rpc.nethermind.io/mainnet-juno"
        ).split(",")
        if rpc.strip()
    ]

    # ── Redis ─────────────────────────────────────────────────
    REDIS_URL: str = os.getenv("REDIS_URL", "redis://localhost:6379/0")
    CELERY_BROKER_URL: str = os.getenv("CELERY_BROKER_URL", "redis://localhost:6379/0")
    CELERY_RESULT_BACKEND: str = os.getenv("CELERY_RESULT_BACKEND", "redis://localhost:6379/0")

    # ── CORS ──────────────────────────────────────────────────
    _DEFAULT_ALLOWED_ORIGINS = [
        os.getenv("WEB_DASHBOARD_URL", "http://localhost:3000"),
        "https://t.me",
        "https://web.telegram.org",
        # The self-hosted origins. These were missing entirely: the only
        # non-localhost entry was WEB_DASHBOARD_URL, still pointing at the
        # decommissioned Netlify site, so every browser request from
        # dev.levelup.com.ng failed CORS preflight with a 400 and no
        # access-control-allow-origin. curl never noticed — it does not enforce
        # CORS — which is why the API looked healthy while the app could not
        # reach it at all.
        "https://levelup.com.ng",
        "https://www.levelup.com.ng",
        "https://dev.levelup.com.ng",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8081",
        "http://127.0.0.1:8081",
        "http://localhost:8082",
        "http://127.0.0.1:8082",
        "http://localhost:19006",
        "http://127.0.0.1:19006",
    ]
    _EXTRA_ALLOWED_ORIGINS = [
        origin.strip()
        for origin in os.getenv("ALLOWED_ORIGINS", "").split(",")
        if origin.strip()
    ]
    ALLOWED_ORIGINS: list = list(dict.fromkeys(_DEFAULT_ALLOWED_ORIGINS + _EXTRA_ALLOWED_ORIGINS))

    # ── Portfolio OAuth credentials ───────────────────────────
    GITHUB_CLIENT_ID: str     = os.getenv("GITHUB_CLIENT_ID", "")
    GITHUB_CLIENT_SECRET: str = os.getenv("GITHUB_CLIENT_SECRET", "")
    GITHUB_REDIRECT_URI: str  = os.getenv("GITHUB_REDIRECT_URI", "http://localhost:8000/api/github/callback")

    LINKEDIN_CLIENT_ID: str     = os.getenv("LINKEDIN_CLIENT_ID", "")
    LINKEDIN_CLIENT_SECRET: str = os.getenv("LINKEDIN_CLIENT_SECRET", "")

    TWITTER_CLIENT_ID: str     = os.getenv("TWITTER_CLIENT_ID", "")
    TWITTER_CLIENT_SECRET: str = os.getenv("TWITTER_CLIENT_SECRET", "")

    INSTAGRAM_CLIENT_ID: str     = os.getenv("INSTAGRAM_CLIENT_ID", "")
    INSTAGRAM_CLIENT_SECRET: str = os.getenv("INSTAGRAM_CLIENT_SECRET", "")
    FACEBOOK_APP_ID: str         = os.getenv("FACEBOOK_APP_ID", "")
    FACEBOOK_APP_SECRET: str     = os.getenv("FACEBOOK_APP_SECRET", "")

    MEDIUM_CLIENT_ID: str     = os.getenv("MEDIUM_CLIENT_ID", "")
    MEDIUM_CLIENT_SECRET: str = os.getenv("MEDIUM_CLIENT_SECRET", "")

    REDDIT_CLIENT_ID: str     = os.getenv("REDDIT_CLIENT_ID", "")
    REDDIT_CLIENT_SECRET: str = os.getenv("REDDIT_CLIENT_SECRET", "")

    BEHANCE_CLIENT_ID: str     = os.getenv("BEHANCE_CLIENT_ID", "")
    BEHANCE_CLIENT_SECRET: str = os.getenv("BEHANCE_CLIENT_SECRET", "")

    DRIBBBLE_CLIENT_ID: str     = os.getenv("DRIBBBLE_CLIENT_ID", "")
    DRIBBBLE_CLIENT_SECRET: str = os.getenv("DRIBBBLE_CLIENT_SECRET", "")

    GOOGLE_CLIENT_ID: str     = os.getenv("GOOGLE_CLIENT_ID", "")
    GOOGLE_CLIENT_SECRET: str = os.getenv("GOOGLE_CLIENT_SECRET", "")

    VIMEO_CLIENT_ID: str     = os.getenv("VIMEO_CLIENT_ID", "")
    VIMEO_CLIENT_SECRET: str = os.getenv("VIMEO_CLIENT_SECRET", "")

    API_BASE_URL: str = os.getenv("API_BASE_URL", "https://api.sifter.app")

    # ── Encryption (for OAuth token storage) ─────────────────
    ENCRYPTION_KEY: str = os.getenv("ENCRYPTION_KEY", "")

    # ── AI ────────────────────────────────────────────────────
    # NEVER expose in client. All AI calls go through this server.
    ANTHROPIC_API_KEY: str = os.getenv("ANTHROPIC_API_KEY", "")

    # ── Airtable CMS ─────────────────────────────────────────
    # Content editors manage lesson metadata, track descriptions,
    # lab configs here. Synced to Supabase on schedule.
    AIRTABLE_API_KEY: str    = os.getenv("AIRTABLE_API_KEY", "")
    AIRTABLE_BASE_ID: str    = os.getenv("AIRTABLE_BASE_ID", "")
    # Comma-separated table names to sync
    AIRTABLE_TABLES: list    = [
        t.strip()
        for t in os.getenv("AIRTABLE_TABLES", "Tracks,Labs,LessonMetadata,FieldDescriptions").split(",")
        if t.strip()
    ]
    AIRTABLE_SYNC_INTERVAL_MINUTES: int = int(os.getenv("AIRTABLE_SYNC_INTERVAL_MINUTES", "30"))
    # Scheduled hard delete of self-deleted accounts. Dry run unless explicitly enabled.
    # Keyed-hash secret for account-deletion cooldown rows (email and device id are
    # stored only as HMAC hashes). Set it in production; it falls back to JWT_SECRET.
    ACCOUNT_DELETION_HASH_SECRET: str = os.getenv("ACCOUNT_DELETION_HASH_SECRET", "")
    ACCOUNT_HARD_DELETE_ENABLED: bool = os.getenv("ACCOUNT_HARD_DELETE_ENABLED", "false").strip().lower() in ("1", "true", "yes")
    ACCOUNT_HARD_DELETE_RETENTION_DAYS: int = int(os.getenv("ACCOUNT_HARD_DELETE_RETENTION_DAYS", "30"))
    ACCOUNT_HARD_DELETE_BATCH_SIZE: int = int(os.getenv("ACCOUNT_HARD_DELETE_BATCH_SIZE", "100"))

    # ── Push Notifications (FCM) ──────────────────────────────
    FCM_SERVER_KEY: str = os.getenv("FCM_SERVER_KEY", "")

    # ── Device / Session enforcement ─────────────────────────
    # How many minutes of inactivity before a device session expires
    DEVICE_SESSION_TTL_MINUTES: int = int(os.getenv("DEVICE_SESSION_TTL_MINUTES", "43200"))  # 30 days
    # Whether to enforce single-device (set False for dev)
    # Local development databases may not have the active_sessions migration
    # applied yet. Do not let that infrastructure concern block the built-in
    # dev signup accounts; production (DEBUG=false) keeps enforcement on.
    SINGLE_DEVICE_ENFORCEMENT: bool = (
        os.getenv("SINGLE_DEVICE_ENFORCEMENT", "true").lower() == "true"
        and not DEBUG
    )

    # ── Points System ────────────────────────────────────────
    WELCOME_BONUS: int         = 1000
    LEVEL_COMPLETE_XP: int     = 100
    PERFECT_LEVEL_BONUS: int   = 250
    # Replaying an already-completed level pays this, at most once per level
    # per day (see services/offline_sync._handle_complete_level). Historically
    # a flat 50 was paid on EVERY replay with no cap and no dedup key, which
    # was the unbounded XP exploit; the amount is unchanged, the frequency is
    # what is now bounded.
    LEVEL_REPLAY_XP: int       = 50
    STREAK_BONUS: list         = [100, 200, 300, 500, 750, 1000, 1500]
    # Daily streaks are paused until the training platform is ready. While off,
    # opening the app or signing in on following days pays nothing and changes no
    # streak; stored streaks, points and badges stay as they are. The app side is
    # EXPO_PUBLIC_LEARNING_GAME_ENABLED: turn both on together.
    # Streak bonuses are points, so they are paid only when POINTS_ENABLED is on too.
    STREAKS_ENABLED: bool = os.getenv("STREAKS_ENABLED", "false").strip().lower() in ("1", "true", "yes")

    # All points are paused until the training platform is ready (services/points.py).
    # While off, every award is 0 and new accounts start at 0; levels, lessons,
    # shares, referrals and offline items are still accepted and stored.
    POINTS_ENABLED: bool = os.getenv("POINTS_ENABLED", "false").strip().lower() in ("1", "true", "yes")

    # ── Withdrawal limits ─────────────────────────────────────
    MIN_WITHDRAWAL: int            = 5000
    MAX_WITHDRAWAL_MONTHLY: int    = 50000
    MAX_WITHDRAWAL_VERIFIED: int   = 200000

    # ── Track gates ───────────────────────────────────────────
    QUANT_DEV_PYTHON_GATE_CHAPTERS: int = 5

    # ── Institution/admin access gate ─────────────────────────
    # Comma-separated owner-issued codes that allow educators, tutorial centres,
    # and institutions to enter admin mode before the full verification pipeline.
    WEB_DASHBOARD_URL: str = os.getenv("WEB_DASHBOARD_URL", "http://localhost:3000")
    # The built-in developer code is enabled ONLY by DEBUG or by the explicit
    # DEVELOPER_ACCESS_ENABLED flag. It used to be inferred from a hostname
    # prefix (https://dev.), which meant any publicly reachable dev deployment
    # accepted a well-known code that grants admin-mode entry. A dev server that
    # still needs it must now say so: DEVELOPER_ACCESS_ENABLED=true.
    DEVELOPER_ACCESS_ENABLED: bool = DEBUG or os.getenv(
        "DEVELOPER_ACCESS_ENABLED", ""
    ).strip().lower() in {"1", "true", "yes"}
    _ENV_EDUCATOR_ACCESS_CODES = [
        code.strip().upper()
        for code in os.getenv("EDUCATOR_ACCESS_CODES", "").split(",")
        if code.strip()
    ]
    EDUCATOR_ACCESS_CODES: list = _ENV_EDUCATOR_ACCESS_CODES or (
        ["LEVELUP-EDU-DEV"] if DEVELOPER_ACCESS_ENABLED else []
    )

settings = Settings()
check_jwt_secret(settings.JWT_SECRET, settings.DEBUG)
