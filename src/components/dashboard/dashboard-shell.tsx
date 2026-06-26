"use client";

import { useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  Archive,
  ArrowUpRight,
  Bot,
  Database,
  Flame,
  Gauge,
  GitBranch,
  Loader2,
  Play,
  Radar,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { DashboardData, Opportunity, SourceName } from "@/lib/types";

type DashboardShellProps = {
  initialData: DashboardData;
  logoutAction: () => Promise<{ ok: boolean; message: string }>;
  runPipelineAction: () => Promise<{ ok: boolean; message: string }>;
  saveIngestConfigAction: (config: DashboardData["ingestConfig"]) => Promise<{
    ok: boolean;
    message: string;
    config: DashboardData["ingestConfig"];
  }>;
  setSchedulerEnabledAction: (enabled: boolean) => Promise<{ ok: boolean; message: string }>;
};

const sourceLabels: Record<SourceName, string> = {
  reddit: "Reddit",
  hackernews: "Hacker News",
  github: "GitHub",
};

const sourceDisplayNames: Record<string, string> = {
  reddit: "Reddit",
  hackernews: "Hacker News",
  github: "GitHub",
};

function formatNumber(value: number) {
  return new Intl.NumberFormat("en", { maximumFractionDigits: 0 }).format(value);
}

function formatCost(value: number) {
  return new Intl.NumberFormat("en", { style: "currency", currency: "USD", maximumFractionDigits: 4 }).format(value);
}

function scoreTone(score: number) {
  if (score >= 85) {
    return "high";
  }
  if (score >= 70) {
    return "medium";
  }
  return "low";
}

export function DashboardShell({
  initialData,
  logoutAction,
  runPipelineAction,
  saveIngestConfigAction,
  setSchedulerEnabledAction,
}: DashboardShellProps) {
  const [data, setData] = useState(initialData);
  const [selectedId, setSelectedId] = useState(initialData.opportunities[0]?.id ?? "");
  const [query, setQuery] = useState("");
  const [source, setSource] = useState<"all" | SourceName>("all");
  const [isPending, startTransition] = useTransition();
  const [runMessage, setRunMessage] = useState<string | null>(null);
  const [schedulerMessage, setSchedulerMessage] = useState<string | null>(null);
  const [configMessage, setConfigMessage] = useState<string | null>(null);
  const [configDraft, setConfigDraft] = useState(() => ({
    redditSubreddits: initialData.ingestConfig.redditSubreddits.join("\n"),
    hnQueries: initialData.ingestConfig.hnQueries.join("\n"),
    githubQueries: initialData.ingestConfig.githubQueries.join("\n"),
    limitPerSource: String(initialData.ingestConfig.limitPerSource),
  }));
  const router = useRouter();

  useEffect(() => {
    setData(initialData);
    setSelectedId((current) => current || initialData.opportunities[0]?.id || "");
    setConfigDraft({
      redditSubreddits: initialData.ingestConfig.redditSubreddits.join("\n"),
      hnQueries: initialData.ingestConfig.hnQueries.join("\n"),
      githubQueries: initialData.ingestConfig.githubQueries.join("\n"),
      limitPerSource: String(initialData.ingestConfig.limitPerSource),
    });
  }, [initialData]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return data.opportunities.filter((opportunity) => {
      const sourceMatch = source === "all" || opportunity.sourceMix[source] > 0;
      const queryMatch =
        normalized.length === 0 ||
        [opportunity.title, opportunity.audience, opportunity.problemSummary, opportunity.productAngle, ...opportunity.tags]
          .join(" ")
          .toLowerCase()
          .includes(normalized);
      return sourceMatch && queryMatch;
    });
  }, [data.opportunities, query, source]);

  const selected = filtered.find((opportunity) => opportunity.id === selectedId) ?? filtered[0] ?? data.opportunities[0];

  function runIngest() {
    setRunMessage(null);
    startTransition(async () => {
      const result = await runPipelineAction();
      setRunMessage(result.message);
      if (result.ok) {
        router.refresh();
      }
    });
  }

  function toggleScheduler() {
    setSchedulerMessage(null);
    startTransition(async () => {
      const nextEnabled = !data.stats.schedulerEnabled;
      const result = await setSchedulerEnabledAction(nextEnabled);
      setSchedulerMessage(result.message);
      if (result.ok) {
        setData((current) => ({
          ...current,
          stats: {
            ...current.stats,
            schedulerEnabled: nextEnabled,
          },
        }));
        router.refresh();
      }
    });
  }

  function parseDraftList(value: string) {
    return value
      .split(/[\n,]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  function saveConfig() {
    setConfigMessage(null);
    startTransition(async () => {
      const result = await saveIngestConfigAction({
        redditSubreddits: parseDraftList(configDraft.redditSubreddits),
        hnQueries: parseDraftList(configDraft.hnQueries),
        githubQueries: parseDraftList(configDraft.githubQueries),
        limitPerSource: Number(configDraft.limitPerSource),
      });
      setConfigMessage(result.message);
      if (result.ok) {
        setData((current) => ({ ...current, ingestConfig: result.config }));
        router.refresh();
      }
    });
  }

  function logout() {
    startTransition(async () => {
      await logoutAction();
      router.refresh();
    });
  }

  return (
    <main className="app-shell">
      <aside className="sidebar" aria-label="需求雷达导航">
        <div className="brand">
          <div className="brand-mark">
            <Radar size={21} />
          </div>
          <div>
            <strong>需求雷达</strong>
            <span>证据实验室</span>
          </div>
        </div>

        <nav className="nav-stack">
          <Link className="nav-item active" href="/">
            <Gauge size={17} />
            雷达
          </Link>
          <a className="nav-item" href="#opportunities">
            <Sparkles size={17} />
            产品机会
          </a>
          <a className="nav-item" href="#evidence">
            <Archive size={17} />
            原始线索
          </a>
          <a className="nav-item" href="#pipeline">
            <GitBranch size={17} />
            处理管线
          </a>
        </nav>

        <section className="sidebar-section">
          <div className="section-label">数据来源</div>
          <div className="source-list">
            {data.sourceHealth.map((item) => (
              <button
                className={`source-pill ${source === item.source ? "selected" : ""}`}
                key={item.source}
                onClick={() => setSource(source === item.source ? "all" : item.source)}
                type="button"
              >
                <span>{sourceLabels[item.source]}</span>
                <strong>{item.signalCount}</strong>
              </button>
            ))}
          </div>
        </section>

        <section className="pipeline-card" id="pipeline">
          <div className="pipeline-title">
            <Bot size={18} />
            清洗管线
          </div>
          <ol>
            <li>采集原始线索</li>
            <li>去重与规则过滤</li>
            <li>DeepSeek 结构化抽取</li>
            <li>聚类与机会评分</li>
          </ol>
        </section>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <div>
            <h1>产品机会雷达</h1>
            <p>追踪真实抱怨，保留原始证据，并把可执行的独立产品方向排出优先级。</p>
          </div>
          <div className="topbar-actions">
            <div className="cost-chip">
              <span>DeepSeek 成本</span>
              <strong>{formatCost(data.stats.deepseekCostUsd)}</strong>
            </div>
            <button className="run-button" disabled={isPending} onClick={runIngest} type="button">
              {isPending ? <Loader2 className="spin" size={17} /> : <Play size={17} />}
              运行采集
            </button>
            <button className="logout-button" disabled={isPending} onClick={logout} type="button">
              退出
            </button>
          </div>
        </header>

        {runMessage ? <div className="run-message">{runMessage}</div> : null}
        {schedulerMessage ? <div className="run-message">{schedulerMessage}</div> : null}
        {configMessage ? <div className="run-message">{configMessage}</div> : null}

        <section className="kpi-grid" aria-label="需求雷达指标">
          <MetricCard icon={<Sparkles size={19} />} label="产品机会" value={formatNumber(data.stats.opportunityCount)} />
          <MetricCard icon={<Database size={19} />} label="原始线索" value={formatNumber(data.stats.rawClueCount)} />
          <MetricCard icon={<Flame size={19} />} label="需求信号" value={formatNumber(data.stats.signalCount)} />
          <MetricCard icon={<Activity size={19} />} label="平均评分" value={`${data.stats.avgScore || 0}`} />
        </section>

        <section className="scheduler-strip">
          <div>
            <strong>定时采集</strong>
            <span>{data.stats.schedulerEnabled ? "已开启：外部定时器触发时会自动运行采集管线。" : "已关闭：外部定时器触发时会跳过采集。"}</span>
          </div>
          <button className={data.stats.schedulerEnabled ? "toggle-button enabled" : "toggle-button"} onClick={toggleScheduler} type="button">
            {data.stats.schedulerEnabled ? "关闭定时" : "开启定时"}
          </button>
        </section>

        <section className="config-panel">
          <div className="panel-heading">
            <div>
              <h2>采集配置</h2>
              <p>每行一个值，也可以用英文逗号分隔。保存后手动采集和定时采集都会使用这里的配置。</p>
            </div>
            <label className="limit-input">
              <span>每平台数量</span>
              <input
                min="5"
                max="200"
                onChange={(event) => setConfigDraft((current) => ({ ...current, limitPerSource: event.target.value }))}
                type="number"
                value={configDraft.limitPerSource}
              />
            </label>
          </div>
          <div className="config-grid">
            <label>
              <span>Reddit 子版块</span>
              <textarea
                onChange={(event) => setConfigDraft((current) => ({ ...current, redditSubreddits: event.target.value }))}
                value={configDraft.redditSubreddits}
              />
            </label>
            <label>
              <span>Hacker News 关键词</span>
              <textarea
                onChange={(event) => setConfigDraft((current) => ({ ...current, hnQueries: event.target.value }))}
                value={configDraft.hnQueries}
              />
            </label>
            <label>
              <span>GitHub Issues 查询词</span>
              <textarea
                onChange={(event) => setConfigDraft((current) => ({ ...current, githubQueries: event.target.value }))}
                value={configDraft.githubQueries}
              />
            </label>
          </div>
          <div className="config-actions">
            <button className="secondary-button" disabled={isPending} onClick={saveConfig} type="button">
              保存采集配置
            </button>
          </div>
        </section>

        <section className="workspace-grid">
          <div className="radar-panel">
            <div className="panel-heading">
              <div>
                <h2>机会地图</h2>
                <p>横轴为痛点强度，纵轴为付费意愿，圆点大小代表证据数量。</p>
              </div>
              <span className={`status-dot ${data.stats.latestRunStatus}`}>{data.stats.latestRunStatus}</span>
            </div>
            <div className="chart-frame">
              <OpportunityMap opportunities={filtered} selectedId={selected?.id} />
            </div>
          </div>

          <div className="trend-panel">
            <div className="panel-heading">
              <div>
                <h2>当前趋势</h2>
                <p>当前机会的证据累积趋势。</p>
              </div>
            </div>
            <div className="mini-chart">
              <TrendSvg opportunity={selected} />
            </div>
          </div>
        </section>

        <section className="opportunity-section" id="opportunities">
          <div className="list-toolbar">
            <div>
              <h2>高潜机会</h2>
              <p>根据痛点、频率、增长速度、证据数量和付费意愿综合排序。</p>
            </div>
            <label className="search-box">
              <Search size={16} />
              <input
                aria-label="搜索产品机会"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索人群、标签、问题..."
                value={query}
              />
            </label>
          </div>

          <div className="opportunity-list">
            {filtered.length === 0 ? (
              <div className="empty-state list-empty">
                {data.stats.demoMode
                  ? "暂无测试机会。"
                  : "暂无产品机会。配置 .env.local 后运行采集，或临时设置 DEMO_DATA_ENABLED=true 查看示例界面。"}
              </div>
            ) : (
              filtered.map((opportunity) => (
              <button
                className={`opportunity-row ${selected?.id === opportunity.id ? "selected" : ""}`}
                key={opportunity.id}
                onClick={() => setSelectedId(opportunity.id)}
                type="button"
              >
                <div className="score-block" data-tone={scoreTone(opportunity.score)}>
                  <strong>{opportunity.score}</strong>
                  <span>评分</span>
                </div>
                <div className="opportunity-copy">
                  <div className="row-title">{opportunity.title}</div>
                  <p>{opportunity.problemSummary}</p>
                  <div className="tag-row">
                    {opportunity.tags.slice(0, 4).map((tag) => (
                      <span key={tag}>{tag}</span>
                    ))}
                  </div>
                </div>
                <div className="row-metrics">
                  <span>痛点 {opportunity.painScore}</span>
                  <span>付费 {opportunity.wtpScore}</span>
                  <span>{opportunity.evidenceCount} 条线索</span>
                </div>
              </button>
              ))
            )}
          </div>
        </section>
      </section>

      <aside className="detail-panel" id="evidence">
        {selected ? (
          <>
            <div className="detail-header">
              <span>当前机会</span>
              <strong>{selected.title}</strong>
            </div>

            <section className="detail-section">
              <div className="detail-label">目标人群</div>
              <p>{selected.audience}</p>
            </section>

            <section className="detail-section">
              <div className="detail-label">产品切入点</div>
              <p>{selected.productAngle}</p>
            </section>

            <section className="detail-section">
              <div className="detail-label">MVP 建议</div>
              <p>{selected.mvp}</p>
            </section>

            <div className="score-grid">
              <MiniScore label="痛点" value={selected.painScore} />
              <MiniScore label="速度" value={selected.velocityScore} />
              <MiniScore label="付费" value={selected.wtpScore} />
            </div>

            <section className="detail-section">
              <div className="detail-label">证据来源</div>
              <div className="provenance-list">
                {Object.entries(selected.sourceMix).map(([name, count]) => (
                  <div key={name}>
                    <span>{sourceDisplayNames[name] ?? name}</span>
                    <strong>{count} 条原始线索</strong>
                  </div>
                ))}
              </div>
            </section>

            <section className="detail-section">
              <div className="detail-label">最近抽取的证据</div>
              <div className="evidence-stack">
                {data.signals.slice(0, 4).map((signal) => (
                  <article key={signal.id}>
                    <div>
                      <ShieldCheck size={15} />
                      <strong>{signal.audience}</strong>
                    </div>
                    <p>{signal.evidence[0] ?? signal.problem}</p>
                  </article>
                ))}
              </div>
            </section>

            <a className="external-link" href="#opportunities">
              查看机会列表
              <ArrowUpRight size={16} />
            </a>
          </>
        ) : (
          <div className="empty-state">暂未选择机会。</div>
        )}
      </aside>
    </main>
  );
}

function OpportunityMap({ opportunities, selectedId }: { opportunities: Opportunity[]; selectedId?: string }) {
  const plot = { left: 38, top: 18, width: 248, height: 164 };
  const ticks = [0, 25, 50, 75, 100];

  function x(value: number) {
    return plot.left + (Math.min(100, Math.max(0, value)) / 100) * plot.width;
  }

  function y(value: number) {
    return plot.top + plot.height - (Math.min(100, Math.max(0, value)) / 100) * plot.height;
  }

  return (
    <svg aria-label="机会地图" className="native-chart" role="img" viewBox="0 0 320 220">
      <rect className="chart-bg" height="220" rx="8" width="320" x="0" y="0" />
      {ticks.map((tick) => (
        <g key={`grid-${tick}`}>
          <line className="chart-grid" x1={plot.left} x2={plot.left + plot.width} y1={y(tick)} y2={y(tick)} />
          <line className="chart-grid" x1={x(tick)} x2={x(tick)} y1={plot.top} y2={plot.top + plot.height} />
          <text className="chart-axis" textAnchor="end" x={plot.left - 8} y={y(tick) + 4}>
            {tick}
          </text>
          <text className="chart-axis" textAnchor="middle" x={x(tick)} y={plot.top + plot.height + 20}>
            {tick}
          </text>
        </g>
      ))}
      <line className="chart-axis-line" x1={plot.left} x2={plot.left} y1={plot.top} y2={plot.top + plot.height} />
      <line className="chart-axis-line" x1={plot.left} x2={plot.left + plot.width} y1={plot.top + plot.height} y2={plot.top + plot.height} />
      <text className="chart-label" x={plot.left} y="12">
        付费
      </text>
      <text className="chart-label" textAnchor="end" x={plot.left + plot.width} y="214">
        痛点
      </text>
      {opportunities.map((opportunity) => {
        const selected = opportunity.id === selectedId;
        const radius = Math.max(5, Math.min(14, 5 + opportunity.evidenceCount / 5));
        return (
          <g key={opportunity.id}>
            <circle
              aria-label={`${opportunity.title}，评分 ${opportunity.score}`}
              className={selected ? "chart-point selected" : "chart-point"}
              cx={x(opportunity.painScore)}
              cy={y(opportunity.wtpScore)}
              r={radius}
            />
          </g>
        );
      })}
    </svg>
  );
}

function TrendSvg({ opportunity }: { opportunity?: Opportunity }) {
  const plot = { left: 30, top: 16, width: 260, height: 162 };
  const trend = opportunity?.trend ?? [];
  const max = Math.max(1, ...trend.map((point) => point.count));
  const points = trend.map((point, index) => {
    const x = plot.left + (trend.length <= 1 ? 0 : (index / (trend.length - 1)) * plot.width);
    const y = plot.top + plot.height - (point.count / max) * plot.height;
    return { ...point, x, y };
  });
  const path = points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");

  return (
    <svg aria-label="当前趋势图" className="native-chart" role="img" viewBox="0 0 320 220">
      <rect className="chart-bg" height="220" rx="8" width="320" x="0" y="0" />
      {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
        const y = plot.top + plot.height - tick * plot.height;
        return <line className="chart-grid" key={tick} x1={plot.left} x2={plot.left + plot.width} y1={y} y2={y} />;
      })}
      <line className="chart-axis-line" x1={plot.left} x2={plot.left} y1={plot.top} y2={plot.top + plot.height} />
      <line className="chart-axis-line" x1={plot.left} x2={plot.left + plot.width} y1={plot.top + plot.height} y2={plot.top + plot.height} />
      <path className="trend-line" d={path} />
      {points.map((point) => (
        <g key={point.date}>
          <circle className="trend-dot" cx={point.x} cy={point.y} r="4" />
          <text className="chart-axis" textAnchor="middle" x={point.x} y={plot.top + plot.height + 20}>
            {point.date}
          </text>
        </g>
      ))}
    </svg>
  );
}

function MetricCard({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="metric-card">
      <span>{icon}</span>
      <div>
        <strong>{value}</strong>
        <p>{label}</p>
      </div>
    </div>
  );
}

function MiniScore({ label, value }: { label: string; value: number }) {
  return (
    <div className="mini-score">
      <span>{label}</span>
      <strong>{value}</strong>
      <div>
        <i style={{ width: `${Math.min(100, value)}%` }} />
      </div>
    </div>
  );
}
