import "server-only";

import { categories, type Category } from "./imprint";
export { categories, type Category };
export type Entry = {
  github_id: number;
  full_name: string;
  description: string | null;
  category: Category;
  created_at: string;
  ai_coach: boolean;
  summary_ru?: string | null;
  summary_en?: string | null;
};
export type Day = { day: string; updated_at: string | null; total: number } & Record<Category, number>;
export type PipelineStatus = {
  status: string;
  last_run_at: string | null;
  last_success_at: string | null;
  candidates: number | null;
  prefiltered_count?: number | null;
  llm_called_count?: number | null;
  auto_verified_count?: number | null;
  auto_rejected_count?: number | null;
  estimated_cost_usd?: number | string | null;
  model_id?: string | null;
  prompt_version?: string | null;
};
export type Bulletin = { days: Day[]; rows: Entry[]; matches: number; pipeline?: PipelineStatus | null; demo?: boolean; unavailable?: boolean };
export type Query = Record<string, string | string[] | undefined>;

export function utcDay(date = new Date()) { return date.toISOString().slice(0, 10); }
export function shiftDay(day: string, offset: number) {
  return utcDay(new Date(Date.parse(day) + offset * 86400000));
}
export function isDay(value: string) {
  const parsed = new Date(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(+parsed) && utcDay(parsed) === value;
}
export function isCategory(value: string): value is Category {
  return categories.some(category => value === category);
}
export function first(value: Query[string]) { return typeof value === "string" ? value : ""; }
export function filters(query: Query) {
  const anchor = utcDay();
  const date = first(query.date);
  const category = first(query.category);
  const page = Number(first(query.page));
  return {
    anchor,
    target: isDay(date) && date >= shiftDay(anchor, -6) && date <= anchor ? date : null,
    category: isCategory(category) ? category : null,
    search: first(query.q).trim().slice(0, 100) || null,
    page: Number.isInteger(page) && page > 0 ? Math.min(page, 10000) : 0,
  };
}

export async function supabase<T>(path: string, options: RequestInit = {}, role: "public" | "service" = "public", token?: string): Promise<T> {
  const url = process.env.SUPABASE_URL;
  const key = role === "service" ? process.env.SUPABASE_SERVICE_ROLE_KEY : process.env.SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase is not configured");
  const response = await fetch(new URL(path, url), {
    ...options, cache: "no-store", signal: AbortSignal.timeout(10000),
    headers: { apikey: key, Authorization: `Bearer ${token ?? key}`, "Content-Type": "application/json", ...options.headers },
  });
  if (!response.ok) throw new Error(`Supabase request failed (${response.status})`);
  const body = await response.text();
  return (body ? JSON.parse(body) : undefined) as T;
}

function emptyDays(anchor: string): Day[] {
  return Array.from({ length: 7 }, (_, i) => ({ day: shiftDay(anchor, -i), updated_at: null, total: 0, habit: 0, expense: 0, todo: 0 }));
}

export async function bulletin(query: Query = {}, anchorDay = utcDay()): Promise<Bulletin> {
  const f = { ...filters(query), anchor: anchorDay };
  if (process.env.NODE_ENV === "development" && process.env.BUREAU_DEMO === "1") {
    const days = emptyDays(f.anchor).map((day, index) => ({
      ...day, updated_at: new Date().toISOString(), habit: 56-index, expense: 38-index, todo: 62-index, total: 156-index*3,
    }));
    const rows = days.flatMap(day => categories.flatMap(category => Array.from({ length: day[category] }, (_, i): Entry => ({
      github_id: Number(day.day.replaceAll("-", "")) * 1000 + categories.indexOf(category) * 100 + i,
      full_name: `demo/${category}-${i+1}`, description: null, category, ai_coach: false,
      created_at: `${day.day}T00:00:00Z`,
    })))).filter(row => (!f.target || row.created_at.startsWith(f.target))
      && (!f.category || row.category === f.category) && (!f.search || row.full_name.includes(f.search.toLowerCase())));
    return { days, rows: rows.slice(f.page * 25, (f.page + 1) * 25), matches: rows.length, demo: true };
  }
  try {
    return await supabase<Bulletin>("/rest/v1/rpc/bureau_public", {
      method: "POST", body: JSON.stringify({ anchor: f.anchor, target: f.target, category_filter: f.category, search_term: f.search, page_index: f.page }),
    });
  } catch {
    return { days: emptyDays(f.anchor), rows: [], matches: 0, unavailable: true };
  }
}

export function repoLink(fullName: string) {
  return "https://github.com/" + fullName.split("/").map(encodeURIComponent).join("/");
}

export function weekSummary(days: Day[], anchor: string) {
  const from = shiftDay(anchor, -6);
  const covered = days.filter(day => day.day >= from && day.day <= anchor && day.updated_at);
  return { from, to: anchor, coverage: covered.length, total: covered.reduce((sum, day) => sum + day.total, 0) };
}
