import { candidate, enrich, phrases, search } from "./github.mjs";
import { db } from "./database.mjs";
import { propose, version } from "./classify.mjs";
import { PREFILTER_VERSION } from "./prefilter.mjs";
import { PROMPT_VERSION } from "./prompts.mjs";
import { classifyCandidate } from "./llm-classifier.mjs";
import { parseConfigSpec } from "./eval.mjs";
import { checkAutoVerifyGate } from "./auto-verify-gate.mjs";

const now = new Date();
const end = Math.floor(+now / 1000) * 1000;
const midnight = Date.parse(now.toISOString().slice(0, 10));
const days = process.argv.includes("--backfill") || now.getUTCHours() === 0 ? 6 : 2;
const start = midnight - days * 86400000;
const aiEnabled = process.env.AI_CLASSIFY === "1";
const enrichLimit = Math.max(1, Math.min(100, Number.parseInt(process.env.ENRICH_LIMIT || (aiEnabled ? (days > 2 ? "50" : "30") : "15"), 10) || 15));
const verifyThreshold = Number(process.env.LLM_VERIFY_THRESHOLD || "0.80");
const rejectThreshold = Number(process.env.LLM_REJECT_THRESHOLD || "0.90");
const rawMaxCost = Number(process.env.LLM_MAX_RUN_COST_USD || "0.25");
const maxRunCostUsd = Number.isFinite(rawMaxCost) && rawMaxCost > 0 ? rawMaxCost : 0.25;

function resolveAiConfig() {
  const explicit = process.env.LLM_CONFIG;
  if (explicit) return parseConfigSpec(explicit, { cascadeThreshold: Number(process.env.LLM_CASCADE_THRESHOLD || "0.85") });
  const provider = process.env.LLM_PROVIDER || "openai";
  const model = process.env.LLM_MODEL || (provider === "gemini" ? "gemini-3.5-flash-lite" : "gpt-6-luna");
  const effort = process.env.LLM_REASONING_EFFORT || "";
  const spec = effort ? `${provider}:${model}@${effort}` : `${provider}:${model}`;
  return parseConfigSpec(spec);
}

const rows = new Map();
const [run] = await db("collection_runs", "POST", {
  started_at: new Date(end).toISOString(),
  window_start: new Date(start).toISOString(),
  window_end: new Date(end).toISOString(),
}, "return=representation");

