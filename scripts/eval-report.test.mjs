import test from "node:test";
import assert from "node:assert/strict";
import { formatPct, holdoutBenchmark } from "../src/lib/eval-report.ts";
import { localized } from "../src/lib/routes.ts";
import { dictionaries } from "../src/messages/dictionaries.ts";

test("holdoutBenchmark loads frozen 100-repo holdout report and passes >=95% gate at threshold 0.80", () => {
  assert.equal(holdoutBenchmark.split, "holdout");
  assert.equal(holdoutBenchmark.evaluated_count, 100);
  assert.equal(holdoutBenchmark.production.config, "openai:gpt-6-luna@low");
  assert.ok(holdoutBenchmark.productionAt80);
  assert.equal(holdoutBenchmark.productionAt80.meets_95_gate, true);
  assert.ok((holdoutBenchmark.productionAt80.auto_verified_precision ?? 0) >= 0.95);
  assert.equal(formatPct(0.9804), "98.0%");
  assert.equal(formatPct(null), "—");
});

test("RU and EN dictionaries both define methodologyPage and admin sections cleanly", () => {
  for (const locale of ["ru", "en"]) {
    const d = dictionaries[locale];
    assert.equal(d.methodologyPage.archSteps.length, 4);
    assert.ok(d.methodologyPage.configLabels["openai:gpt-6-luna@low"]);
    assert.ok(d.admin.exportFeedback);
    assert.ok(d.admin.acceptAi);
  }
});

test("localized routes default to EN at root and serve RU under /ru", () => {
  assert.equal(localized("en", ""), "/");
  assert.equal(localized("en", "/projects"), "/projects");
  assert.equal(localized("en", "/methodology"), "/methodology");
  assert.equal(localized("ru", ""), "/ru");
  assert.equal(localized("ru", "/projects"), "/ru/projects");
  assert.equal(localized("ru", "/methodology"), "/ru/methodology");
});
