"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { isCategory, supabase } from "@/lib/data";
import { buildAdminHref, normalizeAdminQuery, type QueueItem } from "./helpers";
import { adminUser, sessionCookie } from "./session";

type Token = { access_token: string; expires_in: number };

const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_FAILURES = 8;
const failedLogins = new Map<string, number[]>();

async function clientThrottleKey() {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || h.get("x-real-ip")?.trim() || "unknown";
}

function isLoginThrottled(key: string, now = Date.now()) {
  const recent = (failedLogins.get(key) ?? []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  if (recent.length) failedLogins.set(key, recent);
  else failedLogins.delete(key);
  return recent.length >= LOGIN_MAX_FAILURES;
}

function recordFailedLogin(key: string, now = Date.now()) {
  const recent = (failedLogins.get(key) ?? []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  recent.push(now);
  failedLogins.set(key, recent);
  if (failedLogins.size > 500) {
    const oldest = failedLogins.keys().next().value;
    if (oldest) failedLogins.delete(oldest);
  }
}

function returnTarget(form: FormData, message: string) {
  const nav = normalizeAdminQuery({
    status: String(form.get("return_status") ?? ""),
    view: String(form.get("return_view") ?? ""),
    sort: String(form.get("return_sort") ?? ""),
    page: String(form.get("return_page") ?? ""),
  });
  return buildAdminHref({ ...nav, message });
}

export async function login(form: FormData) {
  const key = await clientThrottleKey();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (
    !process.env.ADMIN_USER_ID ||
    isLoginThrottled(key) ||
    !email ||
    email.length > 254 ||
    !password ||
    password.length > 256
  ) {
    redirect("/admin?message=login");
  }

  let session: Token | undefined;
  try {
    const token = await supabase<Token>("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    if (await adminUser(token.access_token)) session = token;
  } catch { /* Give the same response for all refused logins. */ }
  if (!session) {
    recordFailedLogin(key);
    redirect("/admin?message=login");
  }
  failedLogins.delete(key);
  (await cookies()).set(sessionCookie, session.access_token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/admin",
    maxAge: Math.min(session.expires_in, 3600),
  });
  redirect("/admin");
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(sessionCookie)?.value;
  if (token) {
    try {
      await supabase("/auth/v1/logout", { method: "POST" }, "public", token);
    } catch { /* Always clear local cookie even if remote token already expired. */ }
  }
  jar.set(sessionCookie, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/admin",
    maxAge: 0,
  });
  redirect("/admin");
}

export async function review(form: FormData) {
  const admin = await adminUser();
  if (!admin) redirect("/admin?message=login");
  const ids = [...new Set(form.getAll("ids").map(String))];
  const decision = String(form.get("decision") ?? "");
  const category = String(form.get("category") ?? "");
  const reason = String(form.get("reason") ?? "").trim().slice(0, 300);
  const mirror = String(form.get("mirror") ?? "").trim();
  const idOk = (id: string) => /^[1-9]\d{0,14}$/.test(id);
  if (!ids.length || ids.length > 100 || ids.some((id) => !idOk(id)) || !["verified", "rejected", "pending"].includes(decision)
    || (category && !isCategory(category)) || (decision === "rejected" && !reason)
    || (mirror && (!idOk(mirror) || ids.includes(mirror) || ids.length !== 1 || decision !== "rejected"))) {
    redirect(returnTarget(form, "invalid"));
  }
  try {
    await supabase("/rest/v1/rpc/review_repositories", {
      method: "POST",
      body: JSON.stringify({
        ids,
        decision,
        new_category: category || null,
        reason: reason || null,
        reviewer: admin.id,
        canonical_id: mirror || null,
      }),
    }, "service");
  } catch {
    redirect(returnTarget(form, "error"));
  }
  redirect(returnTarget(form, "reviewed"));
}

export async function acceptAi(form: FormData) {
  const admin = await adminUser();
  if (!admin) redirect("/admin?message=login");
  const rawId = String(form.get("accept_id") ?? "").trim();
  if (!/^[1-9]\d{0,14}$/.test(rawId)) redirect(returnTarget(form, "invalid"));

  let outcome: "accepted" | "invalid" | "error" = "accepted";
  try {
    const rows = await supabase<QueueItem[]>(
      `/rest/v1/repositories?select=github_id,ai_status,ai_category,ai_evidence,prefilter_reason,model_id&github_id=eq.${rawId}&limit=1`,
      {},
      "service",
    );
    const row = rows[0];
    if (!row || !row.ai_status || (row.ai_status === "verified" && (!row.ai_category || !isCategory(row.ai_category)))) {
      outcome = "invalid";
    } else {
      const evidenceText = Array.isArray(row.ai_evidence) && row.ai_evidence[0]
        ? String(row.ai_evidence[0]).slice(0, 240)
        : (row.prefilter_reason ? `Prefilter: ${row.prefilter_reason}` : "Accepted AI recommendation");
      const reason = `Accepted AI (${row.model_id ?? "model"}): ${evidenceText}`.slice(0, 300);

      await supabase("/rest/v1/rpc/review_repositories", {
        method: "POST",
        body: JSON.stringify({
          ids: [rawId],
          decision: row.ai_status,
          new_category: row.ai_status === "verified" ? row.ai_category : null,
          reason,
          reviewer: admin.id,
          canonical_id: null,
        }),
      }, "service");
    }
  } catch {
    outcome = "error";
  }
  redirect(returnTarget(form, outcome));
}

export async function addRepository(form: FormData) {
  if (!await adminUser()) redirect("/admin?message=login");
  const raw = String(form.get("url") ?? "").trim();
  const match = /^https:\/\/github\.com\/([a-zA-Z0-9-]+)\/([a-zA-Z0-9_.-]+)\/?$/.exec(raw);
  if (!match || [".", ".."].includes(match[2])) redirect("/admin?message=invalid");
  const category = String(form.get("category") ?? "");
  if (!isCategory(category)) redirect("/admin?message=invalid");
  try {
    const token = process.env.GITHUB_TOKEN;
    const response = await fetch(`https://api.github.com/repos/${match[1]}/${match[2]}`, {
      headers: { Accept: "application/vnd.github+json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error("Repository unavailable");
    const repo = await response.json();
    if (repo.private || repo.fork || repo.is_template || !repo.id) throw new Error("Repository is not eligible");
    await supabase("/rest/v1/rpc/ingest_repositories", {
      method: "POST",
      body: JSON.stringify({
        items: [{
          github_id: repo.id,
          full_name: repo.full_name,
          description: repo.description,
          created_at: repo.created_at,
          category,
          evidence: { topics: repo.topics, default_branch: repo.default_branch, size: repo.size },
        }],
      }),
    }, "service");
  } catch {
    redirect("/admin?message=error");
  }
  redirect("/admin?message=added");
}
