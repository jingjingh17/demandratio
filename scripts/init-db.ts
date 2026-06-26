import { getDbClient } from "@/lib/db/client";
import { ensureDatabase } from "@/lib/db/migrations";

async function main() {
  const client = getDbClient();
  await ensureDatabase(client);
  console.log("Demand Radar database is ready.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
