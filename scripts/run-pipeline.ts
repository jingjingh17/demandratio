import { runPipeline } from "@/lib/pipeline/run";

async function main() {
  const summary = await runPipeline();
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
