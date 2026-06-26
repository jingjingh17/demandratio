"use server";

import { hasDatabaseEnv } from "@/lib/env";
import { DemandRepository } from "@/lib/db/repository";
import { clearAuthCookie, setAuthCookie, verifyPassword } from "@/lib/auth";
import { runPipeline } from "@/lib/pipeline/run";
import type { DashboardData } from "@/lib/types";

export async function loginAction(password: string) {
  const ok = await verifyPassword(password);
  if (!ok) {
    return {
      ok: false,
      message: "密码不正确。",
    };
  }

  await setAuthCookie();
  return {
    ok: true,
    message: "已登录。",
  };
}

export async function logoutAction() {
  await clearAuthCookie();
  return {
    ok: true,
    message: "已退出。",
  };
}

export async function runPipelineAction() {
  if (!hasDatabaseEnv()) {
    return {
      ok: false,
      message: "尚未配置 Turso。请复制 .env.example 为 .env.local，并填写数据库变量。",
    };
  }

  try {
    const summary = await runPipeline({ limitPerSource: 40 });
    return {
      ok: true,
      message: `已抓取 ${summary.fetched} 条，新增 ${summary.inserted} 条，抽取 ${summary.signals} 个需求信号。`,
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function setSchedulerEnabledAction(enabled: boolean) {
  if (!hasDatabaseEnv()) {
    return {
      ok: false,
      message: "尚未配置 Turso，无法保存定时采集开关。",
    };
  }

  try {
    const repository = await DemandRepository.create();
    await repository.setSetting("scheduler_enabled", enabled ? "true" : "false");
    return {
      ok: true,
      message: enabled ? "已开启定时采集。" : "已关闭定时采集。",
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function saveIngestConfigAction(config: DashboardData["ingestConfig"]) {
  if (!hasDatabaseEnv()) {
    return {
      ok: false,
      message: "尚未配置 Turso，无法保存采集配置。",
      config,
    };
  }

  try {
    const repository = await DemandRepository.create();
    const savedConfig = await repository.setIngestConfig(config);
    return {
      ok: true,
      message: "采集配置已保存。",
      config: savedConfig,
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : String(error),
      config,
    };
  }
}