let total = 0;
try {
  for (const [category, terms] of Object.entries(phrases)) {
    for (const term of terms) {
      for (const repo of await search(term, start, end)) {
        const prior = rows.get(repo.id);
        const matches = prior ? [...new Set([...prior.evidence.matches, category])] : [category];
        rows.set(repo.id, candidate(repo, matches));
      }
    }
  }
  const candidates = [...rows.values()];
  total = candidates.length;

  // Ingest freshly discovered candidates BEFORE querying pending queue so even
  // the very first run on an empty database enriches and classifies immediately.
  for (let i = 0; i < candidates.length; i += 250) {
    await db("rpc/ingest_repositories", "POST", { items: candidates.slice(i, i + 250) });
  }

  const aiConfig = aiEnabled ? resolveAiConfig() : null;
  let automated = false;
  if (process.env.AUTO_VERIFY === "1") {
    const gate = await checkAutoVerifyGate({
      mode: aiEnabled ? "ai" : "rule",
      configName: aiConfig?.name ?? null,
      verifyThreshold,
      promptVersion: PROMPT_VERSION,
    });
    automated = gate.passed;
    if (!automated) throw new Error(gate.reason);
  }

  const approved = [];
  const rejected = [];
  const aiRecords = [];
  const telemetry = {
    prefiltered_count: 0,
    llm_called_count: 0,
    estimated_cost_usd: 0,
    model_id: aiConfig?.name ?? version,
    prompt_version: aiEnabled ? PROMPT_VERSION : version,
  };

  const enrichedUpdates = [];
  {
    const selectFields = aiEnabled
      ? "github_id,full_name,description,created_at,category,evidence,classified_at"
      : "github_id,full_name,description,created_at,category,evidence";
    const queue = await db(`repositories?status=eq.pending&select=${selectFields}&order=created_at.desc&limit=1000`);
    const checked = queue.filter((row) => Object.hasOwn(row.evidence, "files"));
    const pending = queue.filter((row) => !Object.hasOwn(row.evidence, "files")).slice(0, enrichLimit);
    for (const row of pending) {
      try {
        const enrichedRow = await enrich(row);
        checked.push(enrichedRow);
        enrichedUpdates.push(enrichedRow);
      } catch (error) {
        console.warn("Skipping enrichment:", error.message);
        break;
      }
    }

    for (const row of checked) {
      if (!aiEnabled) {
        const category = propose(row);
        if (automated && category && approved.length < 100) approved.push({ id: row.github_id, category });
        continue;
      }

      if (row.classified_at) continue;
      if (telemetry.estimated_cost_usd >= maxRunCostUsd) {
        console.warn(`LLM spend cap reached ($${telemetry.estimated_cost_usd.toFixed(4)} >= $${maxRunCostUsd.toFixed(4)}); deferring remaining pending repos to next run.`);
        break;
      }
      try {
        const decision = await classifyCandidate(row, {
          ...aiConfig,
          verifyThreshold,
          rejectThreshold,
        });
        if (decision.stage === "prefilter") telemetry.prefiltered_count++;
        else telemetry.llm_called_count++;
        telemetry.estimated_cost_usd = Number((telemetry.estimated_cost_usd + decision.cost_usd).toFixed(6));

        aiRecords.push({
          github_id: row.github_id,
          ai_status: decision.status,
          ai_category: decision.category,
          ai_confidence: decision.confidence,
          ai_evidence: decision.evidence,
          summary_ru: decision.one_line_summary_ru || null,
          summary_en: decision.one_line_summary_en || null,
          prompt_version: decision.prompt_version,
          model_id: decision.model_id,
          prefilter_reason: decision.prefilter_reason,
          ai_coach: decision.ai_coach,
          ai_origin: decision.ai_origin,
        });

        if (automated) {
          if (decision.route === "auto_verified" && decision.category && approved.length < 100) {
            approved.push({ id: row.github_id, category: decision.category });
          } else if (decision.route === "auto_rejected" && rejected.length < 100) {
            rejected.push({
              id: row.github_id,
              reviewer: decision.stage === "prefilter" ? `prefilter:${PREFILTER_VERSION}` : `ai:${decision.model_id}`,
              reason: decision.evidence[0] ?? "Automated classifier rejection",
            });
          }
        }
      } catch (error) {
        console.warn(`Skipping AI classification for ${row.full_name}:`, error.message);
      }
    }
  }

  for (let i = 0; i < enrichedUpdates.length; i += 250) {
    await db("rpc/ingest_repositories", "POST", { items: enrichedUpdates.slice(i, i + 250) });
  }
  if (aiRecords.length > 0) {
    for (let i = 0; i < aiRecords.length; i += 250) {
      await db("rpc/record_ai_classifications", "POST", { items: aiRecords.slice(i, i + 250) });
    }
  }

  const finalizePayload = aiEnabled
    ? {
        run_id: run.id,
        candidate_count: total,
        approvals: approved,
        rule_version: `ai:${aiConfig.name}@${PROMPT_VERSION}`,
        rejections: rejected,
        telemetry,
      }
    : {
        run_id: run.id,
        candidate_count: total,
        approvals: approved,
        rule_version: version,
      };
  await db("rpc/finalize_collection", "POST", finalizePayload);
  console.log(
    aiEnabled
      ? `Collected ${total} candidates | prefiltered=${telemetry.prefiltered_count} | llm=${telemetry.llm_called_count} | cost=$${telemetry.estimated_cost_usd.toFixed(5)} | auto_verified=${approved.length} | auto_rejected=${rejected.length}`
      : `Collected ${total} candidates`,
  );
} catch (error) {
  await db(`collection_runs?id=eq.${run.id}`, "PATCH", {
    status: rows.size ? "partial" : "failed",
    completed_at: new Date().toISOString(),
    total: rows.size,
    detail: error.message.slice(0, 200),
  });
  console.error(error.message);
  process.exitCode = 1;
}
