# Demand Radar

Demand Radar is a demand-discovery workspace for indie developers. It collects raw clues from expandable sources, extracts structured pain signals with DeepSeek, preserves provenance, clusters repeated needs, and ranks product opportunities.

## Quick Start

```bash
npm install
cp .env.example .env.local
npm run dev
```

The dashboard works with demo data when credentials are missing. To run the real pipeline:

```bash
npm run db:init
npm run pipeline:run
```

Demo data is disabled by default. Set `DEMO_DATA_ENABLED=true` only when you want sample data for UI review.

Set `APP_PASSWORD` before deployment. The dashboard is locked behind this fixed password and stores only a signed httpOnly session cookie in the browser.

## Scheduled Ingestion

The app exposes `GET /api/cron`. It runs the ingestion pipeline only when the dashboard switch "定时采集" is enabled.

Recommended free setup:

1. Deploy the app to Vercel.
2. Keep Turso as the online database.
3. Add `CRON_SECRET` to deployment environment variables.
4. Use GitHub Actions scheduled workflow to call:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://your-domain.vercel.app/api/cron
```

The dashboard button stores `scheduler_enabled` in the `app_settings` table. If the switch is off, `/api/cron` returns `skipped: true`.

This repo includes `.github/workflows/demand-radar-cron.yml`. Add these GitHub repository secrets:

- `DEMAND_RADAR_CRON_URL`: `https://your-domain.vercel.app/api/cron`
- `CRON_SECRET`: same value as the Vercel `CRON_SECRET` environment variable

## Ingestion Config

The dashboard includes a "采集配置" panel for:

- Reddit subreddits
- Hacker News keywords
- GitHub Issues search queries
- per-source fetch limit

Values are stored in `app_settings` and used by both manual ingestion and `/api/cron`. Environment variables remain the fallback defaults before a config is saved.

## Core Design

- Source adapters: Reddit, Hacker News, and GitHub Issues/Search.
- Storage: Turso/libSQL with raw clues, extracted signals, clusters, opportunities, and LLM run logs.
- LLM: DeepSeek JSON extraction, with rule-based fallback when no API key exists.
- UI: Next.js dashboard with opportunity ranking, evidence trail, source health, and cost visibility.

## Compliance Notes

Raw platform content is treated as evidence, not permanent product copy. Configure `RAW_CONTENT_RETENTION_DAYS` and keep raw user content deletable. Long-term records should rely on links, hashes, short excerpts, and structured signals.
