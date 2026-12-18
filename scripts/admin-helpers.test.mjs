import test from "node:test";
import assert from "node:assert/strict";
import {
  buildAdminHref,
  buildHumanFeedbackRecords,
  confidencePercent,
  confidenceTier,
  normalizeAdminQuery,
  resolveVerifyThreshold,
} from "../src/app/admin/helpers.ts";

test("normalizeAdminQuery defaults pending queue to lowest-confidence-first and sanitizes inputs", () => {
  assert.deepEqual(normalizeAdminQuery({}), { status: "pending", view: "all", sort: "confidence", page: 0 });
  assert.deepEqual(normalizeAdminQuery({ status: "pending", view: "borderline", sort: "confidence", page: "2" }), {
    status: "pending",
    view: "borderline",
    sort: "confidence",
    page: 2,
  });
  assert.deepEqual(normalizeAdminQuery({ status: "verified", view: "borderline", sort: "confidence", page: "-3" }), {
    status: "verified",
    view: "all",
    sort: "newest",
    page: 0,
  });
  assert.equal(buildAdminHref({ status: "pending", view: "borderline", sort: "confidence", page: 1 }), "/admin?status=pending&view=borderline&sort=confidence&page=1");
});

test("confidence helpers classify borderline vs high confidence around configured threshold", () => {
  assert.equal(resolveVerifyThreshold("0.80"), 0.8);
  assert.equal(resolveVerifyThreshold("invalid"), 0.8);
  assert.equal(confidencePercent(0.744), "74%");
  assert.equal(confidencePercent(null), "—");
  assert.equal(confidenceTier(0.74, 0.8), "borderline");
  assert.equal(confidenceTier(0.8, 0.8), "high");
  assert.equal(confidenceTier(null, 0.8), "none");
});

test("buildHumanFeedbackRecords exports only human decisions and flags AI overrides", () => {
  const history = [
    { id: 3, github_id: 10, reviewed_at: "2026-12-13T12:00:00Z", reviewer: "admin-uuid", previous_status: "pending", status: "rejected", category: null, reason: "Scaffold only" },
    { id: 2, github_id: 11, reviewed_at: "2026-12-13T11:00:00Z", reviewer: "ai:openai:gpt-6-luna@low", previous_status: "pending", status: "verified", category: "habit", reason: "Auto" },
    { id: 1, github_id: 12, reviewed_at: "2026-12-13T10:00:00Z", reviewer: "admin-uuid", previous_status: "pending", status: "verified", category: "todo", reason: "Accepted AI" },
  ];
  const repos = [
    { github_id: 10, full_name: "u/scaffold", description: "Todo", created_at: "2026-12-13T01:00:00Z", category: null, status: "rejected", ai_status: "verified", ai_category: "todo", ai_confidence: 0.65, model_id: "openai:gpt-6-luna@low", prompt_version: "cls-v1.1.0", evidence: { files: ["src/App.jsx"] } },
    { github_id: 11, full_name: "u/auto", description: "Habit", created_at: "2026-12-13T02:00:00Z", category: "habit", status: "verified", ai_status: "verified", ai_category: "habit", ai_confidence: 0.96, evidence: {} },
    { github_id: 12, full_name: "u/good-todo", description: "Todo", created_at: "2026-12-13T03:00:00Z", category: "todo", status: "verified", ai_status: "verified", ai_category: "todo", ai_confidence: 0.72, model_id: "openai:gpt-6-luna@low", prompt_version: "cls-v1.1.0", evidence: { files: ["index.html"] } },
  ];

  const exported = buildHumanFeedbackRecords(history, repos);
  assert.equal(exported.length, 2);
  const override = exported.find((r) => r.github_id === 10);
  const agreement = exported.find((r) => r.github_id === 12);
  assert.equal(override.feedback_meta.was_ai_override, true);
  assert.equal(override.review.status, "rejected");
  assert.equal(override.review.category, null);
  assert.equal(agreement.feedback_meta.was_ai_override, false);
  assert.equal(agreement.review.category, "todo");
});
