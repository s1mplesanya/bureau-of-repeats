import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { propose as rulePropose, version as ruleVersion } from "./classify.mjs";
import { PREFILTER_VERSION, prefilter } from "./prefilter.mjs";
import { CATEGORIES, PROMPT_VERSION } from "./prompts.mjs";
import { classifyCandidate } from "./llm-classifier.mjs";

const DEFAULT_DATASET = new URL("../research/github-labels.json", import.meta.url);
const DEFAULT_CACHE = new URL("../research/.eval-cache.json", import.meta.url);
const DEFAULT_OUT_DIR = new URL("../research/evals/", import.meta.url);
const THRESHOLDS = [0.5, 0.6, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95];
const LABELS_4 = [...CATEGORIES, "rejected"];

export function parseModelSpec(token) {
  const [providerAndModel, modifier] = token.split("@");
  const colonIdx = providerAndModel.indexOf(":");
  if (colonIdx === -1) throw new Error(`Invalid model spec "${token}". Expected provider:model[@effort|budget].`);
  const provider = providerAndModel.slice(0, colonIdx);
  const model = providerAndModel.slice(colonIdx + 1);
  if (!["openai", "gemini"].includes(provider) || !model) {
    throw new Error(`Unsupported provider or empty model in "${token}".`);
  }
  const spec = { provider, model };
  if (modifier !== undefined && modifier !== "") {
    if (provider === "openai") {
      spec.reasoningEffort = modifier;
    } else if (provider === "gemini") {
      if (/^(?:minimal|low|medium|high)$/i.test(modifier)) {
        spec.thinkingLevel = modifier.toLowerCase();
      } else {
        spec.thinkingBudget = Number.parseInt(modifier.replace(/^tb/i, ""), 10);
      }
    }
  }
  return spec;
}

/**
 * Parses config identifiers such as:
 * - "rule-v1"
 * - "prefilter+rule-v1"
 * - "openai:gpt-6-luna" (with Stage 1 prefilter)
 * - "openai:gpt-6-luna@low"
 * - "raw:openai:gpt-6-luna@none" (without Stage 1 prefilter, for A/B comparison)
 * - "gemini:gemini-2.5-flash-lite@0"
 * - "cascade:openai:gpt-6-luna@low->openai:gpt-6.1-terra@low"
 */
export function parseConfigSpec(name, { cascadeThreshold = 0.85 } = {}) {
  const clean = name.trim();
  if (clean === "rule-v1") {
    return { name: clean, kind: "rule", usePrefilter: false };
  }
  if (clean === "prefilter+rule-v1") {
    return { name: clean, kind: "rule", usePrefilter: true };
  }
  if (clean.startsWith("cascade:")) {
    const body = clean.slice("cascade:".length);
    const parts = body.split("->");
    if (parts.length !== 2) throw new Error(`Invalid cascade config "${clean}". Use cascade:primary->fallback`);
    const primary = parseModelSpec(parts[0]);
    const fallback = parseModelSpec(parts[1]);
    return {
      name: clean,
      kind: "llm",
      usePrefilter: true,
      ...primary,
      fallback,
      cascadeThreshold,
    };
  }
  const isRaw = clean.startsWith("raw:");
  const spec = parseModelSpec(isRaw ? clean.slice(4) : clean);
  return {
    name: clean,
    kind: "llm",
    usePrefilter: !isRaw,
    ...spec,
    fallback: null,
    cascadeThreshold,
  };
}

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function safeDiv(num, den) {
  return den > 0 ? Number((num / den).toFixed(4)) : null;
}

function f1Score(precision, recall) {
  if (precision === null || recall === null || precision + recall === 0) return null;
  return Number(((2 * precision * recall) / (precision + recall)).toFixed(4));
}

/**
 * Computes full evaluation metrics for one configuration over labeled records.
 * Strict positive definition: predicted verified WITH exact category match.
 */
