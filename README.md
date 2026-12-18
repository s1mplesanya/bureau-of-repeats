# Bureau of Repeats

**Live Observatory:** [bureau-of-repeats.vercel.app](https://bureau-of-repeats.vercel.app/) · [RU](https://bureau-of-repeats.vercel.app/ru) · [Methodology & Holdout Benchmarks](https://bureau-of-repeats.vercel.app/methodology)

Bilingual AI observatory tracking newly created public GitHub repositories for three evergreen categories – **habit trackers**, **expense trackers**, and **to-do lists** – published as a verifiable UTC daily ledger where every entry links directly to its GitHub source.

Built by [Alexandr Kokh](https://alexandrkokh.vercel.app/) ([`@s1mplesanya`](https://github.com/s1mplesanya)).

---

## Architecture & Two-Stage AI Pipeline

Instead of sending every raw GitHub search match straight to an LLM (expensive and noisy) or relying purely on keyword rules (high manual queue), hourly collection in GitHub Actions runs a cost-gated pipeline:

1. **Stage 1 – Deterministic Prefilter (`$0`, `scripts/prefilter.mjs`)**
   - Drops provable noise before any LLM call: forks, templates, archived/unavailable repos, empty trees, awesome-lists, and repos without executable source files.
   - Cuts **20.0%** of incoming candidates at zero token cost with **0 false negatives** on the 200-repo training split.
2. **Stage 2 – LLM Structured Output (`scripts/llm-classifier.mjs`, `scripts/prompts.mjs`)**
   - Classifies surviving candidates from bounded repository metadata, file tree, and README snippet using strict JSON Schema output (`status`, `category`, `confidence`, `evidence`, `summary_en`, `summary_ru`).
   - Escapes untrusted repository content boundaries (`</repo_data>`) and enforces a per-run cost circuit breaker (`LLM_MAX_RUN_COST_USD`).
3. **Stage 3 – Confidence Gate & Human-in-the-Loop (`/admin`)**
   - Auto-verification (`AUTO_VERIFY=1`) is guarded by a hard release gate (`scripts/auto-verify-gate.mjs`) requiring `>= 100` holdout examples and `>= 95%` precision.
   - Candidates with `confidence >= 0.80` auto-verify; borderline cases route to `/admin`, sorted by lowest confidence with model evidence and one-click accept/override + JSON export (`/admin/export`) for subsequent evaluation cycles.

---

## Holdout Evaluation (`N = 100`, Frozen Split)

Prompts (`cls-v1.1.0`) and prefilter (`prefilter-v1`) were tuned strictly on a `200`-repo training split while an isolated `100`-repo holdout remained locked until final verification ([`research/evals/latest-holdout.md`](research/evals/latest-holdout.md)):

| Configuration | Precision | Recall | F1 | Auto-Verify Precision (`>= 0.80`) | Manual `/admin` Queue | Est. Cost / 1k Repos |
|---|---:|---:|---:|---:|---:|---:|
| `rule-v1` (heuristic baseline) | 100.0% | 10.8% | 19.5% | – | 92.0% | $0.00 |
| **`openai:gpt-6-luna@low` (prod)** | **97.1%** | **91.9%** | **94.4%** | **98.0% (49/50)** | **25.0%** | **$0.13** (~$0.78/mo) |
| `cascade:gpt-6-luna -> gpt-6.1-terra` | 96.0% | 97.3% | 96.7% | 98.4% (`>= 0.75`) | 11.0% | $0.48 (~$2.87/mo) |

---

## Tech Stack & Security

- **App & UI:** Next.js (App Router), React, TypeScript, Tailwind CSS v4, custom Canvas 3D orbital stage, bilingual EN (`/`) & RU (`/ru`) dictionaries, dynamic OG/PNG cards (`/api/card/[locale]`).
- **Database & RLS:** Supabase PostgreSQL with Row-Level Security across all tables; public pages read exclusively through a scoped read-only `public.bureau_public()` RPC (service role never exposed to the client).
- **Admin Hardening:** Server-side Supabase Auth verification against fail-closed `ADMIN_USER_ID`, server-side JWT logout revocation, IP rate-limiting on login attempts, `Cache-Control: no-store`, CSP (`frame-ancestors 'none'`), and HSTS headers.
- **Automation:** Hourly GitHub Actions collector (`.github/workflows/collect.yml`) with GitHub Search pagination bisecting and per-run telemetry stored in PostgreSQL.

---

## Local Development & Verification

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Set `BUREAU_DEMO=1` in `.env.local` to preview with fixture data locally (ignored in production builds).

### Quality & Evaluation Commands

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run eval            # runs cached evaluation on training split (holdout locked by default)
```

For full production deployment steps (Supabase migrations, GitHub Actions secrets, Vercel Hobby), see [`docs/deploy-runbook.md`](docs/deploy-runbook.md).
