# Phino AI backend API — FastAPI on uv.
# Build from the repo root:  docker build -t phino-api ./server
FROM ghcr.io/astral-sh/uv:python3.13-bookworm-slim

WORKDIR /app

# uv: byte-compile for faster cold starts, copy (not symlink) into the image layer.
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1

# Install dependencies first for better layer caching (only re-runs when deps change).
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-install-project --extra observability

# App code + Alembic migrations.
COPY . .

ENV PATH="/app/.venv/bin:$PATH"

# Run as a non-root user (defense-in-depth).
RUN useradd -m -u 10001 appuser && chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

# Migrations + seed run on startup (lifespan -> init_db). Set WEB_CONCURRENCY to scale
# workers; keep it at 1 if you rely on the in-process dialer (use DIALER_BACKEND=arq
# + dedicated workers to run multiple API replicas).
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
