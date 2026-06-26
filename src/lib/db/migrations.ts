import type { Client } from "@libsql/client";

const statements = [
  `CREATE TABLE IF NOT EXISTS fetch_runs (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    status TEXT NOT NULL,
    fetched_count INTEGER NOT NULL DEFAULT 0,
    inserted_count INTEGER NOT NULL DEFAULT 0,
    started_at TEXT NOT NULL,
    finished_at TEXT,
    error TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS raw_posts (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    external_id TEXT NOT NULL,
    url TEXT NOT NULL,
    title TEXT NOT NULL,
    author_hash TEXT,
    content_text TEXT NOT NULL,
    content_excerpt TEXT NOT NULL,
    content_hash TEXT NOT NULL UNIQUE,
    score INTEGER NOT NULL DEFAULT 0,
    comment_count INTEGER NOT NULL DEFAULT 0,
    published_at TEXT NOT NULL,
    fetched_at TEXT NOT NULL,
    raw_json TEXT NOT NULL,
    retention_until TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new'
  )`,
  `CREATE INDEX IF NOT EXISTS idx_raw_posts_source_published ON raw_posts(source, published_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_raw_posts_status ON raw_posts(status)`,
  `CREATE TABLE IF NOT EXISTS signals (
    id TEXT PRIMARY KEY,
    raw_post_id TEXT NOT NULL,
    problem TEXT NOT NULL,
    audience TEXT NOT NULL,
    current_solution TEXT NOT NULL,
    pain_level INTEGER NOT NULL,
    urgency INTEGER NOT NULL,
    willingness_to_pay INTEGER NOT NULL,
    product_angle TEXT NOT NULL,
    evidence_json TEXT NOT NULL,
    tags_json TEXT NOT NULL,
    confidence REAL NOT NULL,
    model TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(raw_post_id) REFERENCES raw_posts(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_signals_raw_post ON signals(raw_post_id)`,
  `CREATE TABLE IF NOT EXISTS clusters (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    audience TEXT NOT NULL,
    tags_json TEXT NOT NULL,
    signal_count INTEGER NOT NULL,
    score REAL NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS opportunities (
    id TEXT PRIMARY KEY,
    cluster_id TEXT,
    title TEXT NOT NULL,
    audience TEXT NOT NULL,
    problem_summary TEXT NOT NULL,
    product_angle TEXT NOT NULL,
    mvp TEXT NOT NULL,
    score REAL NOT NULL,
    pain_score REAL NOT NULL,
    velocity_score REAL NOT NULL,
    wtp_score REAL NOT NULL,
    evidence_count INTEGER NOT NULL,
    source_mix_json TEXT NOT NULL,
    trend_json TEXT NOT NULL,
    tags_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY(cluster_id) REFERENCES clusters(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_opportunities_score ON opportunities(score DESC)`,
  `CREATE TABLE IF NOT EXISTS llm_runs (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    prompt_version TEXT NOT NULL,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    estimated_cost_usd REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL,
    error TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS source_configs (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    name TEXT NOT NULL,
    params_json TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
];

export async function ensureDatabase(client: Client) {
  for (const statement of statements) {
    await client.execute(statement);
  }
}
