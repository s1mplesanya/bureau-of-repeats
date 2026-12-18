import Link from "next/link";
import { BrandMark } from "@/components/shell";
import { categories, first, repoLink, supabase, type Query } from "@/lib/data";
import { dictionaries } from "@/messages/dictionaries";
import { acceptAi, addRepository, login, logout, review } from "./actions";
import {
  buildAdminHref,
  confidencePercent,
  confidenceTier,
  formatUsd,
  normalizeAdminQuery,
  resolveVerifyThreshold,
  type AdminSort,
  type AdminStatus,
  type AdminView,
  type CollectionRun,
  type QueueItem,
} from "./helpers";
import { adminUser } from "./session";

export const dynamic = "force-dynamic";

const dict = dictionaries.ru;
const t = dict.admin;
const labels = dict.categories;

async function fetchQueue(params: { status: AdminStatus; view: AdminView; sort: AdminSort; page: number; threshold: number }) {
  const { status, view, sort, page, threshold } = params;
  const extendedSelect = "github_id,full_name,description,created_at,category,status,evidence,ai_coach,ai_origin,ai_status,ai_category,ai_confidence,ai_evidence,summary_ru,summary_en,prompt_version,model_id,prefilter_reason,classified_at";
  const baseSelect = "github_id,full_name,description,created_at,category,status,evidence,ai_coach,ai_origin";

  const order = status === "pending" && sort === "confidence"
    ? "ai_confidence.asc.nullslast,created_at.desc,github_id.desc"
    : "created_at.desc,github_id.desc";

  let filter = `status=eq.${status}`;
  if (status === "pending" && view === "borderline") {
    filter += `&ai_confidence=lt.${threshold}&ai_status=not.is.null`;
  } else if (status === "pending" && view === "unclassified") {
    filter += "&ai_status=is.null";
  }

  try {
    const rows = await supabase<QueueItem[]>(
      `/rest/v1/repositories?select=${extendedSelect}&${filter}&order=${order}&limit=41&offset=${page * 40}`,
      {},
      "service",
    );
    return { ok: true as const, rows, aiSchemaReady: true };
  } catch {
    try {
      const rows = await supabase<QueueItem[]>(
        `/rest/v1/repositories?select=${baseSelect}&status=eq.${status}&order=created_at.desc,github_id.desc&limit=41&offset=${page * 40}`,
        {},
        "service",
      );
      return { ok: true as const, rows, aiSchemaReady: false };
    } catch {
      return { ok: false as const, rows: [] as QueueItem[], aiSchemaReady: true };
    }
  }
}

async function fetchRuns() {
  const extended = "id,started_at,status,total,detail,prefiltered_count,llm_called_count,auto_verified_count,auto_rejected_count,estimated_cost_usd,model_id,prompt_version";
  const base = "id,started_at,status,total,detail";
  try {
    const rows = await supabase<CollectionRun[]>(`/rest/v1/collection_runs?select=${extended}&order=id.desc&limit=10`, {}, "service");
    return { ok: true as const, rows, aiSchemaReady: true };
  } catch {
    try {
      const rows = await supabase<CollectionRun[]>(`/rest/v1/collection_runs?select=${base}&order=id.desc&limit=10`, {}, "service");
      return { ok: true as const, rows, aiSchemaReady: false };
    } catch {
      return { ok: false as const, rows: [] as CollectionRun[], aiSchemaReady: true };
    }
  }
}

