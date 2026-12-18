import { readFile, rename, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { prefilter, selectInformativeFiles } from "./prefilter.mjs";

const DEFAULT_FILE = new URL("../research/github-labels.json", import.meta.url);

const REJECT_PRESETS = {
  "1": "Repository is empty or contains no application source code.",
  "2": "Generic AI Studio / scaffold / boilerplate without a working tracker implementation.",
  "3": "Not a standalone habit tracker, expense tracker, or todo/task application.",
  "4": "Tutorial, awesome list, fork, mirror, or library rather than a standalone app.",
  "5": "Repository is unavailable (deleted, private, or inaccessible).",
};

function parseArgs(argv = process.argv.slice(2)) {
  const options = {
    split: "training",
    allowHoldout: false,
    statsOnly: false,
    onlyEnriched: false,
    filter: "all",
    recheck: false,
    file: DEFAULT_FILE,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--split" && argv[i + 1]) options.split = argv[++i];
    else if (arg === "--allow-holdout") options.allowHoldout = true;
    else if (arg === "--stats") options.statsOnly = true;
    else if (arg === "--only-enriched") options.onlyEnriched = true;
    else if (arg === "--filter" && argv[i + 1]) options.filter = argv[++i];
    else if (arg === "--recheck") options.recheck = true;
    else if (arg === "--file" && argv[i + 1]) options.file = argv[++i];
    else if (arg === "--help" || arg === "-h") options.help = true;
  }
  return options;
}

async function atomicSave(filePath, records) {
  const pathStr = filePath instanceof URL ? fileURLToPath(filePath) : String(filePath);
  const tmpPath = `${pathStr}.tmp.${process.pid}`;
  await writeFile(tmpPath, JSON.stringify(records, null, 2) + "\n", "utf8");
  await rename(tmpPath, pathStr);
}

function summarizeStats(records) {
  const summary = {};
  for (const split of ["training", "holdout"]) {
    const subset = records.filter((r) => r.split === split);
    const reviewed = subset.filter((r) => r.review && r.review.status);
    const enriched = subset.filter((r) => Array.isArray(r.evidence?.files) || r.evidence?.unavailable);
    if (split === "holdout") {
      summary[split] = {
        total: subset.length,
        reviewed: reviewed.length,
        remaining: subset.length - reviewed.length,
        enriched: enriched.length,
        status: "sealed until final holdout eval",
      };
      continue;
    }
    const prefilterRejected = subset.filter((r) => !prefilter(r).pass);
    const byCategory = { habit: 0, expense: 0, todo: 0, rejected: 0 };
    for (const r of reviewed) {
      if (r.review.status === "verified" && r.review.category) byCategory[r.review.category]++;
      else byCategory.rejected++;
    }
    summary[split] = {
      total: subset.length,
      reviewed: reviewed.length,
      remaining: subset.length - reviewed.length,
      enriched: enriched.length,
      prefilter_rejected: prefilterRejected.length,
      breakdown: byCategory,
    };
  }
  return summary;
}

function openBrowser(url) {
  const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "start" : "xdg-open";
  const child = spawn(cmd, [url], { stdio: "ignore", detached: true });
  child.unref();
}

function printCard(row, { doneCount, totalCount, verifiedCount, rejectedCount, full = false }) {
  const ev = row.evidence ?? {};
  const pf = prefilter(row);
  const files = Array.isArray(ev.files) ? ev.files : [];
  const informative = selectInformativeFiles(files, full ? 80 : 18);
  const readme = typeof ev.readme === "string" ? ev.readme.trim() : "";
  const readmePreview = full ? readme : readme.slice(0, 900);
  const url = `https://github.com/${row.full_name}`;

  console.log("\n" + "=".repeat(78));
  console.log(`[${row.split.toUpperCase()}] Labeled: ${doneCount}/${totalCount} (verified=${verifiedCount}, rejected=${rejectedCount})`);
  console.log(`Repo:        ${row.full_name}  (${url})`);
  console.log(`Created:     ${row.created_at}  |  Size: ${ev.size ?? "?"} KB  |  Search hint: ${row.category ?? "none"}`);
  console.log(`Description: ${row.description || "(empty)"}`);
  if (ev.topics?.length) console.log(`Topics:      ${ev.topics.join(", ")}`);
  console.log(`Prefilter:   ${pf.pass ? `PASS (${pf.stats.executable_files} code files, ${pf.stats.total_files} total)` : `HINT REJECT (${pf.reason}: ${pf.evidence})`}  |  AI hint: ${pf.stats.ai_origin_hint}${pf.stats.ai_origin_signal ? ` (${pf.stats.ai_origin_signal})` : ""}`);

  if (!Array.isArray(ev.files) && !ev.unavailable) {
    console.log("Evidence:    NOT ENRICHED YET (run `npm run enrich:dataset` first for offline files/README)");
  } else if (ev.unavailable) {
    console.log(`Evidence:    UNAVAILABLE (HTTP ${ev.unavailable_status ?? 404})`);
  } else {
    console.log(`Files (${files.length}): ${informative.length ? informative.join(", ") : "(empty)"}${files.length > informative.length ? ` ... (+${files.length - informative.length} more)` : ""}`);
  }

  console.log("-".repeat(78));
  if (readmePreview) {
    console.log(readmePreview + (!full && readme.length > readmePreview.length ? "\n... [press 'm' for full README]" : ""));
  } else {
    console.log("(no README)");
  }
  console.log("-".repeat(78));
  console.log("Actions: [h] Habit  [e] Expense  [t] Todo  [r] Reject  [m] More  [o] Open GitHub  [s] Skip  [u] Undo  [q] Quit");
}

async function main() {
  const options = parseArgs();
  if (options.help) {
    console.log(`Usage: npm run label -- [options]
  --split training|holdout       Dataset split (default: training)
  --allow-holdout                Required explicitly to label holdout split
  --stats                        Print aggregate progress without starting labeling
  --only-enriched                Skip records that do not yet have files/readme fetched
  --filter all|pass|rejected     Filter by Stage 1 prefilter hint (human still decides)
  --recheck                      Include already-labeled items`);
    return;
  }

  const records = JSON.parse(await readFile(options.file, "utf8"));

  if (options.statsOnly) {
    console.log(JSON.stringify(summarizeStats(records), null, 2));
    return;
  }

  if (options.split === "holdout" && !options.allowHoldout) {
    console.error("Blocked: holdout split is sealed to prevent data leakage.");
    console.error("Finish training labeling, prompt tuning, and model selection first.");
    console.error("When ready for independent holdout labeling, re-run with: npm run label -- --split holdout --allow-holdout");
    process.exitCode = 1;
    return;
  }

  const queue = [];
  for (let i = 0; i < records.length; i++) {
    const row = records[i];
    if (row.split !== options.split) continue;
    const isReviewed = Boolean(row.review && row.review.status);
    if (!options.recheck && isReviewed) continue;
    const isEnriched = Array.isArray(row.evidence?.files) || row.evidence?.unavailable;
    if (options.onlyEnriched && !isEnriched) continue;
    if (options.filter !== "all") {
      const pass = prefilter(row).pass;
      if (options.filter === "pass" && !pass) continue;
      if (options.filter === "rejected" && pass) continue;
    }
    queue.push(i);
  }

  if (queue.length === 0) {
    console.log(`No matching items left in split=${options.split}.`);
    console.log(JSON.stringify(summarizeStats(records)[options.split], null, 2));
    return;
  }

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const history = [];
  let cursor = 0;

  try {
    while (cursor < queue.length) {
      const idx = queue[cursor];
      const row = records[idx];
      const splitRows = records.filter((r) => r.split === options.split);
      const reviewedRows = splitRows.filter((r) => r.review && r.review.status);
      const verifiedCount = reviewedRows.filter((r) => r.review.status === "verified").length;
      const rejectedCount = reviewedRows.filter((r) => r.review.status === "rejected").length;

      let full = false;
      let decided = false;

      while (!decided) {
        printCard(row, {
          doneCount: reviewedRows.length,
          totalCount: splitRows.length,
          verifiedCount,
          rejectedCount,
          full,
        });
        const answer = (await rl.question("> ")).trim().toLowerCase();

        if (answer === "q") {
          console.log("Saved and exiting.");
          return;
        }
        if (answer === "m") {
          full = true;
          continue;
        }
        if (answer === "o") {
          openBrowser(`https://github.com/${row.full_name}`);
          continue;
        }
        if (answer === "s") {
          cursor++;
          decided = true;
          continue;
        }
        if (answer === "u") {
          const prev = history.pop();
          if (!prev) {
            console.log("Nothing to undo in this session.");
          } else {
            records[prev.idx].review = prev.previousReview;
            await atomicSave(options.file, records);
            cursor = prev.cursor;
            console.log(`Undid label for ${records[prev.idx].full_name}.`);
            decided = true;
          }
          continue;
        }
        if (answer === "h" || answer === "e" || answer === "t") {
          const catMap = { h: "habit", e: "expense", t: "todo" };
          const category = catMap[answer];
          const note = (await rl.question(`Short reason (optional, Enter for default): `)).trim();
          history.push({ idx, cursor, previousReview: row.review });
          row.review = {
            status: "verified",
            category,
            reason: note || `Standalone ${category} application verified from README and source files.`,
          };
          await atomicSave(options.file, records);
          cursor++;
          decided = true;
          continue;
        }
        if (answer === "r") {
          console.log("Reject reason presets:");
          for (const [k, text] of Object.entries(REJECT_PRESETS)) {
            console.log(`  [${k}] ${text}`);
          }
          const rawReason = (await rl.question("Pick 1-5 or type custom reason (Enter to cancel): ")).trim();
          if (!rawReason) continue;
          const reason = REJECT_PRESETS[rawReason] ?? rawReason;
          history.push({ idx, cursor, previousReview: row.review });
          row.review = { status: "rejected", category: null, reason };
          await atomicSave(options.file, records);
          cursor++;
          decided = true;
          continue;
        }
        console.log("Unknown command. Use h, e, t, r, m, o, s, u, or q.");
      }
    }
    console.log("\nReached end of queue!");
    console.log(JSON.stringify(summarizeStats(records)[options.split], null, 2));
  } finally {
    rl.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