export function computeMetrics(evaluations, { thresholds = THRESHOLDS } = {}) {
  const n = evaluations.length;
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  let wrongCategory = 0;

  let binTp = 0;
  let binFp = 0;
  let binFn = 0;
  let binTn = 0;

  const perCategory = Object.fromEntries(
    CATEGORIES.map((c) => [c, { tp: 0, fp: 0, fn: 0, support: 0 }]),
  );
  const confusion = Object.fromEntries(
    LABELS_4.map((actual) => [actual, Object.fromEntries(LABELS_4.map((pred) => [pred, 0]))]),
  );

  let prefilteredCount = 0;
  let prefilterFalseRejections = 0;
  let llmCalls = 0;
  let escalatedCount = 0;
  let totalCostUsd = 0;
  const allLatencies = [];
  const llmLatencies = [];
  const errors = [];

  for (const item of evaluations) {
    const gtStatus = item.ground_truth.status;
    const gtCat = gtStatus === "verified" ? item.ground_truth.category : null;
    const predStatus = item.prediction.status;
    const predCat = predStatus === "verified" ? item.prediction.category : null;

    const gtLabel = gtStatus === "verified" ? gtCat : "rejected";
    const predLabel = predStatus === "verified" ? predCat : "rejected";
    if (confusion[gtLabel] && Object.hasOwn(confusion[gtLabel], predLabel)) {
      confusion[gtLabel][predLabel]++;
    }

    if (gtStatus === "verified" && gtCat && perCategory[gtCat]) perCategory[gtCat].support++;

    // Binary verified vs rejected
    if (predStatus === "verified" && gtStatus === "verified") binTp++;
    else if (predStatus === "verified" && gtStatus === "rejected") binFp++;
    else if (predStatus === "rejected" && gtStatus === "verified") binFn++;
    else binTn++;

    // Strict verified + exact category match
    if (predStatus === "verified") {
      if (gtStatus === "verified" && predCat === gtCat) {
        tp++;
      } else {
        fp++;
        if (gtStatus === "verified" && predCat !== gtCat) {
          wrongCategory++;
          fn++;
        }
        errors.push({
          type: gtStatus === "verified" ? "wrong_category" : "false_positive",
          github_id: item.github_id,
          full_name: item.full_name,
          ground_truth: gtLabel,
          predicted: predLabel,
          confidence: item.prediction.confidence,
          stage: item.prediction.stage,
          evidence: item.prediction.evidence,
          review_reason: item.ground_truth.reason ?? "",
        });
      }
    } else if (gtStatus === "verified") {
      fn++;
      errors.push({
        type: "false_negative",
        github_id: item.github_id,
        full_name: item.full_name,
        ground_truth: gtLabel,
        predicted: "rejected",
        confidence: item.prediction.confidence,
        stage: item.prediction.stage,
        evidence: item.prediction.evidence,
        review_reason: item.ground_truth.reason ?? "",
      });
    } else {
      tn++;
    }

    for (const cat of CATEGORIES) {
      const actualIs = gtStatus === "verified" && gtCat === cat;
      const predIs = predStatus === "verified" && predCat === cat;
      if (actualIs && predIs) perCategory[cat].tp++;
      else if (!actualIs && predIs) perCategory[cat].fp++;
      else if (actualIs && !predIs) perCategory[cat].fn++;
    }

    if (item.prediction.stage === "prefilter") {
      prefilteredCount++;
      if (gtStatus === "verified") prefilterFalseRejections++;
    } else if (item.prediction.stage === "llm" || item.prediction.stage === "llm_cascade") {
      llmCalls++;
      llmLatencies.push(item.prediction.latency_ms ?? 0);
      if (item.prediction.escalated) escalatedCount++;
    }
    allLatencies.push(item.prediction.latency_ms ?? 0);
    totalCostUsd += item.prediction.cost_usd ?? 0;
  }

  const precision = safeDiv(tp, tp + fp);
  const recall = safeDiv(tp, tp + fn);
  const f1 = f1Score(precision, recall);
  const exactMatches = evaluations.filter((item) => {
    const gtL = item.ground_truth.status === "verified" ? item.ground_truth.category : "rejected";
    const prL = item.prediction.status === "verified" ? item.prediction.category : "rejected";
    return gtL === prL;
  }).length;
  const accuracy = safeDiv(exactMatches, n);

  const binaryPrecision = safeDiv(binTp, binTp + binFp);
  const binaryRecall = safeDiv(binTp, binTp + binFn);
  const binaryF1 = f1Score(binaryPrecision, binaryRecall);

  const categoryMetrics = {};
  for (const cat of CATEGORIES) {
    const c = perCategory[cat];
    const p = safeDiv(c.tp, c.tp + c.fp);
    const r = safeDiv(c.tp, c.tp + c.fn);
    categoryMetrics[cat] = {
      support: c.support,
      tp: c.tp,
      fp: c.fp,
      fn: c.fn,
      precision: p,
      recall: r,
      f1: f1Score(p, r),
    };
  }

  const totalTrueVerified = evaluations.filter((e) => e.ground_truth.status === "verified").length;
  const thresholdSweep = thresholds.map((threshold) => {
    let autoVer = 0;
    let autoVerCorrect = 0;
    let autoRej = 0;
    let autoRejCorrect = 0;
    let humanQueue = 0;

    for (const item of evaluations) {
      const pred = item.prediction;
      const gt = item.ground_truth;
      const isPrefilter = pred.stage === "prefilter";
      if (isPrefilter || (pred.status === "rejected" && pred.confidence >= threshold)) {
        autoRej++;
        if (gt.status === "rejected") autoRejCorrect++;
      } else if (pred.status === "verified" && pred.confidence >= threshold) {
        autoVer++;
        if (gt.status === "verified" && pred.category === gt.category) autoVerCorrect++;
      } else {
        humanQueue++;
      }
    }
    const autoVerPrecision = safeDiv(autoVerCorrect, autoVer);
    const autoVerCoverage = safeDiv(autoVerCorrect, totalTrueVerified);
    const autoRejPrecision = safeDiv(autoRejCorrect, autoRej);
    const humanQueueRate = safeDiv(humanQueue, n);
    return {
      threshold,
      auto_verified: autoVer,
      auto_verified_precision: autoVerPrecision,
      auto_verified_coverage: autoVerCoverage,
      auto_rejected: autoRej,
      auto_rejected_precision: autoRejPrecision,
      human_review_count: humanQueue,
      human_review_rate: humanQueueRate,
      meets_95_gate: Boolean(autoVer > 0 && autoVerPrecision !== null && autoVerPrecision >= 0.95),
    };
  });

  const qualifying = thresholdSweep.filter((row) => row.meets_95_gate);
  const recommendedThreshold = qualifying.length
    ? qualifying.reduce((best, cur) => ((cur.auto_verified_coverage ?? 0) > (best.auto_verified_coverage ?? 0) ? cur : best))
    : null;

  const costPer1000 = n > 0 ? Number(((totalCostUsd / n) * 1000).toFixed(4)) : 0;

  return {
    evaluated: n,
    strict: { tp, fp, fn, tn, wrong_category: wrongCategory, precision, recall, f1, accuracy },
    binary: { tp: binTp, fp: binFp, fn: binFn, tn: binTn, precision: binaryPrecision, recall: binaryRecall, f1: binaryF1 },
    per_category: categoryMetrics,
    confusion_matrix: confusion,
    prefilter: {
      rejected_count: prefilteredCount,
      rejected_rate: safeDiv(prefilteredCount, n),
      false_rejections: prefilterFalseRejections,
      llm_calls: llmCalls,
      escalated_count: escalatedCount,
    },
    latency_ms: {
      overall_p50: percentile(allLatencies, 50),
      overall_p95: percentile(allLatencies, 95),
      overall_mean: n ? Math.round(allLatencies.reduce((a, b) => a + b, 0) / n) : 0,
      llm_p50: percentile(llmLatencies, 50),
      llm_p95: percentile(llmLatencies, 95),
    },
    cost: {
      total_usd: Number(totalCostUsd.toFixed(6)),
      per_1000_repos_usd: costPer1000,
      monthly_at_100_per_day_usd: Number(((costPer1000 / 1000) * 100 * 30).toFixed(4)),
      monthly_at_200_per_day_usd: Number(((costPer1000 / 1000) * 200 * 30).toFixed(4)),
      monthly_at_500_per_day_usd: Number(((costPer1000 / 1000) * 500 * 30).toFixed(4)),
    },
    threshold_sweep: thresholdSweep,
    recommended_threshold: recommendedThreshold,
    errors,
  };
}

