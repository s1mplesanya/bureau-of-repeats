import { writeFile } from "node:fs/promises";
import { github, candidate, phrases } from "./github.mjs";

const day=new Date(Date.now()-7*86400000).toISOString().slice(0,10);
const labels=[];
const seen=new Set();
for (const [category,terms] of Object.entries(phrases)) {
  const q=`"${terms[0]}" in:name,description is:public archived:false fork:false template:false created:>=${day}`;
  for (let page=1;page<=5;page++) {
    const result=await github("/search/repositories?"+new URLSearchParams({q,sort:"created",order:"desc",per_page:"100",page:String(page)}));
    if (result.incomplete_results) throw new Error("Incomplete sample search");
    for (const repo of result.items) {
      if (seen.has(repo.id) || repo.private || repo.fork || repo.is_template || repo.archived) continue;
      seen.add(repo.id);
      labels.push({...candidate(repo,[category]),review:null});
      if (labels.filter(row=>row.category===category).length===100) break;
    }
    if (labels.filter(row=>row.category===category).length===100) break;
  }
}
if (labels.length!==300) throw new Error(`Expected 300 unique candidates, got ${labels.length}`);
const ranked=[...labels].sort((a,b)=>((a.github_id*2654435761)>>>0)-((b.github_id*2654435761)>>>0));
const holdout=new Set(ranked.slice(0,100).map(row=>row.github_id));
const records=labels.map(row=>({...row,split:holdout.has(row.github_id)?"holdout":"training"}));
await writeFile(new URL("../research/github-labels.json",import.meta.url),JSON.stringify(records,null,2)+"\n",{flag:"wx"});
console.log(`Saved ${records.length} candidates`);
