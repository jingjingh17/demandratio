import { createClient, type Client } from "@libsql/client";
import { getEnv } from "@/lib/env";

let cachedClient: Client | null = null;

export function getDbClient() {
  if (cachedClient) {
    return cachedClient;
  }

  const env = getEnv();
  if (!env.TURSO_DATABASE_URL || !env.TURSO_AUTH_TOKEN) {
    throw new Error("Missing TURSO_DATABASE_URL or TURSO_AUTH_TOKEN.");
  }

  cachedClient = createClient({
    url: env.TURSO_DATABASE_URL,
    authToken: env.TURSO_AUTH_TOKEN,
  });

  return cachedClient;
}