async function runRuleConfig(row, { usePrefilter }) {
  const start = performance.now();
  if (usePrefilter) {
    const pf = prefilter(row);
    if (!pf.pass) {
      return {
        status: "rejected",
        category: null,
        confidence: 1.0,
        evidence: [pf.evidence],
        stage: "prefilter",
        model_id: PREFILTER_VERSION,
        escalated: false,
        cost_usd: 0,
        latency_ms: Math.max(0, Math.round(performance.now() - start)),
      };
    }
  }
  const cat = rulePropose(row);
  return {
    status: cat ? "verified" : "rejected",
    category: cat,
    confidence: cat ? 1.0 : 0.0,
    evidence: [cat ? `Matched deterministic rule ${ruleVersion}` : `Abstained (did not meet deterministic rule ${ruleVersion})`],
    stage: "rule",
    model_id: ruleVersion,
    escalated: false,
    cost_usd: 0,
    latency_ms: Math.max(0, Math.round(performance.now() - start)),
  };
}

export async function evaluateConfig(rows, config, deps = {}) {
  const concurrency = config.kind === "rule" ? 1 : Math.max(1, deps.concurrency ?? 4);
  const results = new Array(rows.length);
  let cursor = 0;

  async function worker() {
    while (cursor < rows.length) {
      const i = cursor++;
      const row = rows[i];
      const prediction = config.kind === "rule"
        ? await runRuleConfig(row, config)
        : await classifyCandidate(row, { ...config, cache: deps.cache }, deps);
      results[i] = {
        github_id: row.github_id,
        full_name: row.full_name,
        ground_truth: row.review,
        prediction,
      };
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, rows.length)) }, () => worker()));
  return {
    config: config.name,
    kind: config.kind,
    use_prefilter: config.usePrefilter,
    prompt_version: config.kind === "llm" ? PROMPT_VERSION : ruleVersion,
    metrics: computeMetrics(results),
  };
}

