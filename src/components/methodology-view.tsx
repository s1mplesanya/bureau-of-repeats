import type { Bulletin } from "@/lib/data";
import { formatPct, holdoutBenchmark } from "@/lib/eval-report";
import { dictionaries, type Locale } from "@/messages/dictionaries";

function hoursSince(timestamp: string) {
  return (Date.now() - Date.parse(timestamp)) / 3600000;
}

function formatUtcStamp(timestamp: string) {
  return timestamp.replace("T", " ").slice(0, 16) + " UTC";
}

function formatUsd(value: number | string | null | undefined, digits = 2) {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return "$0.00";
  return `$${n.toFixed(digits)}`;
}

export function MethodologyView({ locale, data }: { locale: Locale; data: Bulletin }) {
  const d = dictionaries[locale];
  const m = d.methodologyPage;
  const bench = holdoutBenchmark;
  const prod = bench.production;
  const prod80 = bench.productionAt80;
  const base = bench.baseline;
  const cascade = bench.cascade;

  const pipeline = data.pipeline ?? null;
  const lastSuccess = pipeline?.last_success_at ?? data.days.find((day) => day.updated_at)?.updated_at ?? null;
  const isLive = Boolean(lastSuccess && !data.demo && !data.unavailable);
  const isDelayed = Boolean(isLive && lastSuccess && hoursSince(lastSuccess) >= 3);
  const statusKind = !isLive ? "idle" : isDelayed ? "delayed" : "live";
  const statusText = statusKind === "live" ? m.statusLive : statusKind === "delayed" ? m.statusDelayed : m.statusIdle;

  const activeThreshold = Number(process.env.LLM_VERIFY_THRESHOLD || "0.80");
  const thresholdPct = Number.isFinite(activeThreshold) && activeThreshold > 0 && activeThreshold <= 1
    ? `${Math.round(activeThreshold * 100)}%`
    : "80%";

  const configNameMap: Record<string, string> = m.configLabels;
  const displayConfigs = bench.configs.filter((c) => c.config !== "prefilter+rule-v1");
  const sweepPoints = prod.threshold_sweep.filter((pt) => [0.7, 0.75, 0.8, 0.85, 0.9].includes(pt.threshold));

  return (
    <article className="wrap inner method-page">
      <header className="method-hero">
        <p className="overline">{d.name} · {bench.prompt_version} · {bench.prefilter_version}</p>
        <h1>{d.methodology}</h1>
        <p className="method-subtitle">{m.subtitle}</p>
      </header>

      <section className="method-status" aria-label={m.statusTitle}>
        <div className="method-status-item">
          <span className="method-label">{m.statusTitle}</span>
          <strong className={`method-badge method-badge-${statusKind}`}>
            <i aria-hidden="true" />
            {statusText}
          </strong>
        </div>
        <div className="method-status-item">
          <span className="method-label">{m.lastSuccess}</span>
          <strong>{isLive && lastSuccess ? formatUtcStamp(lastSuccess) : "—"}</strong>
        </div>
        <div className="method-status-item">
          <span className="method-label">{m.activeConfig}</span>
          <strong className="method-mono">
            {pipeline?.model_id ?? prod.config} · {pipeline?.prompt_version ?? bench.prompt_version}
          </strong>
        </div>
        <div className="method-status-item">
          <span className="method-label">{m.gateThreshold}</span>
          <strong className="method-mono">≥ {thresholdPct}</strong>
        </div>
        {isLive && pipeline && typeof pipeline.candidates === "number" && (
          <div className="method-status-item method-status-wide">
            <span className="method-label">{m.lastRunBreakdown}</span>
            <span className="method-mono">
              {m.lastRunSummary(
                pipeline.candidates,
                pipeline.prefiltered_count ?? 0,
                pipeline.llm_called_count ?? 0,
                pipeline.auto_verified_count ?? 0,
                formatUsd(pipeline.estimated_cost_usd, 4),
              )}
            </span>
          </div>
        )}
      </section>

      <section className="method-kpis" aria-label={m.evalTitle}>
        <div className="method-kpi">
          <span className="method-label">{m.kpiPrecisionLabel}</span>
          <strong>{formatPct(prod80?.auto_verified_precision ?? prod.precision)}</strong>
          <small>{m.kpiPrecisionNote(bench.evaluated_count)}</small>
        </div>
        <div className="method-kpi">
          <span className="method-label">{m.kpiRecallLabel}</span>
          <strong>{formatPct(prod.recall)}</strong>
          <small>{m.kpiRecallNote(formatPct(base.recall), formatPct(cascade?.recall))}</small>
        </div>
        <div className="method-kpi">
          <span className="method-label">{m.kpiPrefilterLabel}</span>
          <strong>{formatPct(prod.prefilter_rate)}</strong>
          <small>{m.kpiPrefilterNote}</small>
        </div>
        <div className="method-kpi">
          <span className="method-label">{m.kpiCostLabel}</span>
          <strong>{formatUsd(prod.cost_per_1000, 2)}</strong>
          <small>{m.kpiCostNote(formatUsd(prod.monthly_200_day, 2))}</small>
        </div>
      </section>

      <section className="section">
        <h2>{m.archTitle}</h2>
        <p className="method-lead">{m.archLead}</p>
        <ol className="pipeline-flow">
          {m.archSteps.map((step) => (
            <li key={step.tag} className="pipeline-step">
              <span className="overline">{step.tag}</span>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="section">
        <h2>{m.evalTitle}</h2>
        <p className="method-lead">
          {m.evalLead(bench.prompt_version, bench.prefilter_version, bench.created_at.slice(0, 10))}
        </p>

        <div className="table-scroll" tabIndex={0} role="region" aria-label={m.evalTitle}>
          <table className="method-table">
            <thead>
              <tr>
                <th scope="col">{m.evalCols.config}</th>
                <th scope="col">{m.evalCols.precision}</th>
                <th scope="col">{m.evalCols.recall}</th>
                <th scope="col">{m.evalCols.f1}</th>
                <th scope="col">{m.evalCols.prefilter}</th>
                <th scope="col">{m.evalCols.latency}</th>
                <th scope="col">{m.evalCols.cost1k}</th>
                <th scope="col">{m.evalCols.monthly}</th>
              </tr>
            </thead>
            <tbody>
              {displayConfigs.map((row) => {
                const isProd = row.config === prod.config;
                return (
                  <tr key={row.config} className={isProd ? "method-row-highlight" : undefined}>
                    <th scope="row">{configNameMap[row.config] ?? row.config}</th>
                    <td>{formatPct(row.precision)}</td>
                    <td>{formatPct(row.recall)}</td>
                    <td><strong>{formatPct(row.f1)}</strong></td>
                    <td>{formatPct(row.prefilter_rate)}</td>
                    <td className="method-mono">{row.p50_ms} / {row.p95_ms}</td>
                    <td className="method-mono">{formatUsd(row.cost_per_1000, 4)}</td>
                    <td className="method-mono">{formatUsd(row.monthly_200_day, 2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <h3 className="method-subheading">{m.sweepTitle}</h3>
        <div className="table-scroll" tabIndex={0} role="region" aria-label={m.sweepTitle}>
          <table className="method-table">
            <thead>
              <tr>
                <th scope="col">{m.sweepCols.threshold}</th>
                <th scope="col">{m.sweepCols.autoVer}</th>
                <th scope="col">{m.sweepCols.precision}</th>
                <th scope="col">{m.sweepCols.coverage}</th>
                <th scope="col">{m.sweepCols.queue}</th>
                <th scope="col">{m.sweepCols.gate}</th>
              </tr>
            </thead>
            <tbody>
              {sweepPoints.map((pt) => {
                const isSelected = Math.abs(pt.threshold - 0.8) < 1e-6;
                return (
                  <tr key={pt.threshold} className={isSelected ? "method-row-highlight" : undefined}>
                    <th scope="row" className="method-mono">≥ {pt.threshold.toFixed(2)}</th>
                    <td>{pt.auto_verified}</td>
                    <td><strong>{formatPct(pt.auto_verified_precision)}</strong></td>
                    <td>{formatPct(pt.auto_verified_coverage)}</td>
                    <td>{pt.human_review_count} ({formatPct(pt.human_review_rate)})</td>
                    <td>{pt.meets_95_gate ? m.gatePass : m.gateFail}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p className="method-footnote">{m.datasetNote}</p>
      </section>

      <section className="section">
        <h2>{m.rulesTitle}</h2>
        <div className="method-rules">
          {d.method.map(([title, body]) => (
            <section key={title} className="method-rule-card">
              <h3>{title}</h3>
              <p>{body}</p>
            </section>
          ))}
        </div>
      </section>
    </article>
  );
}
