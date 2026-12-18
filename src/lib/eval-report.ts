import holdoutRaw from "../../research/evals/latest-holdout.json" with { type: "json" };

export type EvalThresholdPoint = {
  threshold: number;
  auto_verified: number;
  auto_verified_precision: number | null;
  auto_verified_coverage: number | null;
  human_review_count: number;
  human_review_rate: number | null;
  meets_95_gate: boolean;
};

export type EvalConfigSummary = {
  config: string;
  kind: string;
  use_prefilter: boolean;
  precision: number | null;
  recall: number | null;
  f1: number | null;
  accuracy: number | null;
  wrong_category: number;
  prefilter_rate: number | null;
  prefilter_count: number;
  llm_calls: number;
  escalated_count: number;
  p50_ms: number;
  p95_ms: number;
  cost_per_1000: number;
  monthly_200_day: number;
  threshold_sweep: EvalThresholdPoint[];
};

export type HoldoutBenchmarkSummary = {
  created_at: string;
  split: string;
  evaluated_count: number;
  prompt_version: string;
  prefilter_version: string;
  configs: EvalConfigSummary[];
  production: EvalConfigSummary;
  baseline: EvalConfigSummary;
  cascade: EvalConfigSummary | null;
  productionAt80: EvalThresholdPoint | null;
  cascadeAt75: EvalThresholdPoint | null;
};

type RawReport = typeof holdoutRaw;

export function parseHoldoutReport(report: RawReport): HoldoutBenchmarkSummary {
  const configs: EvalConfigSummary[] = report.results.map((r) => ({
    config: r.config,
    kind: r.kind,
    use_prefilter: r.use_prefilter,
    precision: r.metrics.strict.precision,
    recall: r.metrics.strict.recall,
    f1: r.metrics.strict.f1,
    accuracy: r.metrics.strict.accuracy,
    wrong_category: r.metrics.strict.wrong_category,
    prefilter_rate: r.metrics.prefilter.rejected_rate,
    prefilter_count: r.metrics.prefilter.rejected_count,
    llm_calls: r.metrics.prefilter.llm_calls,
    escalated_count: r.metrics.prefilter.escalated_count,
    p50_ms: r.metrics.latency_ms.overall_p50,
    p95_ms: r.metrics.latency_ms.overall_p95,
    cost_per_1000: r.metrics.cost.per_1000_repos_usd,
    monthly_200_day: r.metrics.cost.monthly_at_200_per_day_usd,
    threshold_sweep: r.metrics.threshold_sweep,
  }));

  const baseline = configs.find((c) => c.config === "rule-v1") ?? configs[0];
  const production = configs.find((c) => c.config === "openai:gpt-6-luna@low") ?? configs[configs.length - 1];
  const cascade = configs.find((c) => c.config.startsWith("cascade:")) ?? null;

  const findThr = (cfg: EvalConfigSummary | null, thr: number) =>
    cfg?.threshold_sweep.find((t) => Math.abs(t.threshold - thr) < 1e-6) ?? null;

  return {
    created_at: report.created_at,
    split: report.split,
    evaluated_count: report.evaluated_count,
    prompt_version: report.prompt_version,
    prefilter_version: report.prefilter_version,
    configs,
    production,
    baseline,
    cascade,
    productionAt80: findThr(production, 0.8),
    cascadeAt75: findThr(cascade, 0.75),
  };
}

export const holdoutBenchmark: HoldoutBenchmarkSummary = parseHoldoutReport(holdoutRaw);

export function formatPct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${(value * 100).toFixed(digits)}%`;
}
