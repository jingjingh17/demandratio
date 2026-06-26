import { NextResponse } from "next/server";
import { DemandRepository } from "@/lib/db/repository";
import { getEnv, hasDatabaseEnv } from "@/lib/env";
import { runPipeline } from "@/lib/pipeline/run";

export async function GET(request: Request) {
  const env = getEnv();
  if (env.CRON_SECRET) {
    const authorization = request.headers.get("authorization");
    if (authorization !== `Bearer ${env.CRON_SECRET}`) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
  }

  if (!hasDatabaseEnv(env)) {
    return NextResponse.json({ ok: false, error: "Database is not configured" }, { status: 400 });
  }

  const repository = await DemandRepository.create();
  const schedulerEnabled = (await repository.getSetting("scheduler_enabled")) === "true";
  if (!schedulerEnabled) {
    return NextResponse.json({ ok: true, skipped: true, reason: "scheduler_disabled" });
  }

  const summary = await runPipeline({ limitPerSource: 40 });
  return NextResponse.json({ ok: true, skipped: false, summary });
}
