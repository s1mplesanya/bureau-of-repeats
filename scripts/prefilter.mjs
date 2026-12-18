export const PREFILTER_VERSION = "prefilter-v1";

const VENDOR_DIRS = /(?:^|\/)(?:node_modules|vendor|\.git|\.github|\.vscode|\.idea|__pycache__|coverage|Pods|DerivedData)\//i;
const BUILD_DIRS = /(?:^|\/)(?:dist|build|out|\.next|\.nuxt|target|bin|obj)\//i;
const IGNORED_CONFIG_OR_TEST = /(?:\.config|\.test|\.spec|\.min|\.d)\.[a-z0-9]+$/i;
const SOURCE_EXTENSIONS = /\.(?:[cm]?[jt]sx?|vue|svelte|astro|html?|css|scss|sass|less|py|ipynb|dart|kt|kts|java|swift|m|mm|cs|fs|vb|go|rs|rb|php|c|h|cc|cpp|cxx|hpp|scala|clj|cljs|ex|exs|erl|lua|zig|r|jl|sh|bash|zsh|ps1|sql|qml|xaml|ejs|hbs|pug|jinja2?|njk|erb)$/i;
const EXECUTABLE_CODE_EXTENSIONS = /\.(?:[cm]?[jt]sx?|vue|svelte|astro|html?|py|ipynb|dart|kt|java|swift|m|mm|cs|fs|vb|go|rs|rb|php|c|h|cc|cpp|cxx|hpp|scala|clj|cljs|ex|exs|lua|zig|r|jl|sh|ps1|qml|ejs|hbs|pug|erb)$/i;
const ENTRYPOINT_HINTS = /(?:^|\/)(?:index|main|app|server|client|cli|program|page|layout|widget|dashboard|tracker|todo|habit|expense|budget)[^/]*$/i;

const EXPLICIT_NON_APP = /\b(?:awesome[-_ ]list|curated list of|official tutorial|boilerplate only|starter template only|scaffold only|coming soon\b.*\bno code)\b/i;

