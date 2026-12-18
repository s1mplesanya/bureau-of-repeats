import { createHash } from "node:crypto";
import { PREFILTER_VERSION, prefilter } from "./prefilter.mjs";
import {
  CLASSIFICATION_SCHEMA,
  PROMPT_VERSION,
  SYSTEM_PROMPT,
  buildUserPrompt,
  validateClassificationOutput,
} from "./prompts.mjs";
import { calculateCostUsd, getModelSpec } from "./pricing.mjs";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

function parseJsonResponse(text) {
  const trimmed = String(text ?? "").trim();
  if (!trimmed) throw new Error("Empty LLM response text");
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) return JSON.parse(fenced[1].trim());
    throw new Error(`Malformed JSON from LLM: ${trimmed.slice(0, 200)}`);
  }
}

async function fetchWithRetry(url, init, { fetchImpl = fetch, maxAttempts = 3, timeoutMs = 45000 } = {}) {
  let lastError = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const response = await fetchImpl(url, {
        ...init,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.ok) return response;
      const retryAfter = Number(response.headers.get("retry-after") || 0);
      const retryable = response.status === 429 || response.status >= 500;
      const bodyText = await response.text().catch(() => "");
      if (!retryable || attempt === maxAttempts - 1) {
        throw new Error(`LLM HTTP ${response.status}: ${bodyText.slice(0, 300)}`);
      }
      const waitMs = Math.max(retryAfter * 1000, 1000 * 2 ** attempt + Math.floor(Math.random() * 250));
      await sleep(Math.min(waitMs, 30000));
    } catch (error) {
      lastError = error;
      if (attempt === maxAttempts - 1 || (error.message && error.message.startsWith("LLM HTTP 4") && !error.message.startsWith("LLM HTTP 429"))) {
        throw error;
      }
      await sleep(1000 * 2 ** attempt);
    }
  }
  throw lastError ?? new Error("LLM request failed");
}

/**
 * Calls OpenAI Chat Completions API with Strict Structured Outputs (json_schema).
 * Respects GPT-6 / GPT-5 rule: omits `temperature` whenever `reasoning_effort` != "none".
 */
export async function callOpenAI({
  model = "gpt-6-luna",
  systemPrompt = SYSTEM_PROMPT,
  userPrompt,
  schema = CLASSIFICATION_SCHEMA,
  reasoningEffort,
  apiKey = process.env.OPENAI_API_KEY,
  baseUrl = process.env.OPENAI_BASE_URL || DEFAULT_OPENAI_BASE_URL,
  fetchImpl = fetch,
  timeoutMs = 45000,
}) {
  if (!apiKey) throw new Error("Missing OPENAI_API_KEY");
  const spec = getModelSpec("openai", model);
  const effort = reasoningEffort ?? (spec.supportsReasoningEffort ? spec.defaultReasoningEffort : undefined);

  const payload = {
    model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "repository_classification",
        strict: true,
        schema,
      },
    },
  };

  if (spec.supportsReasoningEffort && effort) {
    payload.reasoning_effort = effort;
    if (effort === "none") payload.temperature = 0;
  } else {
    payload.temperature = 0;
  }

  const start = performance.now();
  const response = await fetchWithRetry(
    `${baseUrl.replace(/\/$/, "")}/chat/completions`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
    },
    { fetchImpl, timeoutMs },
  );
  const data = await response.json();
  const latency_ms = Math.round(performance.now() - start);

  const choice = data.choices?.[0];
  const refusal = choice?.message?.refusal;
  if (refusal) throw new Error(`OpenAI refusal: ${refusal}`);
  const content = choice?.message?.content;
  const parsed = validateClassificationOutput(parseJsonResponse(content));

  const usageRaw = data.usage ?? {};
  const usage = {
    input_tokens: Number(usageRaw.prompt_tokens ?? 0),
    cached_input_tokens: Number(usageRaw.prompt_tokens_details?.cached_tokens ?? 0),
    output_tokens: Number(usageRaw.completion_tokens ?? 0),
    reasoning_tokens: Number(usageRaw.completion_tokens_details?.reasoning_tokens ?? 0),
    output_includes_reasoning: true,
  };
  const cost_usd = calculateCostUsd("openai", model, usage);

  return {
    output: parsed,
    usage,
    cost_usd,
    latency_ms,
    provider: "openai",
    model,
    model_id: `openai:${model}${effort ? `@${effort}` : ""}`,
  };
}

/**
 * Calls Google Gemini REST API with native Structured Outputs (responseJsonSchema).
 * Accounts for thoughtsTokenCount in billable output token calculation.
 */