function pct(v) {
  return v === null || v === undefined ? "—" : `${(v * 100).toFixed(1)}%`;
}

export function renderMarkdownReport(report) {
  const lines = [
    `# Eval Report — ${report.split.toUpperCase()} (${report.created_at})`,
    "",
    `- **Dataset split:** \`${report.split}\` (${report.evaluated_count} reviewed / ${report.split_total} total in split)`,
    `- **Prompt version:** \`${report.prompt_version}\` | **Prefilter:** \`${report.prefilter_version}\``,
    "",
    "## Summary Comparison",
    "",
    "| Config | Precision | Recall | F1 | Accuracy | Prefilter Drop | p50 / p95 ms | $/1k repos | 95% Gate Threshold |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---|",
  ];

  for (const r of report.results) {
    const m = r.metrics;
    const rec = m.recommended_threshold
      ? `>= ${m.recommended_threshold.threshold} (cov ${pct(m.recommended_threshold.auto_verified_coverage)}, queue ${pct(m.recommended_threshold.human_review_rate)})`
      : "not met";
    lines.push(
      `| \`${r.config}\` | ${pct(m.strict.precision)} | ${pct(m.strict.recall)} | ${pct(m.strict.f1)} | ${pct(m.strict.accuracy)} | ${pct(m.prefilter.rejected_rate)} (FN=${m.prefilter.false_rejections}) | ${m.latency_ms.overall_p50} / ${m.latency_ms.overall_p95} | $${m.cost.per_1000_repos_usd.toFixed(4)} | ${rec} |`,
    );
  }

  for (const r of report.results) {
    const m = r.metrics;
    lines.push("", `## Config: \`${r.config}\``, "");
    lines.push(`- **Strict verified+category:** TP=${m.strict.tp}, FP=${m.strict.fp}, FN=${m.strict.fn}, TN=${m.strict.tn}, wrong_category=${m.strict.wrong_category}`);
    lines.push(`- **Cost:** total $${m.cost.total_usd.toFixed(5)} | $${m.cost.per_1000_repos_usd.toFixed(4)} / 1 000 repos | est. monthly: $${m.cost.monthly_at_100_per_day_usd.toFixed(2)} (100/day), $${m.cost.monthly_at_200_per_day_usd.toFixed(2)} (200/day)`);
    lines.push(`- **Prefilter:** dropped ${m.prefilter.rejected_count}/${m.evaluated} (${pct(m.prefilter.rejected_rate)}), false rejections=${m.prefilter.false_rejections}, LLM calls=${m.prefilter.llm_calls}, escalated=${m.prefilter.escalated_count}`);

    lines.push("", "### Per-Category Metrics", "", "| Category | Support | Precision | Recall | F1 |", "|---|---:|---:|---:|---:|");
    for (const cat of CATEGORIES) {
      const c = m.per_category[cat];
      lines.push(`| ${cat} | ${c.support} | ${pct(c.precision)} | ${pct(c.recall)} | ${pct(c.f1)} |`);
    }

    lines.push("", "### Confusion Matrix (rows = ground truth, cols = predicted)", "", "| Actual \\ Pred | habit | expense | todo | rejected |", "|---|---:|---:|---:|---:|");
    for (const actual of LABELS_4) {
      const row = m.confusion_matrix[actual];
      lines.push(`| ${actual} | ${row.habit} | ${row.expense} | ${row.todo} | ${row.rejected} |`);
    }

    lines.push("", "### Confidence Threshold Sweep", "", "| Threshold | Auto-Verified | Auto-Ver Precision | Verified Coverage | Human Review Queue | >= 95% Gate |", "|---:|---:|---:|---:|---:|---|");
    for (const t of m.threshold_sweep) {
      lines.push(`| ${t.threshold.toFixed(2)} | ${t.auto_verified} | ${pct(t.auto_verified_precision)} | ${pct(t.auto_verified_coverage)} | ${t.human_review_count} (${pct(t.human_review_rate)}) | ${t.meets_95_gate ? "PASS" : "no"} |`);
    }

    if (m.errors.length) {
      lines.push("", `### Top Errors (${Math.min(10, m.errors.length)} of ${m.errors.length})`, "");
      for (const err of m.errors.slice(0, 10)) {
        lines.push(`- **${err.type}** \`${err.full_name}\`: gt=\`${err.ground_truth}\` vs pred=\`${err.predicted}\` (conf=${err.confidence}, stage=${err.stage}) — ${err.evidence?.[0] ?? ""}`);
      }
    }
  }

  return lines.join("\n") + "\n";
}

