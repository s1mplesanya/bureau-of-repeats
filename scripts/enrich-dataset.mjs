import { readFile, rename, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEFAULT_FILE = new URL("../research/github-labels.json", import.meta.url);
const GITHUB_API = "https://api.github.com";
const MAX_README_CHARS = 3500;
const MAX_FILES = 100;
const README_FILE_RE = /(?:^|\/)readme(?:\.[a-z0-9]+)?$/i;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function parseArgs(argv = process.argv.slice(2)) {
  const options = {
    split: "training",
    limit: Infinity,
    force: false,
    dryRun: false,
    delayMs: process.env.GITHUB_TOKEN ? 120 : 350,
    file: DEFAULT_FILE,
    saveEvery: 10,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--split" && argv[i + 1]) options.split = argv[++i];
    else if (arg === "--limit" && argv[i + 1]) options.limit = Number.parseInt(argv[++i], 10);
    else if (arg === "--delay-ms" && argv[i + 1]) options.delayMs = Number.parseInt(argv[++i], 10);
    else if (arg === "--save-every" && argv[i + 1]) options.saveEvery = Math.max(1, Number.parseInt(argv[++i], 10));
    else if (arg === "--file" && argv[i + 1]) options.file = argv[++i];
    else if (arg === "--force") options.force = true;
    else if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--help" || arg === "-h") options.help = true;
  }
  if (!["training", "holdout", "all"].includes(options.split)) {
    throw new Error(`Invalid --split "${options.split}". Expected training, holdout, or all.`);
  }
  if (!Number.isFinite(options.limit) && options.limit !== Infinity) {
    throw new Error("Invalid --limit value.");
  }
  return options;
}

export function selectTargets(records, { split = "training", force = false, limit = Infinity } = {}) {
  const matching = [];
  for (let index = 0; index < records.length; index++) {
    const row = records[index];
    if (split !== "all" && row.split !== split) continue;
    const ev = row.evidence ?? {};
    const alreadyEnriched = Array.isArray(ev.files) || ev.unavailable === true;
    if (!force && alreadyEnriched) continue;
    matching.push(index);
    if (matching.length >= limit) break;
  }
  return matching;
}

async function githubFetch(route, { fetchImpl = fetch, token = process.env.GITHUB_TOKEN } = {}) {
  const url = new URL(route, GITHUB_API);
  if (url.origin !== GITHUB_API) throw new Error("Unexpected GitHub API URL");
  const response = await fetchImpl(url, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "bureau-of-repeats-dataset-enricher",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    signal: AbortSignal.timeout(20000),
  });
  const remainingHeader = response.headers.get("x-ratelimit-remaining");
  const resetHeader = response.headers.get("x-ratelimit-reset");
  const rateLimit = {
    remaining: remainingHeader !== null ? Number.parseInt(remainingHeader, 10) : null,
    resetAt: resetHeader ? new Date(Number.parseInt(resetHeader, 10) * 1000).toISOString() : null,
  };
  let data = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  return { status: response.status, ok: response.ok, data, rateLimit };
}

function decodeReadme(payload) {
  if (!payload || payload.encoding !== "base64" || typeof payload.content !== "string") return "";
  return Buffer.from(payload.content.slice(0, 24000), "base64").toString("utf8").slice(0, MAX_README_CHARS);
}

/**
 * Enriches a single dataset candidate with file tree + README while minimizing API calls:
 * - 1 call for empty repos (HTTP 409)
 * - 1 call if the repo tree has no README file
 * - 2 calls for standard repos with README
 * - Fallback to /repos/{owner}/{repo} on 404/451 to detect branch rename vs deletion
 */
