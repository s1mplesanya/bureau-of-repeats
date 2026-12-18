export const phrases = {
  habit: ["habit tracker", "habit tracking", "streak tracker"],
  expense: ["expense tracker", "budget tracker", "spending tracker"],
  todo: ["todo app", "to-do app", "task tracker"],
};

const api = "https://api.github.com";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function github(route, { optional = false } = {}) {
  const url = new URL(route, api);
  if (url.origin !== api) throw new Error("Unexpected GitHub API URL");
  const token = process.env.GITHUB_TOKEN;
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await fetch(url, {
      headers: { Accept: "application/vnd.github+json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      signal: AbortSignal.timeout(18000),
    });
    if (response.ok) return response.json();
    if (optional && [404, 409, 451].includes(response.status)) return null;
    const retry = Number(response.headers.get("retry-after") || 0);
    const exhausted = response.headers.get("x-ratelimit-remaining") === "0";
    const rateLimited = exhausted || retry > 0 || response.status === 429;
    if (!rateLimited && response.status < 500) throw new Error(`GitHub HTTP ${response.status}`);
    const reset = exhausted ? Number(response.headers.get("x-ratelimit-reset")) * 1000 - Date.now() : 0;
    const wait = Math.max(1200 * (attempt + 1), retry * 1000, reset + 500);
    if (attempt === 3 || wait > 68000) throw new Error(`GitHub HTTP ${response.status}; retry on next run`);
    await sleep(wait);
  }
}

const iso = (ms) => new Date(ms).toISOString().replace(".000Z", "Z");
const MIN_BISECT_WINDOW_MS = 60_000;

function filterEligible(rows, start, end) {
  const unique = new Map();
  for (const row of rows) {
    if (!row || row.private || row.fork || row.is_template || row.archived) continue;
    const ts = Date.parse(row.created_at);
    if (ts >= start && ts < end) unique.set(row.id, row);
  }
  return [...unique.values()];
}

export async function search(phrase, start, end, { fetchPage } = {}) {
  if (end <= start) return [];

  async function page(number) {
    if (fetchPage) return fetchPage(phrase, start, end, number);
    const q = `"${phrase}" in:name,description is:public archived:false fork:false template:false created:${iso(start)}..${iso(end - 1000)}`;
    const params = new URLSearchParams({ q, sort: "created", order: "desc", per_page: "100", page: String(number) });
    return github("/search/repositories?" + params);
  }

  const middle = start + Math.floor((end - start) / 2000) * 1000;
  const canBisect = end - start > MIN_BISECT_WINDOW_MS && middle > start && middle < end;
  const bisect = async () => [
    ...(await search(phrase, start, middle, { fetchPage })),
    ...(await search(phrase, middle, end, { fetchPage })),
  ];

  const first = await page(1);
  if (first.total_count >= 1000 || first.incomplete_results) {
    if (middle === start || middle === end) throw new Error("GitHub search window is incomplete");
    return bisect();
  }

  const byId = new Map();
  for (const item of first.items ?? []) byId.set(item.id, item);

  const totalPages = Math.ceil(first.total_count / 100);
  if (totalPages > 1) {
    for (let n = 2; n <= totalPages; n++) {
      const next = await page(n);
      if (next.incomplete_results || next.total_count !== first.total_count) {
        if (canBisect) return bisect();
        console.warn(`GitHub search count shifted on "${phrase}" (${first.total_count} -> ${next.total_count}) in tiny window; continuing with deduplicated items.`);
      }
      for (const item of next.items ?? []) byId.set(item.id, item);
    }

    const missing = first.total_count - byId.size;
    const significantDrop = missing > Math.max(5, Math.ceil(first.total_count * 0.02));
    if (significantDrop && canBisect) {
      return bisect();
    }
    if (missing > 0) {
      // GitHub Search total_count can exceed hydrated items by a few rows when recently deleted/private repos sit in the index.
      console.warn(`GitHub search "${phrase}" returned ${byId.size}/${first.total_count} unique repos (${iso(start)}..${iso(end)}); continuing.`);
    }
  }

  return filterEligible(byId.values(), start, end);
}

export function candidate(repo, matches) {
  return {
    github_id: repo.id,
    full_name: repo.full_name,
    description: repo.description,
    created_at: repo.created_at,
    category: matches.length === 1 ? matches[0] : null,
    evidence: { matches, topics: repo.topics ?? [], size: repo.size, default_branch: repo.default_branch },
  };
}

export async function enrich(row) {
  const repo = row.full_name.split("/").map(encodeURIComponent).join("/");
  const branch = encodeURIComponent(row.evidence.default_branch);
  const [readme, tree] = await Promise.all([
    github(`/repos/${repo}/readme`, { optional: true }),
    github(`/repos/${repo}/git/trees/${branch}?recursive=1`, { optional: true }),
  ]);
  return {
    ...row,
    evidence: {
      ...row.evidence,
      readme: readme?.encoding === "base64" ? Buffer.from(readme.content.slice(0, 16000), "base64").toString().slice(0, 2500) : "",
      files: tree?.tree.filter((item) => item.type === "blob").slice(0, 80).map((item) => item.path) ?? [],
    },
  };
}
