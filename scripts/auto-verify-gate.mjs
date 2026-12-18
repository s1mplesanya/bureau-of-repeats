import { readFile } from "node:fs/promises";
import { evaluate as evaluateRule } from "./classify.mjs";
import { PROMPT_VERSION } from "./prompts.mjs";

const DEFAULT_LABELS = new URL("../research/github-labels.json", import.meta.url);
const DEFAULT_HOLDOUT_EVAL = new URL("../research/evals/latest-holdout.json", import.meta.url);

/**
 * Enforces holdout safety gate for AUTO_VERIFY=1:
 * Requires >= 100 independently reviewed holdout candidates AND >= 95% precision.
 * - For AI mode: verifies latest-holdout.json for matching config + prompt_version + threshold.
 * - For legacy rule mode: verifies evaluate() on research/github-labels.json.
 */
export async function checkAutoVerifyGate({
  mode = "rule",
  configName = null,
  verifyThreshold = 0.85,
  promptVersion = PROMPT_VERSION,
  labelsFile = DEFAULT_LABELS,
  holdoutEvalFile = DEFAULT_HOLDOUT_EVAL,
} = {}) {
  if (mode === "rule") {
    const labels = JSON.parse(await readFile(labelsFile, "utf8"));
    const score = evaluateRule(labels);
    const passed = score.reviewed >= 100 && score.predicted > 0 && score.precision >= 0.95;
    return {
      passed,
      reason: passed
        ? `Rule baseline passed holdout gate (${score.reviewed} reviewed, precision ${(score.precision * 100).toFixed(1)}%)`
        : `Rule baseline has not passed holdout gate (reviewed=${score.reviewed}/100, precision=${score.precision ?? "n/a"})`,
      score,
    };
  }

  let report;
  try {
    report = JSON.parse(await readFile(holdoutEvalFile, "utf8"));
  } catch {
    return {
      passed: false,
      reason: "Missing holdout eval report (research/evals/latest-holdout.json). Run holdout eval first.",
    };
  }

  if (report.split !== "holdout" || (report.evaluated_count ?? 0) < 100) {
    return {
      passed: false,
      reason: `Holdout eval requires >= 100 reviewed holdout candidates (found ${report.evaluated_count ?? 0}).`,
    };
  }
  if (report.prompt_version !== promptVersion) {
    return {
      passed: false,
      reason: `Holdout eval prompt_version (${report.prompt_version}) does not match active prompt (${promptVersion}).`,
    };
  }

  const entry = (report.results ?? []).find((r) => r.config === configName);
  if (!entry) {
    return {
      passed: false,
      reason: `Active config "${configName}" was not found in holdout eval report.`,
    };
  }

  const sweep = entry.metrics?.threshold_sweep ?? [];
  const eligiblePoint = sweep.find((t) => Math.abs(t.threshold - verifyThreshold) < 1e-6)
    ?? sweep.filter((t) => t.threshold <= verifyThreshold).at(-1);

  const passed = Boolean(
    eligiblePoint
    && eligiblePoint.auto_verified > 0
    && eligiblePoint.auto_verified_precision !== null
    && eligiblePoint.auto_verified_precision >= 0.95,
  );

  return {
    passed,
    reason: passed
      ? `AI config "${configName}" passed holdout gate at threshold ${verifyThreshold} (${report.evaluated_count} reviewed, precision ${(eligiblePoint.auto_verified_precision * 100).toFixed(1)}%)`
      : `AI config "${configName}" failed holdout >=95% precision gate at threshold ${verifyThreshold} (precision=${eligiblePoint?.auto_verified_precision ?? "n/a"})`,
    eligiblePoint,
  };
}
