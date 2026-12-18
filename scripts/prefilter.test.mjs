import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { detectAiOrigin, prefilter, selectInformativeFiles } from "./prefilter.mjs";

test("prefilter rejects empty repos, unavailable repos, and README-only AI Studio stubs", () => {
  const empty = prefilter({
    full_name: "u/empty",
    description: "Todo app",
    evidence: { size: 0, files: [], readme: "" },
  });
  assert.equal(empty.pass, false);
  assert.equal(empty.reason, "empty_repo");

  const unavailable = prefilter({
    full_name: "u/deleted",
    description: "Habit tracker",
    evidence: { unavailable: true, files: [], readme: "" },
  });
  assert.equal(unavailable.pass, false);
  assert.equal(unavailable.reason, "unavailable");

  const aiStudioStub = prefilter({
    full_name: "u/stub",
    description: "Habit tracker",
    evidence: {
      size: 1,
      files: ["README.md"],
      readme: '<div align="center"><img alt="GHBanner" src="x"/>Run and deploy your AI Studio app</div>',
    },
  });
  assert.equal(aiStudioStub.pass, false);
  assert.equal(aiStudioStub.reason, "no_source_code");
  assert.equal(aiStudioStub.stats.ai_origin_hint, "confirmed_platform");
});

test("prefilter passes real apps without README, single-file HTML apps, and AI Studio apps with code", () => {
  const noReadmePwa = prefilter({
    full_name: "u/pwa-expense",
    description: "Expense tracker",
    evidence: {
      size: 9484,
      files: ["icon-192.png", "index.html", "manifest.webmanifest"],
      readme: "",
    },
  });
  assert.equal(noReadmePwa.pass, true);

  const aiStudioWithCode = prefilter({
    full_name: "u/spendwise",
    description: "Expense tracker",
    evidence: {
      size: 111,
      files: ["README.md", "App.tsx", "components/ExpenseForm.tsx"],
      readme: '<img alt="GHBanner" src="x"/>',
    },
  });
  assert.equal(aiStudioWithCode.pass, true);
  assert.equal(aiStudioWithCode.stats.ai_origin_hint, "confirmed_platform");

  const cCliApp = prefilter({
    full_name: "u/expense-c",
    description: "Expense tracking CLI",
    evidence: {
      size: 24,
      files: ["README.md", "expense.c", "expense.exe"],
      readme: "# Expense tracking",
    },
  });
  assert.equal(cCliApp.pass, true);

  const buildDirStaticApp = prefilter({
    full_name: "placedrock/daymark",
    description: "Habit tracker",
    evidence: {
      size: 9,
      files: ["README.md", "build/app.js", "build/index.html", "build/styles.css"],
      readme: "# daymark",
    },
  });
  assert.equal(buildDirStaticApp.pass, true);
});

test("detectAiOrigin distinguishes confirmed_platform, self_declared, and unknown", () => {
  assert.equal(
    detectAiOrigin({ full_name: "a/b", description: "", evidence: { readme: "Built with Lovable https://lovable.dev/projects/1" } }).ai_origin,
    "confirmed_platform",
  );
  assert.equal(
    detectAiOrigin({ full_name: "a/b", description: "A vibe-coded habit tracker", evidence: { readme: "" } }).ai_origin,
    "self_declared",
  );
  assert.equal(
    detectAiOrigin({ full_name: "a/b", description: "Simple habit tracker", evidence: { readme: "Install with npm" } }).ai_origin,
    "unknown",
  );
});

test("selectInformativeFiles prioritizes entrypoints and filters vendored directories", () => {
  const selected = selectInformativeFiles([
    "node_modules/react/index.js",
    "dist/bundle.min.js",
    "src/components/HabitGrid.tsx",
    "src/App.tsx",
    "README.md",
  ], 3);
  assert.equal(selected.includes("node_modules/react/index.js"), false);
  assert.equal(selected[0], "src/App.tsx");
});

test("prefilter achieves zero false rejections on all currently reviewed training verified examples", async () => {
  const records = JSON.parse(await readFile(new URL("../research/github-labels.json", import.meta.url), "utf8"));
  const reviewedTraining = records.filter((r) => r.split === "training" && r.review && r.review.status);
  assert.ok(reviewedTraining.length > 0);
  for (const row of reviewedTraining) {
    if (row.review.status === "verified") {
      const res = prefilter(row);
      assert.equal(res.pass, true, `Unexpected prefilter rejection on verified training repo ${row.full_name}: ${res.reason}`);
    }
  }
});