export function parseEvalArgs(argv = process.argv.slice(2)) {
  const options = {
    split: "training",
    allowHoldout: false,
    configs: ["rule-v1", "prefilter+rule-v1"],
    cascadeThreshold: 0.85,
    concurrency: 4,
    useCache: true,
    dataset: DEFAULT_DATASET,
    cacheFile: DEFAULT_CACHE,
    outDir: DEFAULT_OUT_DIR,
    save: true,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--split" && argv[i + 1]) options.split = argv[++i];
    else if (arg === "--allow-holdout") options.allowHoldout = true;
    else if (arg === "--configs" && argv[i + 1]) options.configs = argv[++i].split(",").map((s) => s.trim()).filter(Boolean);
    else if (arg === "--cascade-threshold" && argv[i + 1]) options.cascadeThreshold = Number(argv[++i]);
    else if (arg === "--concurrency" && argv[i + 1]) options.concurrency = Math.max(1, Number.parseInt(argv[++i], 10));
    else if (arg === "--no-cache") options.useCache = false;
    else if (arg === "--no-save") options.save = false;
    else if (arg === "--dataset" && argv[i + 1]) options.dataset = argv[++i];
    else if (arg === "--help" || arg === "-h") options.help = true;
  }
  return options;
}

async function loadCache(cacheFile) {
  try {
    return JSON.parse(await readFile(cacheFile, "utf8"));
  } catch {
    return {};
  }
}