export async function callGemini({
  model = "gemini-3.5-flash-lite",
  systemPrompt = SYSTEM_PROMPT,
  userPrompt,
  schema = CLASSIFICATION_SCHEMA,
  thinkingBudget,
  thinkingLevel,
  apiKey = process.env.GEMINI_API_KEY,
  baseUrl = process.env.GEMINI_BASE_URL || DEFAULT_GEMINI_BASE_URL,
  fetchImpl = fetch,
  timeoutMs = 45000,
}) {
  if (!apiKey) throw new Error("Missing GEMINI_API_KEY");
  const spec = getModelSpec("gemini", model);
  const level = thinkingLevel ?? (spec.supportsThinkingLevel ? spec.defaultThinkingLevel : undefined);
  const budget = thinkingBudget !== undefined
    ? Number(thinkingBudget)
    : (spec.supportsThinkingBudget ? spec.defaultThinkingBudget : undefined);

  const generationConfig = {
    responseMimeType: "application/json",
    responseJsonSchema: schema,
    temperature: 0,
  };
  if (level) {
    generationConfig.thinkingConfig = { thinkingLevel: String(level).toUpperCase() };
  } else if (budget !== undefined && Number.isFinite(budget)) {
    generationConfig.thinkingConfig = { thinkingBudget: budget };
  }

  const payload = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: "user", parts: [{ text: userPrompt }] }],
    generationConfig,
  };

  const start = performance.now();
  const endpoint = `${baseUrl.replace(/\/$/, "")}/models/${encodeURIComponent(model)}:generateContent`;
  const response = await fetchWithRetry(
    endpoint,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(payload),
    },
    { fetchImpl, timeoutMs },
  );
  const data = await response.json();
  const latency_ms = Math.round(performance.now() - start);

  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const textPart = parts.find((p) => typeof p.text === "string" && !p.thought) ?? parts.find((p) => typeof p.text === "string");
  if (!textPart?.text) {
    const finishReason = data.candidates?.[0]?.finishReason ?? "unknown";
    throw new Error(`Gemini returned empty text (finishReason=${finishReason})`);
  }
  const parsed = validateClassificationOutput(parseJsonResponse(textPart.text));

  const meta = data.usageMetadata ?? {};
  const usage = {
    input_tokens: Number(meta.promptTokenCount ?? 0),
    cached_input_tokens: Number(meta.cachedContentTokenCount ?? 0),
    output_tokens: Number(meta.candidatesTokenCount ?? 0),
    reasoning_tokens: Number(meta.thoughtsTokenCount ?? 0),
    output_includes_reasoning: false,
  };
  const cost_usd = calculateCostUsd("gemini", model, usage);

  const suffix = level ? `@${String(level).toLowerCase()}` : (budget !== undefined ? `@tb${budget}` : "");
  return {
    output: parsed,
    usage,
    cost_usd,
    latency_ms,
    provider: "gemini",
    model,
    model_id: `gemini:${model}${suffix}`,
  };
}

export function buildContentHash(row, promptVersion = PROMPT_VERSION) {
  const ev = row.evidence ?? {};
  const material = JSON.stringify({
    promptVersion,
    full_name: row.full_name ?? "",
    description: row.description ?? "",
    topics: ev.topics ?? [],
    files: ev.files ?? [],
    readme: (ev.readme ?? "").slice(0, 2500),
    size: ev.size ?? null,
    unavailable: ev.unavailable ?? false,
  });
  return createHash("sha256").update(material).digest("hex").slice(0, 16);
}

/**
 * Confidence gate routing:
 * - auto_verified: verified & confidence >= verifyThreshold
 * - auto_rejected: rejected & confidence >= rejectThreshold (or prefilter rejection)
 * - needs_review:  borderline -> /admin human-in-the-loop queue
 */
export function routeDecision(decision, { verifyThreshold = 0.85, rejectThreshold = 0.85 } = {}) {
  if (decision.stage === "prefilter") return "auto_rejected";
  if (decision.status === "verified" && decision.confidence >= verifyThreshold) return "auto_verified";
  if (decision.status === "rejected" && decision.confidence >= rejectThreshold) return "auto_rejected";
  return "needs_review";
}

async function invokeModelSpec(spec, userPrompt, deps = {}) {
  if (spec.provider === "openai") {
    return callOpenAI({
      model: spec.model,
      userPrompt,
      reasoningEffort: spec.reasoningEffort,
      apiKey: deps.openaiApiKey ?? process.env.OPENAI_API_KEY,
      baseUrl: deps.openaiBaseUrl ?? process.env.OPENAI_BASE_URL,
      fetchImpl: deps.fetchImpl ?? fetch,
      timeoutMs: deps.timeoutMs,
    });
  }
  if (spec.provider === "gemini") {
    return callGemini({
      model: spec.model,
      userPrompt,
      thinkingBudget: spec.thinkingBudget,
      thinkingLevel: spec.thinkingLevel,
      apiKey: deps.geminiApiKey ?? process.env.GEMINI_API_KEY,
      baseUrl: deps.geminiBaseUrl ?? process.env.GEMINI_BASE_URL,
      fetchImpl: deps.fetchImpl ?? fetch,
      timeoutMs: deps.timeoutMs,
    });
  }
  throw new Error(`Unsupported LLM provider: ${spec.provider}`);
}

