import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function GET() {
  try {
    const db = getDb();
    const counts = db
      .prepare(
        `SELECT
           SUM(CASE WHEN type = 'LOST' AND status != 'ARCHIVED' THEN 1 ELSE 0 END) AS lost_count,
           SUM(CASE WHEN type = 'FOUND' AND status != 'ARCHIVED' THEN 1 ELSE 0 END) AS found_count,
           SUM(CASE WHEN status IN ('OPEN', 'MATCHED', 'UNDER_REVIEW') THEN 1 ELSE 0 END) AS active_count,
           SUM(CASE WHEN status IN ('CLAIMED', 'RETURNED') THEN 1 ELSE 0 END) AS resolved_count
         FROM item_reports`
      )
      .get() as {
      lost_count: number | null;
      found_count: number | null;
      active_count: number | null;
      resolved_count: number | null;
    };

    const matchCount = db
      .prepare("SELECT COUNT(*) AS cnt FROM matches WHERE status != 'DISMISSED'")
      .get() as { cnt: number };

    const highMatchCount = db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM matches WHERE confidence = 'HIGH' AND status != 'DISMISSED'"
      )
      .get() as { cnt: number };

    const topCategories = db
      .prepare(
        `SELECT category, COUNT(*) AS cnt
         FROM item_reports
         WHERE status != 'ARCHIVED'
         GROUP BY category
         ORDER BY cnt DESC
         LIMIT 6`
      )
      .all() as Array<{ category: string; cnt: number }>;

    return NextResponse.json({
      lostCount: counts.lost_count ?? 0,
      foundCount: counts.found_count ?? 0,
      activeCount: counts.active_count ?? 0,
      resolvedCount: counts.resolved_count ?? 0,
      matchCount: matchCount.cnt,
      highMatchCount: highMatchCount.cnt,
      topCategories,
    });
  } catch (err) {
    console.error("[GET /api/stats]", err);
    return NextResponse.json({ error: "Failed to load stats." }, { status: 500 });
  }
}
