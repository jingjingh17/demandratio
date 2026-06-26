import { z } from "zod";

const envSchema = z.object({
  TURSO_DATABASE_URL: z.string().optional(),
  TURSO_AUTH_TOKEN: z.string().optional(),
  DEEPSEEK_API_KEY: z.string().optional(),
  DEEPSEEK_BASE_URL: z.string().default("https://api.deepseek.com"),
  DEEPSEEK_MODEL_FAST: z.string().default("deepseek-v4-flash"),
  DEEPSEEK_MODEL_PRO: z.string().default("deepseek-v4-pro"),
  REDDIT_CLIENT_ID: z.string().optional(),
  REDDIT_CLIENT_SECRET: z.string().optional(),
  REDDIT_USER_AGENT: z.string().default("DemandRadar/0.1"),
  GITHUB_TOKEN: z.string().optional(),
  APP_PASSWORD: z.string().optional(),
  DEMO_DATA_ENABLED: z
    .enum(["true", "false", "1", "0"])
    .default("false")
    .transform((value) => value === "true" || value === "1"),
  CRON_SECRET: z.string().optional(),
  INGEST_REDDIT_SUBREDDITS: z.string().default("SaaS,Entrepreneur,smallbusiness,freelance,webdev"),
  INGEST_HN_QUERIES: z.string().default("pricing,pain point,alternative,feature request"),
  INGEST_GITHUB_QUERIES: z.string().default("pricing alternative,label:enhancement,feature request"),
  RAW_CONTENT_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
});

export type AppEnv = z.infer<typeof envSchema>;

export function getEnv(): AppEnv {
  return envSchema.parse(process.env);
}

export function hasDatabaseEnv(env = getEnv()) {
  return Boolean(env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN);
}

export function splitList(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}
