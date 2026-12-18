import { NextResponse } from "next/server";
import { supabase } from "@/lib/data";
import { buildHumanFeedbackRecords, type QueueItem, type ReviewHistoryRow } from "../helpers";
import { adminUser } from "../session";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await adminUser();
  if (!admin) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const history = await supabase<ReviewHistoryRow[]>(
      "/rest/v1/review_history?select=id,github_id,reviewed_at,reviewer,previous_status,status,category,reason&order=reviewed_at.desc,id.desc&limit=500",
      {},
      "service",
    );
    const humanIds = [...new Set(
      history
        .filter((h) => !h.reviewer.startsWith("rule:") && !h.reviewer.startsWith("ai:") && !h.reviewer.startsWith("prefilter:"))
        .map((h) => h.github_id),
    )].slice(0, 200);

    if (humanIds.length === 0) {
      return new NextResponse("[]\n", {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": 'attachment; filename="bureau-human-feedback.json"',
          "Cache-Control": "no-store",
        },
      });
    }

    const idFilter = `(${humanIds.join(",")})`;
    let repos: QueueItem[];
    try {
      repos = await supabase<QueueItem[]>(
        `/rest/v1/repositories?select=github_id,full_name,description,created_at,category,status,evidence,ai_status,ai_category,ai_confidence,model_id,prompt_version&github_id=in.${idFilter}`,
        {},
        "service",
      );
    } catch {
      repos = await supabase<QueueItem[]>(
        `/rest/v1/repositories?select=github_id,full_name,description,created_at,category,status,evidence&github_id=in.${idFilter}`,
        {},
        "service",
      );
    }

    const records = buildHumanFeedbackRecords(history, repos);
    return new NextResponse(JSON.stringify(records, null, 2) + "\n", {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="bureau-human-feedback.json"',
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to export feedback records" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