async function saveJsonAtomic(filePath, data) {
  const str = filePath instanceof URL ? fileURLToPath(filePath) : String(filePath);
  const tmp = `${str}.tmp.${process.pid}`;
  await writeFile(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
  await rename(tmp, str);
}

async function main() {
  const options = parseEvalArgs();
  if (options.help) {
    console.log(`Usage: npm run eval -- [options]
  --split training|holdout        Dataset split (default: training)
  --allow-holdout                 Explicit confirmation required to run on holdout
  --configs <list>                Comma-separated configs, e.g.:
                                  rule-v1,prefilter+rule-v1,openai:gpt-6-luna@low,gemini:gemini-2.5-flash-lite@0
                                  Prefix with raw: to disable Stage 1 prefilter (e.g. raw:openai:gpt-6-luna@low)
                                  Use cascade:A->B for 2-model cascade
  --cascade-threshold <0..1>      Escalate primary -> fallback below this confidence (default: 0.85)
  --concurrency <N>               Concurrent LLM calls (default: 4)
  --no-cache                      Bypass local eval response cache
  --no-save                       Print results without writing research/evals reports`);
    return;
  }

  if (!["training", "holdout"].includes(options.split)) {
    throw new Error(`Invalid --split "${options.split}". Expected training or holdout.`);
  }
  if (options.split === "holdout" && !options.allowHoldout) {
    console.error("Blocked: holdout split is strictly isolated until final evaluation.");
    console.error("Tune prompts and models on --split training first.");
    console.error("When ready for the final unbiased holdout benchmark, re-run with --split holdout --allow-holdout.");
    process.exitCode = 1;
    return;
  }

  const allRecords = JSON.parse(await readFile(options.dataset, "utf8"));
  const splitRows = allRecords.filter((r) => r.split === options.split);
  const reviewedRows = splitRows.filter((r) => r.review && r.review.status);

  if (reviewedRows.length === 0) {
    console.error(`No reviewed rows found in split="${options.split}" (${splitRows.length} total). Run \`npm run label\` first.`);
    process.exitCode = 1;
    return;
  }
  if (options.split === "holdout" && reviewedRows.length < 100) {
    console.warn(`Warning: holdout has only ${reviewedRows.length}/100 reviewed rows. AUTO_VERIFY requires >= 100 reviewed holdout rows.`);
  }

  const parsedConfigs = options.configs.map((name) => parseConfigSpec(name, { cascadeThreshold: options.cascadeThreshold }));
  const cache = options.useCache ? await loadCache(options.cacheFile) : null;

  const results = [];
  for (const cfg of parsedConfigs) {
    console.log(`Evaluating [${cfg.name}] on ${reviewedRows.length} ${options.split} repos...`);
    const res = await evaluateConfig(reviewedRows, cfg, { cache, concurrency: options.concurrency });
    results.push(res);
    if (cache) await saveJsonAtomic(options.cacheFile, cache);
    const m = res.metrics;
    console.log(
      `  -> P=${pct(m.strict.precision)} R=${pct(m.strict.recall)} F1=${pct(m.strict.f1)} | prefilter=${pct(m.prefilter.rejected_rate)} (FN=${m.prefilter.false_rejections}) | p50=${m.latency_ms.overall_p50}ms | $/1k=$${m.cost.per_1000_repos_usd.toFixed(4)}`,
    );
  }

  const report = {
    created_at: new Date().toISOString(),
    split: options.split,
    split_total: splitRows.length,
    evaluated_count: reviewedRows.length,
    prompt_version: PROMPT_VERSION,
    prefilter_version: PREFILTER_VERSION,
    results,
  };

  const md = renderMarkdownReport(report);

  if (options.save) {
    await mkdir(options.outDir, { recursive: true });
    const stamp = report.created_at.replace(/[:.]/g, "-").slice(0, 19);
    const jsonUrl = new URL(`${stamp}-${options.split}.json`, options.outDir);
    const mdUrl = new URL(`${stamp}-${options.split}.md`, options.outDir);
    const latestJsonUrl = new URL(`latest-${options.split}.json`, options.outDir);
    const latestMdUrl = new URL(`latest-${options.split}.md`, options.outDir);
    await saveJsonAtomic(jsonUrl, report);
    await writeFile(mdUrl, md, "utf8");
    await saveJsonAtomic(latestJsonUrl, report);
    await writeFile(latestMdUrl, md, "utf8");
    console.log(`\nSaved reports:\n  - research/evals/${stamp}-${options.split}.md\n  - research/evals/${stamp}-${options.split}.json`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
