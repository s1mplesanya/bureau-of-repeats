import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { computeMetrics, parseConfigSpec, renderMarkdownReport } from "./eval.mjs";
import { checkAutoVerifyGate } from "./auto-verify-gate.mjs";
import { PROMPT_VERSION } from "./prompts.mjs";

test("parseConfigSpec parses rules, raw/prefiltered LLMs, reasoning effort, thinking budget, and cascades", () => {
  assert.deepEqual(parseConfigSpec("rule-v1"), { name: "rule-v1", kind: "rule", usePrefilter: false });
  assert.equal(parseConfigSpec("openai:gpt-6-luna@low").usePrefilter, true);
  assert.equal(parseConfigSpec("openai:gpt-6-luna@low").reasoningEffort, "low");
  assert.equal(parseConfigSpec("raw:openai:gpt-6-luna@none").usePrefilter, false);
  assert.equal(parseConfigSpec("gemini:gemini-2.5-flash-lite@0").thinkingBudget, 0);
  assert.equal(parseConfigSpec("gemini:gemini-3.5-flash-lite@minimal").thinkingLevel, "minimal");

  const cascade = parseConfigSpec("cascade:openai:gpt-6-luna@low->openai:gpt-6.1-terra@low", { cascadeThreshold: 0.8 });
  assert.equal(cascade.model, "gpt-6-luna");
  assert.equal(cascade.fallback.model, "gpt-6.1-terra");
  assert.equal(cascade.cascadeThreshold, 0.8);
});

test("computeMetrics calculates precision, recall, F1, confusion matrix, prefilter savings, and 95% threshold sweep", () => {
  const sample = [
    // TP (high confidence)
    {
      github_id: 1,
      full_name: "a/habit",
      ground_truth: { status: "verified", category: "habit" },
      prediction: { status: "verified", category: "habit", confidence: 0.95, stage: "llm", cost_usd: 0.0002, latency_ms: 400, evidence: ["ok"] },
    },
    // TP (high confidence)
    {
      github_id: 2,
      full_name: "a/expense",
      ground_truth: { status: "verified", category: "expense" },
      prediction: { status: "verified", category: "expense", confidence: 0.91, stage: "llm", cost_usd: 0.0002, latency_ms: 500, evidence: ["ok"] },
    },
    // FP (low confidence -> should be filtered out at threshold 0.85!)
    {
      github_id: 3,
      full_name: "a/scaffold",
      ground_truth: { status: "rejected", category: null },
      prediction: { status: "verified", category: "todo", confidence: 0.65, stage: "llm", cost_usd: 0.0002, latency_ms: 600, evidence: ["weak"] },
    },
    // TN via Stage 1 prefilter ($0)
    {
      github_id: 4,
      full_name: "a/empty",
      ground_truth: { status: "rejected", category: null },
      prediction: { status: "rejected", category: null, confidence: 1.0, stage: "prefilter", cost_usd: 0, latency_ms: 0, evidence: ["empty"] },
    },
  ];

  const m = computeMetrics(sample);
  assert.equal(m.strict.tp, 2);
  assert.equal(m.strict.fp, 1);
  assert.equal(m.strict.fn, 0);
  assert.equal(m.strict.tn, 1);
  assert.equal(m.strict.precision, 0.6667);
  assert.equal(m.strict.recall, 1);
  assert.equal(m.prefilter.rejected_count, 1);
  assert.equal(m.prefilter.false_rejections, 0);
  assert.equal(m.cost.per_1000_repos_usd, 0.15);
  assert.equal(m.confusion_matrix.habit.habit, 1);
  assert.equal(m.confusion_matrix.rejected.todo, 1);

  // At threshold 0.70, the 0.65 FP goes to human review queue, leaving 2/2 auto-verified = 100% precision!
  assert.equal(m.recommended_threshold.threshold, 0.7);
  assert.equal(m.recommended_threshold.auto_verified_precision, 1);
  assert.equal(m.recommended_threshold.human_review_count, 1);

  const md = renderMarkdownReport({
    created_at: "2026-12-13T09:00:00Z",
    split: "training",
    split_total: 200,
    evaluated_count: 4,
    prompt_version: PROMPT_VERSION,
    prefilter_version: "prefilter-v1",
    results: [{ config: "openai:gpt-6-luna@low", kind: "llm", use_prefilter: true, prompt_version: PROMPT_VERSION, metrics: m }],
  });
  assert.match(md, /Summary Comparison/);
  assert.match(md, /Confidence Threshold Sweep/);
});

test("checkAutoVerifyGate requires >=100 reviewed holdout items, matching prompt_version, and >=95% precision", async () => {
  const dir = await mkdtemp(join(tmpdir(), "bureau-gate-"));
  try {
    const evalPath = join(dir, "latest-holdout.json");
    await writeFile(evalPath, JSON.stringify({
      split: "holdout",
      evaluated_count: 100,
      prompt_version: PROMPT_VERSION,
      results: [{
        config: "openai:gpt-6-luna@low",
        metrics: {
          threshold_sweep: [
            { threshold: 0.75, auto_verified: 40, auto_verified_precision: 0.90 },
            { threshold: 0.85, auto_verified: 35, auto_verified_precision: 0.9714 },
          ],
        },
      }],
    }));

    const pass = await checkAutoVerifyGate({
      mode: "ai",
      configName: "openai:gpt-6-luna@low",
      verifyThreshold: 0.85,
      holdoutEvalFile: evalPath,
    });
    assert.equal(pass.passed, true);

    const failLowThreshold = await checkAutoVerifyGate({
      mode: "ai",
      configName: "openai:gpt-6-luna@low",
      verifyThreshold: 0.75,
      holdoutEvalFile: evalPath,
    });
    assert.equal(failLowThreshold.passed, false);

    const failWrongPrompt = await checkAutoVerifyGate({
      mode: "ai",
      configName: "openai:gpt-6-luna@low",
      verifyThreshold: 0.85,
      promptVersion: "cls-v9.9.9",
      holdoutEvalFile: evalPath,
    });
    assert.equal(failWrongPrompt.passed, false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
