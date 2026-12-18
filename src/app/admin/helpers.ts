import type { Category } from "../../lib/imprint";

export type AdminStatus = "pending" | "verified" | "rejected";
export type AdminView = "borderline" | "all" | "unclassified";
export type AdminSort = "confidence" | "newest";
export type AiOrigin = "confirmed_platform" | "self_declared" | "unknown";

export type QueueItem = {
  github_id: number;
  full_name: string;
  description: string | null;
  created_at: string;
  category: Category | null;
  status: AdminStatus;
  ai_coach?: boolean;
  ai_origin?: AiOrigin;
  ai_status?: "verified" | "rejected" | null;
  ai_category?: Category | null;
  ai_confidence?: number | null;
  ai_evidence?: string[] | null;
  summary_ru?: string | null;
  summary_en?: string | null;
  prompt_version?: string | null;
  model_id?: string | null;
  prefilter_reason?: string | null;
  classified_at?: string | null;
  evidence?: { topics?: string[]; files?: string[]; readme?: string; size?: number };
};

export type CollectionRun = {
  id: number;
  started_at: string;
  status: string;
  total: number | null;
  detail: string | null;
  prefiltered_count?: number | null;
  llm_called_count?: number | null;
  auto_verified_count?: number | null;
  auto_rejected_count?: number | null;
  estimated_cost_usd?: number | string | null;
  model_id?: string | null;
  prompt_version?: string | null;
};

export type ReviewHistoryRow = {
  id: number;
  github_id: number;
  reviewed_at: string;
  reviewer: string;
  previous_status: string;
  status: "verified" | "rejected" | "pending";
  category: Category | null;
  reason: string | null;
};

export function resolveVerifyThreshold(raw = process.env.LLM_VERIFY_THRESHOLD): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 1 ? parsed : 0.8;
}

export function normalizeAdminQuery(params: {
  status?: string;
  view?: string;
  sort?: string;
  page?: string;
}) {
  const status: AdminStatus = params.status === "verified" || params.status === "rejected" ? params.status : "pending";
  const view: AdminView = status === "pending"
    ? (params.view === "borderline" || params.view === "unclassified" ? params.view : "all")
    : "all";
  const sort: AdminSort = params.sort === "newest" || status !== "pending"
    ? "newest"
    : (params.sort === "confidence" ? "confidence" : "confidence");
  const pageNum = Number.parseInt(params.page ?? "0", 10);
  const page = Number.isInteger(pageNum) && pageNum > 0 ? Math.min(pageNum, 10000) : 0;
  return { status, view, sort, page };
}

export function buildAdminHref(params: { status: AdminStatus; view?: AdminView; sort?: AdminSort; page?: number; message?: string }) {
  const search = new URLSearchParams();
  search.set("status", params.status);
  if (params.status === "pending" && params.view && params.view !== "all") search.set("view", params.view);
  if (params.status === "pending" && params.sort) search.set("sort", params.sort);
  if (params.page && params.page > 0) search.set("page", String(params.page));
  if (params.message) search.set("message", params.message);
  return `/admin?${search.toString()}`;
}

export function confidencePercent(confidence: number | null | undefined): string {
  if (typeof confidence !== "number" || !Number.isFinite(confidence)) return "—";
  return `${Math.round(confidence * 100)}%`;
}

export function confidenceTier(confidence: number | null | undefined, threshold: number): "high" | "borderline" | "none" {
  if (typeof confidence !== "number" || !Number.isFinite(confidence)) return "none";
  return confidence >= threshold ? "high" : "borderline";
}

export function formatUsd(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n) || n <= 0) return "$0.0000";
  return `$${n.toFixed(4)}`;
}

export function isAutomatedReviewer(reviewer: string): boolean {
  return reviewer.startsWith("rule:") || reviewer.startsWith("ai:") || reviewer.startsWith("prefilter:");
}

/**
 * Converts human moderation history + repository snapshots into eval-ready
 * labeled records compatible with research/github-labels.json.
 */
export function buildHumanFeedbackRecords(history: ReviewHistoryRow[], repos: QueueItem[]) {
  const repoMap = new Map(repos.map((r) => [r.github_id, r]));
  const latestHumanByRepo = new Map<number, ReviewHistoryRow>();

  for (const row of history) {
    if (isAutomatedReviewer(row.reviewer)) continue;
    if (row.status !== "verified" && row.status !== "rejected") continue;
    if (!latestHumanByRepo.has(row.github_id)) {
      latestHumanByRepo.set(row.github_id, row);
    }
  }

  const records = [];
  for (const [githubId, reviewRow] of latestHumanByRepo) {
    const repo = repoMap.get(githubId);
    if (!repo) continue;
    const aiDisagreed = Boolean(
      repo.ai_status
      && (repo.ai_status !== reviewRow.status || (reviewRow.status === "verified" && repo.ai_category !== reviewRow.category)),
    );
    records.push({
      github_id: repo.github_id,
      full_name: repo.full_name,
      description: repo.description,
      created_at: repo.created_at,
      category: reviewRow.category,
      evidence: repo.evidence ?? {},
      review: {
        status: reviewRow.status,
        category: reviewRow.status === "verified" ? reviewRow.category : null,
        reason: reviewRow.reason ?? (reviewRow.status === "verified" ? "Verified in /admin human review." : "Rejected in /admin human review."),
      },
      split: "human_feedback",
      feedback_meta: {
        reviewed_at: reviewRow.reviewed_at,
        was_ai_override: aiDisagreed,
        ai_status: repo.ai_status ?? null,
        ai_category: repo.ai_category ?? null,
        ai_confidence: repo.ai_confidence ?? null,
        model_id: repo.model_id ?? null,
        prompt_version: repo.prompt_version ?? null,
      },
    });
  }
  return records;
}
