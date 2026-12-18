import test from "node:test";
import assert from "node:assert/strict";
import { search } from "./github.mjs";

function makeRepo(id, createdAt) {
  return { id, full_name: `u/r-${id}`, created_at: createdAt, private: false, fork: false, is_template: false, archived: false };
}

test("search tolerates small GitHub index-hydration drift on single-page and multi-page windows", async () => {
  const start = Date.parse("2026-12-10T00:00:00Z");
  const end = Date.parse("2026-12-14T00:00:00Z");
  const created = "2026-12-12T10:00:00Z";

  // Single-page window: total_count=3, GitHub hydrated only 2 live items
  const single = await search("todo app", start, end, {
    fetchPage: async () => ({
      total_count: 3,
      incomplete_results: false,
      items: [makeRepo(1, created), makeRepo(2, created)],
    }),
  });
  assert.equal(single.length, 2);

  // Multi-page window: total_count=105, page 1 returns 100, page 2 returns 4 (1 stale index entry dropped)
  const multi = await search("habit tracker", start, end, {
    fetchPage: async (_p, _s, _e, page) => ({
      total_count: 105,
      incomplete_results: false,
      items: page === 1
        ? Array.from({ length: 100 }, (_, i) => makeRepo(i + 1, created))
        : Array.from({ length: 4 }, (_, i) => makeRepo(101 + i, created)),
    }),
  });
  assert.equal(multi.length, 104);
});

test("search bisects time window when pagination shifts or drops many items", async () => {
  const start = Date.parse("2026-12-10T00:00:00Z");
  const end = Date.parse("2026-12-14T00:00:00Z");
  const mid = Date.parse("2026-12-12T00:00:00Z");
  let calls = 0;

  const results = await search("expense tracker", start, end, {
    fetchPage: async (_phrase, s, e, page) => {
      calls++;
      // Full 4-day window simulates total_count changing on page 2 -> triggers bisection
      if (s === start && e === end) {
        if (page === 1) {
          return { total_count: 120, incomplete_results: false, items: Array.from({ length: 100 }, (_, i) => makeRepo(i + 1, "2026-12-11T00:00:00Z")) };
        }
        return { total_count: 122, incomplete_results: false, items: [] };
      }
      if (e <= mid) {
        return { total_count: 2, incomplete_results: false, items: [makeRepo(10, "2026-12-11T00:00:00Z"), makeRepo(11, "2026-12-11T12:00:00Z")] };
      }
      return { total_count: 2, incomplete_results: false, items: [makeRepo(20, "2026-12-13T00:00:00Z"), makeRepo(21, "2026-12-13T12:00:00Z")] };
    },
  });

  assert.equal(calls, 4);
  assert.deepEqual(results.map((r) => r.id).sort((a, b) => a - b), [10, 11, 20, 21]);
});
