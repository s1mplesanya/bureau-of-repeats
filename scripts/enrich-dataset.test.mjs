import test from "node:test";
import assert from "node:assert/strict";
import { enrichRecord, selectTargets } from "./enrich-dataset.mjs";

const jsonResponse = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "x-ratelimit-remaining": "4999", ...headers },
  });

test("enrichRecord skips /readme when tree has no README (1 API call) and fetches README when present (2 calls)", async () => {
  const noReadmeFetch = async (url) => {
    assert.match(String(url), /\/git\/trees\/main\?recursive=1$/);
    return jsonResponse({ tree: [{ type: "blob", path: "index.html" }, { type: "blob", path: "app.js" }] });
  };
  const r1 = await enrichRecord(
    { full_name: "dev/no-readme", evidence: { default_branch: "main", size: 12 } },
    { fetchImpl: noReadmeFetch, token: "t" },
  );
  assert.equal(r1.apiCalls, 1);
  assert.equal(r1.status, "ok");
  assert.deepEqual(r1.record.evidence.files, ["index.html", "app.js"]);
  assert.equal(r1.record.evidence.readme, "");

  const withReadmeFetch = async (url) => {
    if (String(url).includes("/git/trees/")) {
      return jsonResponse({ tree: [{ type: "blob", path: "README.md" }, { type: "blob", path: "src/app.tsx" }] });
    }
    return jsonResponse({ encoding: "base64", content: Buffer.from("# Todo App\nSimple tasks").toString("base64") });
  };
  const r2 = await enrichRecord(
    { full_name: "dev/with-readme", evidence: { default_branch: "main", size: 20 } },
    { fetchImpl: withReadmeFetch, token: "t" },
  );
  assert.equal(r2.apiCalls, 2);
  assert.equal(r2.record.evidence.readme, "# Todo App\nSimple tasks");
});

test("enrichRecord handles empty git repo (409) and deleted repo (404) cleanly", async () => {
  const rEmpty = await enrichRecord(
    { full_name: "dev/empty", evidence: { default_branch: "main", size: 0 } },
    { fetchImpl: async () => jsonResponse({ message: "Git Repository is empty." }, 409), token: "t" },
  );
  assert.equal(rEmpty.status, "empty");
  assert.equal(rEmpty.apiCalls, 1);
  assert.equal(rEmpty.record.evidence.empty_git_repo, true);
  assert.deepEqual(rEmpty.record.evidence.files, []);

  const rGone = await enrichRecord(
    { full_name: "dev/deleted", evidence: { default_branch: "main", size: 10 } },
    { fetchImpl: async () => jsonResponse({ message: "Not Found" }, 404), token: "t" },
  );
  assert.equal(rGone.status, "unavailable");
  assert.equal(rGone.apiCalls, 2);
  assert.equal(rGone.record.evidence.unavailable, true);
});

test("selectTargets respects split isolation and skips already enriched items unless forced", () => {
  const rows = [
    { split: "training", evidence: { files: ["a.js"] } },
    { split: "training", evidence: {} },
    { split: "holdout", evidence: {} },
  ];
  assert.deepEqual(selectTargets(rows, { split: "training" }), [1]);
  assert.deepEqual(selectTargets(rows, { split: "training", force: true }), [0, 1]);
  assert.deepEqual(selectTargets(rows, { split: "holdout" }), [2]);
});
