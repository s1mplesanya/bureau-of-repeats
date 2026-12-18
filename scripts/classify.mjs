export const version = "tracker-v1";
const identities = {
  habit: /\b(?:habit[-_ ]track(?:er|ing)|streak[-_ ]tracker)\b/i,
  expense: /\b(?:expense|budget|spending)[-_ ]tracker\b/i,
  todo: /\b(?:todo|to[-_ ]do|task)[-_ ](?:app|tracker|list)\b/i,
};
export function propose(row) {
  const category = row.category;
  if (!Object.hasOwn(identities,category)) return null;
  const { readme="", files=[], topics=[] } = row.evidence;
  const identity = [row.full_name,row.description,...topics].join(" ");
  const supportingText = readme;
  if (!identities[category].test(identity) || !identities[category].test(supportingText)) return null;
  if (Object.entries(identities).some(([key,pattern])=>key!==category && pattern.test(identity))) return null;
  if (/\b(?:boilerplate|starter template|official tutorial|awesome list|scaffold only|coming soon)\b/i.test(identity+" "+supportingText)) return null;
  const source = files.filter(file => !/(?:^|\/)(?:node_modules|vendor|dist|build|tests?)\//i.test(file)
    && !/(?:\.config|\.test|\.spec|\.min)\./i.test(file) && /\.(?:tsx?|jsx?|vue|svelte|py|dart|kt|swift|cs|html)$/i.test(file));
  return source.length>=2 && /features|usage|install|screenshots|run locally|запуск|установк/i.test(supportingText) ? category : null;
}
export function evaluate(labels) {
  const holdout=labels.filter(row=>row.split==="holdout" && row.review);
  const predicted=holdout.filter(row=>propose(row));
  const correct=predicted.filter(row=>row.review.status==="verified" && row.review.category===propose(row)).length;
  return { reviewed:holdout.length, predicted:predicted.length, precision:predicted.length ? correct/predicted.length : null };
}