const CONFIRMED_PLATFORM_PATTERNS = [
  { platform: "google-ai-studio", pattern: /alt=["']GHBanner["']|ai\.studio\/apps|Run and deploy your AI Studio app/i },
  { platform: "lovable", pattern: /lovable\.dev\/projects|built with lovable|gptengineer\.app/i },
  { platform: "bolt", pattern: /stackblitz\.com\/~\/|bolt\.new/i },
  { platform: "v0", pattern: /v0\.dev\/chat|generated with v0/i },
  { platform: "replit", pattern: /replit\.com\/@|\.replit/i },
];

const SELF_DECLARED_AI_PATTERNS = [
  /\b(?:vibe[- ]?cod(?:ed|ing)|built with (?:claude|chatgpt|cursor|copilot|windsurf|gemini|ai)|created (?:with|by|using) (?:claude|chatgpt|cursor|ai|llm)|ai[- ]generated app)\b/i,
];

/**
 * Extracts source code files from a repository file list, filtering out
 * vendored directories, config files, and tests.
 * Prefers non-build directories, but falls back to unminified code inside
 * build/dist/out when a small repo only commits its app under e.g. build/app.js.
 */
export function extractSourceFiles(files = []) {
  const all = [];
  const executable = [];
  const buildAll = [];
  const buildExecutable = [];
  for (const file of files) {
    if (typeof file !== "string" || !file) continue;
    if (VENDOR_DIRS.test(file) || IGNORED_CONFIG_OR_TEST.test(file)) continue;
    const isBuildDir = BUILD_DIRS.test(file);
    if (SOURCE_EXTENSIONS.test(file)) {
      if (isBuildDir) buildAll.push(file);
      else all.push(file);
    }
    if (EXECUTABLE_CODE_EXTENSIONS.test(file)) {
      if (isBuildDir) buildExecutable.push(file);
      else executable.push(file);
    }
  }
  return {
    all: all.length > 0 ? all : buildAll,
    executable: executable.length > 0 ? executable : buildExecutable,
  };
}

/**
 * Prioritizes the most informative source paths for LLM context within a fixed cap.
 */
export function selectInformativeFiles(files = [], limit = 40) {
  const { all } = extractSourceFiles(files);
  const scored = all.map((path) => {
    let score = 0;
    if (ENTRYPOINT_HINTS.test(path)) score += 3;
    if (EXECUTABLE_CODE_EXTENSIONS.test(path)) score += 2;
    const depth = path.split("/").length;
    score -= depth * 0.25;
    return { path, score };
  });
  scored.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
  const selected = scored.slice(0, limit).map((item) => item.path);
  if (selected.length < limit) {
    for (const file of files) {
      if (selected.length >= limit) break;
      if (!selected.includes(file) && !VENDOR_DIRS.test(file) && !BUILD_DIRS.test(file)) selected.push(file);
    }
  }
  return selected;
}

/**
 * Deterministic detection of AI origin markers per AGENTS.md:
 * confirmed_platform | self_declared | unknown
 */
export function detectAiOrigin(row) {
  const evidence = row.evidence ?? {};
  const files = Array.isArray(evidence.files) ? evidence.files : [];
  const topics = Array.isArray(evidence.topics) ? evidence.topics : [];
  const text = [row.full_name ?? "", row.description ?? "", ...topics, evidence.readme ?? ""].join("\n");
  const fileList = files.join("\n");

  for (const { platform, pattern } of CONFIRMED_PLATFORM_PATTERNS) {
    if (pattern.test(text) || pattern.test(fileList)) {
      return { ai_origin: "confirmed_platform", signal: platform };
    }
  }
  for (const pattern of SELF_DECLARED_AI_PATTERNS) {
    if (pattern.test(text)) {
      return { ai_origin: "self_declared", signal: "text_declaration" };
    }
  }
  return { ai_origin: "unknown", signal: null };
}

/**
 * Stage 1 ($0) deterministic prefilter.
 * Designed for ~0% false rejections: only rejects provable non-apps
 * (deleted/private, forks/templates/archived, empty trees, zero code files,
 * explicit awesome-list / non-code scaffolds). Everything else passes to Stage 2 LLM.
 */
export function prefilter(row) {
  const evidence = row.evidence ?? {};
  const hasFilesSnapshot = Array.isArray(evidence.files);
  const files = hasFilesSnapshot ? evidence.files : [];
  const readme = typeof evidence.readme === "string" ? evidence.readme : "";
  const topics = Array.isArray(evidence.topics) ? evidence.topics : [];
  const size = typeof evidence.size === "number" ? evidence.size : null;
  const { all: sourceFiles, executable: executableFiles } = extractSourceFiles(files);
  const aiOrigin = detectAiOrigin(row);

  const stats = {
    size,
    has_files_snapshot: hasFilesSnapshot,
    total_files: files.length,
    source_files: sourceFiles.length,
    executable_files: executableFiles.length,
    readme_length: readme.length,
    ai_origin_hint: aiOrigin.ai_origin,
    ai_origin_signal: aiOrigin.signal,
  };

  if (evidence.unavailable === true) {
    return { pass: false, reason: "unavailable", evidence: "Repository is unavailable (deleted, private, or blocked).", stats };
  }

  if (row.fork === true || evidence.fork === true || row.is_template === true || evidence.is_template === true || row.archived === true || evidence.archived === true) {
    return { pass: false, reason: "fork_template_or_archived", evidence: "Repository is marked as fork, template, or archived.", stats };
  }

  if (evidence.empty_git_repo === true || (hasFilesSnapshot && files.length === 0)) {
    return { pass: false, reason: "empty_repo", evidence: "Repository git tree contains no files.", stats };
  }

  if (!hasFilesSnapshot && size === 0) {
    return { pass: false, reason: "empty_repo_metadata", evidence: "GitHub metadata reports repository size 0 KB.", stats };
  }

  if (hasFilesSnapshot && executableFiles.length === 0) {
    const detail = aiOrigin.signal === "google-ai-studio"
      ? "Only a generic Google AI Studio README/assets present, with no application source files."
      : `Repository contains ${files.length} file(s) but zero application source code files.`;
    return { pass: false, reason: "no_source_code", evidence: detail, stats };
  }

  const combinedText = [row.full_name ?? "", row.description ?? "", ...topics, readme].join(" ");
  if (EXPLICIT_NON_APP.test(combinedText) && executableFiles.length <= 2) {
    return { pass: false, reason: "explicit_non_app", evidence: "Metadata/README explicitly marks this as an awesome list, tutorial, or empty scaffold.", stats };
  }

  return { pass: true, reason: null, evidence: null, stats };
}