export async function enrichRecord(row, { fetchImpl = fetch, token = process.env.GITHUB_TOKEN } = {}) {
  const repoPath = row.full_name.split("/").map(encodeURIComponent).join("/");
  const evidence = { ...(row.evidence ?? {}) };
  let branch = evidence.default_branch || "main";
  let rateLimit = { remaining: null, resetAt: null };
  let apiCalls = 0;

  const call = async (route) => {
    apiCalls++;
    const res = await githubFetch(route, { fetchImpl, token });
    if (res.rateLimit.remaining !== null) rateLimit = res.rateLimit;
    return res;
  };

  let treeRes = await call(`/repos/${repoPath}/git/trees/${encodeURIComponent(branch)}?recursive=1`);

  if (treeRes.status === 404 || treeRes.status === 451) {
    const repoRes = await call(`/repos/${repoPath}`);
    if (repoRes.status === 404 || repoRes.status === 451) {
      return {
        record: {
          ...row,
          evidence: {
            ...evidence,
            unavailable: true,
            unavailable_status: repoRes.status,
            files: [],
            readme: "",
            enriched_at: new Date().toISOString(),
          },
        },
        apiCalls,
        rateLimit,
        status: "unavailable",
      };
    }
    if (!repoRes.ok) {
      const error = new Error(`GitHub HTTP ${repoRes.status} on repo metadata`);
      error.status = repoRes.status;
      error.rateLimit = rateLimit;
      throw error;
    }
    const repoMeta = repoRes.data ?? {};
    evidence.size = repoMeta.size ?? evidence.size;
    evidence.default_branch = repoMeta.default_branch || branch;
    if (repoMeta.fork) evidence.fork = true;
    if (repoMeta.is_template) evidence.is_template = true;
    if (repoMeta.archived) evidence.archived = true;
    if (Array.isArray(repoMeta.topics)) evidence.topics = repoMeta.topics;
    branch = evidence.default_branch;
    treeRes = await call(`/repos/${repoPath}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
  }

  if (treeRes.status === 409) {
    return {
      record: {
        ...row,
        evidence: {
          ...evidence,
          unavailable: false,
          empty_git_repo: true,
          files: [],
          readme: "",
          enriched_at: new Date().toISOString(),
        },
      },
      apiCalls,
      rateLimit,
      status: "empty",
    };
  }

  if (!treeRes.ok) {
    const error = new Error(`GitHub HTTP ${treeRes.status} on git tree`);
    error.status = treeRes.status;
    error.rateLimit = rateLimit;
    throw error;
  }

  const allBlobs = (treeRes.data?.tree ?? [])
    .filter((item) => item.type === "blob" && typeof item.path === "string")
    .map((item) => item.path);
  const files = allBlobs.slice(0, MAX_FILES);
  const hasReadmeInTree = allBlobs.some((p) => README_FILE_RE.test(p));

  let readme = "";
  if (hasReadmeInTree) {
    const readmeRes = await call(`/repos/${repoPath}/readme`);
    if (readmeRes.ok) {
      readme = decodeReadme(readmeRes.data);
    } else if (![404, 409, 451].includes(readmeRes.status)) {
      const error = new Error(`GitHub HTTP ${readmeRes.status} on readme`);
      error.status = readmeRes.status;
      error.rateLimit = rateLimit;
      throw error;
    }
  }

  return {
    record: {
      ...row,
      evidence: {
        ...evidence,
        unavailable: false,
        empty_git_repo: files.length === 0,
        tree_truncated: Boolean(treeRes.data?.truncated || allBlobs.length > MAX_FILES),
        total_blob_count: allBlobs.length,
        files,
        readme,
        enriched_at: new Date().toISOString(),
      },
    },
    apiCalls,
    rateLimit,
    status: "ok",
  };
}

async function atomicSave(filePath, records) {
  const pathStr = filePath instanceof URL ? fileURLToPath(filePath) : String(filePath);
  const tmpPath = `${pathStr}.tmp.${process.pid}`;
  await writeFile(tmpPath, JSON.stringify(records, null, 2) + "\n", "utf8");
  await rename(tmpPath, pathStr);
}

async function main() {
  const options = parseArgs();
  if (options.help) {
    console.log(`Usage: node scripts/enrich-dataset.mjs [options]
  --split training|holdout|all   Which split to enrich (default: training)
  --limit N                      Max records to process in this run
  --force                        Re-fetch records that already have evidence.files
  --delay-ms N                   Pause between repositories (default: 120ms w/ token, 350ms w/o)
  --save-every N                 Atomic checkpoint interval (default: 10)
  --dry-run                      Print target counts without calling GitHub API`);
    return;
  }

  const records = JSON.parse(await readFile(options.file, "utf8"));
  const indices = selectTargets(records, options);
  const hasToken = Boolean(process.env.GITHUB_TOKEN);

  console.log(`Dataset: ${records.length} total | split=${options.split} | pending=${indices.length} | GITHUB_TOKEN=${hasToken ? "set" : "NOT SET (60 req/hr limit)"}`);
  if (options.dryRun || indices.length === 0) return;

  let processed = 0;
  let enriched = 0;
  let empty = 0;
  let unavailable = 0;
  let totalCalls = 0;
  let stoppedForRateLimit = false;
  let lastRateLimit = { remaining: null, resetAt: null };

  for (const idx of indices) {
    const row = records[idx];
    try {
      const result = await enrichRecord(row);
      records[idx] = result.record;
      processed++;
      totalCalls += result.apiCalls;
      lastRateLimit = result.rateLimit;
      if (result.status === "ok") enriched++;
      else if (result.status === "empty") empty++;
      else if (result.status === "unavailable") unavailable++;

      // Holdout isolation: never print holdout repo names or contents.
      if (row.split === "holdout") {
        if (processed % 10 === 0 || processed === indices.length) {
          console.log(`[holdout] progress ${processed}/${indices.length} (ok=${enriched}, empty=${empty}, unavailable=${unavailable}, rate_left=${lastRateLimit.remaining ?? "?"})`);
        }
      } else {
        const filesCount = result.record.evidence.files?.length ?? 0;
        const readmeLen = result.record.evidence.readme?.length ?? 0;
        console.log(`[${processed}/${indices.length}] ${row.full_name} -> ${result.status} (files=${filesCount}, readme=${readmeLen}ch, left=${lastRateLimit.remaining ?? "?"})`);
      }

      if (processed % options.saveEvery === 0) {
        await atomicSave(options.file, records);
      }

      if (lastRateLimit.remaining !== null && lastRateLimit.remaining <= 3) {
        stoppedForRateLimit = true;
        console.warn(`Stopping cleanly before GitHub rate limit exhaustion (remaining=${lastRateLimit.remaining}, resets at ${lastRateLimit.resetAt}).`);
        break;
      }

      if (options.delayMs > 0 && processed < indices.length) {
        await sleep(options.delayMs);
      }
    } catch (error) {
      if (error.status === 403 || error.status === 429) {
        stoppedForRateLimit = true;
        console.warn(`Rate limited (${error.message}). Saving progress cleanly; resets at ${error.rateLimit?.resetAt ?? "unknown"}.`);
        break;
      }
      console.error(`Failed on index ${idx} (${row.split === "holdout" ? "<holdout-redacted>" : row.full_name}): ${error.message}`);
    }
  }

  if (processed > 0) {
    await atomicSave(options.file, records);
  }

  console.log(`\nSummary: processed=${processed}/${indices.length} | ok=${enriched} | empty=${empty} | unavailable=${unavailable} | api_calls=${totalCalls}${stoppedForRateLimit ? " | stopped_early=rate_limit" : ""}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
