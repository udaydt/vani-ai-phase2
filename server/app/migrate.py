"""Run Alembic migrations programmatically (used on app startup)."""
from pathlib import Path

from alembic import command
from alembic.config import Config


def _config() -> Config:
    root = Path(__file__).resolve().parents[1]  # server/
    cfg = Config(str(root / "alembic.ini"))
    cfg.set_main_option("script_location", str(root / "alembic"))
    return cfg


def run_migrations() -> None:
    """Upgrade the database to the latest revision (creates tables on first run).

    The DB URL is resolved from app settings inside alembic/env.py.
    """
    command.upgrade(_config(), "head")
