import { NextRequest, NextResponse } from "next/server";
import { getDb, isStaffRole } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { hydrateMatches } from "@/lib/serializers";

export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.response) return auth.response;

  try {
    const sp = request.nextUrl.searchParams;
    const confidence = sp.get("confidence")?.trim().toUpperCase() || "";
    const status = sp.get("status")?.trim().toUpperCase() || "";
    const scope = sp.get("scope") || "mine";
    const isStaff = isStaffRole(auth.user.role);

    const where: string[] = [];
    const params: string[] = [];

    if (!(scope === "all" && isStaff)) {
      where.push("(lr.reporter_id = ? OR fr.reporter_id = ?)");
      params.push(auth.user.id, auth.user.id);
    }
    if (confidence === "HIGH" || confidence === "MEDIUM" || confidence === "LOW") {
      where.push("m.confidence = ?");
      params.push(confidence);
    }
    if (status === "SUGGESTED" || status === "CONFIRMED" || status === "DISMISSED") {
      where.push("m.status = ?");
      params.push(status);
    } else {
      where.push("m.status != 'DISMISSED'");
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT m.id, m.lost_report_id, m.found_report_id, m.score, m.confidence,
                m.breakdown_json, m.status, m.created_at, m.updated_at
         FROM matches m
         JOIN item_reports lr ON lr.id = m.lost_report_id
         JOIN item_reports fr ON fr.id = m.found_report_id
         ${whereSql}
         ORDER BY m.score DESC, m.updated_at DESC
         LIMIT 80`
      )
      .all(...params) as Parameters<typeof hydrateMatches>[0];

    const matches = hydrateMatches(rows, auth.user);
    return NextResponse.json({ matches });
  } catch (err) {
    console.error("[GET /api/matches]", err);
    return NextResponse.json(
      { error: "Failed to load matches." },
      { status: 500 }
    );
  }
}