export default async function Admin({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const messageKey = first(query.message) as keyof typeof t.messages;
  const message = Object.hasOwn(t.messages, messageKey) ? t.messages[messageKey] : undefined;

  if (!await adminUser()) {
    return (
      <main className="wrap inner admin-login-wrap">
        <div className="admin-login-card">
          <Link className="brand" href="/">
            <BrandMark />
            <span>{dict.name}</span>
          </Link>
          <h1>{t.loginTitle}</h1>
          {message && <p className="admin-banner admin-banner-warn" role="status">{message}</p>}
          <form className="admin-login-form" action={login}>
            <label>{t.email}<input type="email" name="email" required autoComplete="username" /></label>
            <label>{t.password}<input type="password" name="password" required autoComplete="current-password" /></label>
            <button className="button primary">{t.signIn}</button>
          </form>
          <Link className="admin-back-link" href="/">{t.backToSite}</Link>
        </div>
      </main>
    );
  }

  const threshold = resolveVerifyThreshold();
  const nav = normalizeAdminQuery({
    status: first(query.status),
    view: first(query.view),
    sort: first(query.sort),
    page: first(query.page),
  });

  const [queueRes, runsRes] = await Promise.all([
    fetchQueue({ ...nav, threshold }),
    fetchRuns(),
  ]);

  const rows = queueRes.rows;
  const runs = runsRes.rows;
  const aiSchemaReady = queueRes.aiSchemaReady && runsRes.aiSchemaReady;

  const totalPrefiltered = runs.reduce((sum, r) => sum + (r.prefiltered_count ?? 0), 0);
  const totalLlm = runs.reduce((sum, r) => sum + (r.llm_called_count ?? 0), 0);
  const totalCost = runs.reduce((sum, r) => sum + Number(r.estimated_cost_usd ?? 0), 0);

  return (
    <main className="wrap inner">
      <div className="admin-head">
        <div>
          <h1>{t.title}</h1>
          <p className="muted">
            {t.thresholdLabel}: <strong>{Math.round(threshold * 100)}%</strong>
          </p>
        </div>
        <div className="admin-head-actions">
          <Link className="button" href="/">{t.backToSite}</Link>
          <a className="button" href="/admin/export">{t.exportFeedback}</a>
          <form action={logout}><button className="button">{t.signOut}</button></form>
        </div>
      </div>

      {message && <p className="admin-banner" role="status">{message}</p>}
      {!aiSchemaReady && <p className="admin-banner admin-banner-warn" role="status">{t.migrationNotice}</p>}

      {runsRes.ok && runs.length > 0 && aiSchemaReady && (
        <section className="admin-stats" aria-label={t.runsTitle}>
          <div className="admin-stat-card"><span>{t.summaryTotalRuns}</span><strong>{runs.length}</strong></div>
          <div className="admin-stat-card"><span>{t.summaryPrefiltered}</span><strong>{totalPrefiltered}</strong></div>
          <div className="admin-stat-card"><span>{t.summaryLlmCalls}</span><strong>{totalLlm}</strong></div>
          <div className="admin-stat-card"><span>{t.summaryCost}</span><strong>{formatUsd(totalCost)}</strong></div>
        </section>
      )}

      <section className="section">
        <h2>{t.addTitle}</h2>
        <form action={addRepository} className="filters">
          <label>{t.githubUrl}<input required type="url" name="url" placeholder="https://github.com/owner/repo" /></label>
          <label>{dict.category}
            <select name="category">
              {categories.map((cat) => <option key={cat} value={cat}>{labels[cat]}</option>)}
            </select>
          </label>
          <button className="button primary">{t.addButton}</button>
        </form>
      </section>

      <section className="section">
        <h2>{t.queueTitle}</h2>
        <nav className="pagination" aria-label={t.queueTitle}>
          {(["pending", "verified", "rejected"] as const).map((key) => (
            <a
              className={key === nav.status ? "button primary" : "button"}
              key={key}
              href={buildAdminHref({ status: key, sort: key === "pending" ? nav.sort : undefined })}
              aria-current={key === nav.status ? "page" : undefined}
            >
              {t.tabs[key]}
            </a>
          ))}
        </nav>

        {nav.status === "pending" && aiSchemaReady && (
          <div className="admin-subcontrols">
            <div className="pagination">
              {(["borderline", "all", "unclassified"] as const).map((v) => (
                <a
                  key={v}
                  className={v === nav.view ? "admin-chip active" : "admin-chip"}
                  href={buildAdminHref({ status: "pending", view: v, sort: nav.sort })}
                  aria-current={v === nav.view ? "true" : undefined}
                >
                  {t.views[v]}
                </a>
              ))}
            </div>
            <div className="pagination">
              {(["confidence", "newest"] as const).map((s) => (
                <a
                  key={s}
                  className={s === nav.sort ? "admin-chip active" : "admin-chip"}
                  href={buildAdminHref({ status: "pending", view: nav.view, sort: s })}
                  aria-current={s === nav.sort ? "true" : undefined}
                >
                  {t.sorts[s]}
                </a>
              ))}
            </div>
          </div>
        )}

        {!queueRes.ok ? (
          <p role="alert">{t.queueError}</p>
        ) : rows.length === 0 ? (
          <p>{t.queueEmpty}</p>
        ) : (
          <form action={review}>
            <input type="hidden" name="return_status" value={nav.status} />
            <input type="hidden" name="return_view" value={nav.view} />
            <input type="hidden" name="return_sort" value={nav.sort} />
            <input type="hidden" name="return_page" value={String(nav.page)} />

            <div className="filters admin-toolbar">
              <label>{dict.category}
                <select name="category">
                  <option value="">{t.keepCategory}</option>
                  {categories.map((cat) => <option key={cat} value={cat}>{labels[cat]}</option>)}
                </select>
              </label>
              <label>{t.rejectReason}<input name="reason" maxLength={300} /></label>
              <label>{t.mirrorId}<input name="mirror" inputMode="numeric" pattern="[0-9]+" /></label>
              <button className="button primary" name="decision" value="verified">{t.approve}</button>
              <button className="button" name="decision" value="rejected">{t.reject}</button>
              <button className="button" name="decision" value="pending">{t.returnPending}</button>
            </div>

            <ul className="entries admin-entries">
              {rows.slice(0, 40).map((row) => {
                const tier = confidenceTier(row.ai_confidence, threshold);
                const evidenceItems = Array.isArray(row.ai_evidence) ? row.ai_evidence : [];
                const originBadge = row.ai_origin && row.ai_origin !== "unknown" ? t.aiOriginLabels[row.ai_origin] : "";
                const canAcceptAi = nav.status === "pending"
                  && Boolean(row.ai_status)
                  && (row.ai_status === "rejected" || Boolean(row.ai_category));

                return (
                  <li key={row.github_id} className="admin-entry">
                    <div className="admin-entry-body">
                      <div className="admin-entry-top">
                        <label className="admin-entry-title">
                          <input type="checkbox" name="ids" value={row.github_id} />
                          <span>{row.full_name}</span>
                        </label>
                        <time dateTime={row.created_at}>{row.created_at.slice(0, 10)} UTC</time>
                      </div>

                      <p className="admin-meta">
                        <a href={repoLink(row.full_name)} target="_blank" rel="noreferrer">{t.openGithub}</a>
                        {" · "}ID {row.github_id}
                        {" · "}{row.category ? labels[row.category] : t.noCategory}
                        {typeof row.evidence?.size === "number" ? ` · ${row.evidence.size} KB` : ""}
                        {row.ai_coach ? ` · ${dict.aiCoach}` : ""}
                        {originBadge ? ` · ${originBadge}` : ""}
                      </p>

                      {row.description && <p className="admin-desc">{row.description}</p>}

                      {row.ai_status ? (
                        <div className={`admin-ai-box admin-ai-${tier}`}>
                          <div className="admin-ai-head">
                            <span className={`admin-pill admin-pill-${row.ai_status}`}>
                              {row.prefilter_reason
                                ? `${t.aiPrefilter}: ${row.prefilter_reason}`
                                : row.ai_status === "verified"
                                  ? `${t.aiVerdictVerified}${row.ai_category ? ` · ${labels[row.ai_category]}` : ""}`
                                  : t.aiVerdictRejected}
                            </span>
                            <span className={`admin-pill admin-conf-${tier}`}>
                              {confidencePercent(row.ai_confidence)}
                              {tier === "borderline" ? ` · ${t.aiBorderline}` : ""}
                            </span>
                            {(row.model_id || row.prompt_version) && (
                              <span className="admin-model-meta">
                                {[row.model_id, row.prompt_version].filter(Boolean).join(" · ")}
                              </span>
                            )}
                            {canAcceptAi && (
                              <button
                                type="submit"
                                formAction={acceptAi}
                                name="accept_id"
                                value={row.github_id}
                                className="admin-accept-btn"
                              >
                                {t.acceptAi}
                              </button>
                            )}
                          </div>

                          {evidenceItems.length > 0 && (
                            <ul className="admin-evidence-list" aria-label={t.aiEvidenceTitle}>
                              {evidenceItems.map((fact, idx) => <li key={idx}>{fact}</li>)}
                            </ul>
                          )}

                          {(row.summary_ru || row.summary_en) && (
                            <div className="admin-summaries">
                              {row.summary_ru && <p><strong>{t.aiSummaryRu}:</strong> {row.summary_ru}</p>}
                              {row.summary_en && <p><strong>{t.aiSummaryEn}:</strong> {row.summary_en}</p>}
                            </div>
                          )}
                        </div>
                      ) : aiSchemaReady ? (
                        <p className="admin-model-meta">{t.aiNoScore}</p>
                      ) : null}

                      {(row.evidence?.readme || row.evidence?.files?.length) && (
                        <details className="admin-raw">
                          <summary>{t.inspectData}</summary>
                          {row.evidence.readme && <p>{row.evidence.readme}</p>}
                          {row.evidence.files?.length ? <p className="admin-files">{row.evidence.files.join(" · ")}</p> : null}
                        </details>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </form>
        )}

        <div className="pagination">
          {nav.page > 0 && (
            <a className="button" href={buildAdminHref({ ...nav, page: nav.page - 1 })}>{dict.previous}</a>
          )}
          {rows.length > 40 && (
            <a className="button" href={buildAdminHref({ ...nav, page: nav.page + 1 })}>{dict.next}</a>
          )}
        </div>
      </section>

      <section className="section">
        <h2>{t.runsTitle}</h2>
        {!runsRes.ok ? (
          <p role="alert">{t.runsError}</p>
        ) : runs.length === 0 ? (
          <p>{t.runsEmpty}</p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{t.runCols.started}</th>
                  <th>{t.runCols.status}</th>
                  <th>{t.runCols.candidates}</th>
                  {aiSchemaReady && (
                    <>
                      <th>{t.runCols.prefilter}</th>
                      <th>{t.runCols.llm}</th>
                      <th>{t.runCols.auto}</th>
                      <th>{t.runCols.cost}</th>
                      <th>{t.runCols.model}</th>
                    </>
                  )}
                  <th>{t.runCols.detail}</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((run) => (
                  <tr key={run.id}>
                    <td>{run.started_at.replace("T", " ").slice(0, 19)}</td>
                    <td>{run.status}</td>
                    <td>{run.total ?? "—"}</td>
                    {aiSchemaReady && (
                      <>
                        <td>{run.prefiltered_count ?? 0}</td>
                        <td>{run.llm_called_count ?? 0}</td>
                        <td>{run.auto_verified_count ?? 0} / {run.auto_rejected_count ?? 0}</td>
                        <td>{formatUsd(run.estimated_cost_usd)}</td>
                        <td>{run.model_id ?? "—"}</td>
                      </>
                    )}
                    <td>{run.detail ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
