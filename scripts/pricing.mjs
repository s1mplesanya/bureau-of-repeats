/**
 * Verified model pricing catalog (USD per 1M tokens, Dec 2026).
 * Sources: OpenAI API pricing & Google Gemini API pricing.
 * Can be overridden at runtime via custom pricing options so eval stays accurate
 * if providers adjust rates.
 */
export const MODEL_PRICING = {
  // OpenAI Direct API
  "openai:gpt-6-luna": {
    provider: "openai",
    model: "gpt-6-luna",
    inputPer1M: 0.10,
    cachedInputPer1M: 0.025,
    outputPer1M: 0.50,
    supportsReasoningEffort: true,
    defaultReasoningEffort: "low",
    notes: "High-volume, cost-sensitive classification & extraction",
  },
  "openai:gpt-6.1-terra": {
    provider: "openai",
    model: "gpt-6.1-terra",
    inputPer1M: 1.00,
    cachedInputPer1M: 0.25,
    outputPer1M: 5.00,
    supportsReasoningEffort: true,
    defaultReasoningEffort: "low",
    notes: "Mid-tier reasoning model; strong cascade fallback",
  },
  "openai:gpt-6.1-sol": {
    provider: "openai",
    model: "gpt-6.1-sol",
    inputPer1M: 2.00,
    cachedInputPer1M: 0.50,
    outputPer1M: 10.00,
    supportsReasoningEffort: true,
    defaultReasoningEffort: "low",
    notes: "High-accuracy agentic tier",
  },
  "openai:gpt-5.4-nano": {
    provider: "openai",
    model: "gpt-5.4-nano",
    inputPer1M: 0.20,
    cachedInputPer1M: 0.05,
    outputPer1M: 1.25,
    supportsReasoningEffort: true,
    defaultReasoningEffort: "low",
    notes: "Legacy GPT-5 nano tier",
  },
  "openai:gpt-5.4-mini": {
    provider: "openai",
    model: "gpt-5.4-mini",
    inputPer1M: 0.75,
    cachedInputPer1M: 0.19,
    outputPer1M: 4.50,
    supportsReasoningEffort: true,
    defaultReasoningEffort: "low",
    notes: "Legacy GPT-5 mini tier",
  },

  // Google Gemini Direct API
  "gemini:gemini-2.5-flash-lite": {
    provider: "gemini",
    model: "gemini-2.5-flash-lite",
    inputPer1M: 0.10,
    cachedInputPer1M: 0.025,
    outputPer1M: 0.40,
    supportsThinkingBudget: true,
    defaultThinkingBudget: 0,
    notes: "Ultra-cheap Flash-Lite with free AI Studio tier",
  },
  "gemini:gemini-3.1-flash-lite": {
    provider: "gemini",
    model: "gemini-3.1-flash-lite",
    inputPer1M: 0.25,
    cachedInputPer1M: 0.0625,
    outputPer1M: 1.50,
    supportsThinkingLevel: true,
    defaultThinkingLevel: "minimal",
    notes: "Modern Gemini 3.1 Flash-Lite tier",
  },
  "gemini:gemini-3.5-flash-lite": {
    provider: "gemini",
    model: "gemini-3.5-flash-lite",
    inputPer1M: 0.30,
    cachedInputPer1M: 0.075,
    outputPer1M: 2.00,
    supportsThinkingLevel: true,
    defaultThinkingLevel: "minimal",
    notes: "Latest Gemini 3.5 Flash-Lite tier (minimal thinking by default)",
  },
  "gemini:gemini-3.6-flash": {
    provider: "gemini",
    model: "gemini-3.6-flash",
    inputPer1M: 0.75,
    cachedInputPer1M: 0.1875,
    outputPer1M: 3.75,
    supportsThinkingLevel: true,
    defaultThinkingLevel: "low",
    notes: "Standard Flash tier for high-accuracy comparison / cascade",
  },
  "gemini:gemini-3.8-flash": {
    provider: "gemini",
    model: "gemini-3.8-flash",
    inputPer1M: 0.75,
    cachedInputPer1M: 0.1875,
    outputPer1M: 3.75,
    supportsThinkingLevel: true,
    defaultThinkingLevel: "low",
    notes: "Latest standard Flash tier",
  },
};

export function getModelSpec(provider, model) {
  const key = `${provider}:${model}`;
  if (Object.hasOwn(MODEL_PRICING, key)) return MODEL_PRICING[key];
  return {
    provider,
    model,
    inputPer1M: 0,
    cachedInputPer1M: 0,
    outputPer1M: 0,
    supportsReasoningEffort: provider === "openai" && /^(?:gpt-5|gpt-6|o[1-9])/i.test(model),
    defaultReasoningEffort: "low",
    supportsThinkingBudget: provider === "gemini",
    defaultThinkingBudget: 0,
    unknownPricing: true,
  };
}

/**
 * Computes exact USD cost for a single LLM invocation.
 * Accounts for cached input discount and reasoning/thinking tokens (billed as output).
 */
export function calculateCostUsd(provider, model, usage = {}, customPricing = null) {
  const spec = customPricing ?? getModelSpec(provider, model);
  const promptTokens = Math.max(0, Number(usage.input_tokens ?? 0));
  const cachedTokens = Math.min(promptTokens, Math.max(0, Number(usage.cached_input_tokens ?? 0)));
  const uncachedInput = promptTokens - cachedTokens;
  const outputTokens = Math.max(0, Number(usage.output_tokens ?? 0));
  const reasoningTokens = Math.max(0, Number(usage.reasoning_tokens ?? 0));
  // Note: OpenAI completion_tokens ALREADY includes reasoning_tokens; Gemini candidatesTokenCount does NOT include thoughtsTokenCount.
  // Callers normalize output_tokens to total billable output tokens, and track reasoning_tokens separately for observability.
  const billableOutput = usage.output_includes_reasoning === false ? outputTokens + reasoningTokens : outputTokens;

  const inputCost = (uncachedInput * spec.inputPer1M + cachedTokens * (spec.cachedInputPer1M ?? spec.inputPer1M)) / 1_000_000;
  const outputCost = (billableOutput * spec.outputPer1M) / 1_000_000;
  return Number((inputCost + outputCost).toFixed(8));
}

export function estimateCostPer1000(provider, model, { inputTokens = 1200, outputTokens = 200, cachedShare = 0.35, prefilterDropRate = 0 } = {}) {
  const cachedTokens = Math.round(inputTokens * cachedShare);
  const single = calculateCostUsd(provider, model, {
    input_tokens: inputTokens,
    cached_input_tokens: cachedTokens,
    output_tokens: outputTokens,
  });
  const llmCallsPer1000 = 1000 * (1 - prefilterDropRate);
  return Number((single * llmCallsPer1000).toFixed(4));
}