/**
 * Full 2-stage (+ optional cascade) candidate classifier:
 * Stage 1: Deterministic $0 prefilter (optional, enabled by default)
 * Stage 2: Primary LLM with strict Structured Output
 * Stage 2b (optional): Escalate low-confidence predictions to a stronger fallback LLM
 * Stage 3: Confidence gate routing (auto_verified / auto_rejected / needs_review)
 */
export async function classifyCandidate(row, config, deps = {}) {
  const {
    provider,
    model,
    reasoningEffort,
    thinkingBudget,
    thinkingLevel,
    usePrefilter = true,
    fallback = null,
    cascadeThreshold = 0.85,
    verifyThreshold = 0.85,
    rejectThreshold = 0.85,
    cache = null,
  } = config;

  const t0 = performance.now();

  if (usePrefilter) {
    const pf = prefilter(row);
    if (!pf.pass) {
      const result = {
        status: "rejected",
        category: null,
        confidence: 1.0,
        evidence: [pf.evidence],
        one_line_summary_ru: "",
        one_line_summary_en: "",
        ai_coach: false,
        ai_origin: pf.stats.ai_origin_hint,
        stage: "prefilter",
        prefilter_reason: pf.reason,
        prompt_version: PROMPT_VERSION,
        model_id: PREFILTER_VERSION,
        escalated: false,
        usage: { input_tokens: 0, cached_input_tokens: 0, output_tokens: 0, reasoning_tokens: 0 },
        cost_usd: 0,
        latency_ms: Math.max(0, Math.round(performance.now() - t0)),
      };
      result.route = routeDecision(result, { verifyThreshold, rejectThreshold });
      return result;
    }
  }

  const userPrompt = buildUserPrompt(row);
  const contentHash = buildContentHash(row, PROMPT_VERSION);

  const runCached = async (spec) => {
    const specKey = `${spec.provider}:${spec.model}:${spec.reasoningEffort ?? ""}:${spec.thinkingLevel ?? ""}:${spec.thinkingBudget ?? ""}`;
    const cacheKey = `${row.github_id}:${PROMPT_VERSION}:${specKey}:${contentHash}`;
    if (cache && Object.hasOwn(cache, cacheKey)) {
      return { ...cache[cacheKey], cached: true };
    }
    const res = await invokeModelSpec(spec, userPrompt, deps);
    if (cache) cache[cacheKey] = res;
    return { ...res, cached: false };
  };

  const primaryRes = await runCached({ provider, model, reasoningEffort, thinkingBudget, thinkingLevel });
  let finalRes = primaryRes;
  let escalated = false;
  let totalCost = primaryRes.cost_usd;
  let totalLatency = primaryRes.latency_ms;
  const totalUsage = {
    input_tokens: primaryRes.usage.input_tokens,
    cached_input_tokens: primaryRes.usage.cached_input_tokens,
    output_tokens: primaryRes.usage.output_tokens,
    reasoning_tokens: primaryRes.usage.reasoning_tokens,
  };

  if (fallback && primaryRes.output.confidence < cascadeThreshold) {
    const secondaryRes = await runCached(fallback);
    finalRes = secondaryRes;
    escalated = true;
    totalCost = Number((totalCost + secondaryRes.cost_usd).toFixed(8));
    totalLatency += secondaryRes.latency_ms;
    totalUsage.input_tokens += secondaryRes.usage.input_tokens;
    totalUsage.cached_input_tokens += secondaryRes.usage.cached_input_tokens;
    totalUsage.output_tokens += secondaryRes.usage.output_tokens;
    totalUsage.reasoning_tokens += secondaryRes.usage.reasoning_tokens;
  }

  // Prefer deterministic confirmed_platform marker if LLM missed it
  const pfHints = prefilter(row).stats;
  const ai_origin = pfHints.ai_origin_hint === "confirmed_platform"
    ? "confirmed_platform"
    : finalRes.output.ai_origin;

  const result = {
    ...finalRes.output,
    ai_origin,
    stage: escalated ? "llm_cascade" : "llm",
    prefilter_reason: null,
    prompt_version: PROMPT_VERSION,
    model_id: escalated ? `${primaryRes.model_id}->${finalRes.model_id}` : finalRes.model_id,
    primary_model_id: primaryRes.model_id,
    escalated,
    usage: totalUsage,
    cost_usd: totalCost,
    latency_ms: totalLatency,
  };
  result.route = routeDecision(result, { verifyThreshold, rejectThreshold });
  return result;
}
