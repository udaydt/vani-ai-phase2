# Local infrastructure

Local stand-ins for the managed services Phino AI uses in production.

| Service | Local (docker-compose) | Production |
|---|---|---|
| Postgres | `localhost:5432` (phino/phino) | Managed Postgres (HA) |
| Redis | `localhost:6379` | Managed Redis |
| Object storage | MinIO `localhost:9000` (console `:9001`) | AWS S3 / Cloudflare R2 |

## Usage

> Requires Docker Desktop. It is **not** installed on the current dev machine —
> until it is, run the API against the default SQLite DB, or point
> `DATABASE_URL` / `REDIS_URL` at managed dev instances.

```bash
docker compose up -d        # from repo root
docker compose ps           # check health
docker compose down         # stop (add -v to wipe volumes)
```

Then set in `server/.env`:

```
DATABASE_URL=postgresql://phino:phino@localhost:5432/phino
REDIS_URL=redis://localhost:6379/0
S3_ENDPOINT_URL=http://localhost:9000
S3_BUCKET=phino-recordings
S3_ACCESS_KEY=minioadmin
S3_SECRET_KEY=minioadmin
```

MinIO console: http://localhost:9001 (minioadmin / minioadmin).

## Production note

This compose file is for **local dev only**. Production infra is provisioned via
Terraform in Phase 10 (see `docs/implementation-roadmap.md`).
