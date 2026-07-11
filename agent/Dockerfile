# Phino AI voice worker — LiveKit Agents on uv.
# Build:  docker build -t phino-agent ./agent
FROM ghcr.io/astral-sh/uv:python3.13-bookworm-slim

WORKDIR /app

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1

COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-install-project

COPY . .

ENV PATH="/app/.venv/bin:$PATH"

# Pre-download the Silero VAD model into the image so cold starts don't fetch it.
RUN python -m app.worker download-files || true

RUN useradd -m -u 10001 appuser && chown -R appuser:appuser /app
USER appuser

# The worker connects out to LiveKit Cloud + the backend; it exposes no ports.
CMD ["python", "-m", "app.worker", "start"]
