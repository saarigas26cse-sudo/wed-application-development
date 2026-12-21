import { NextRequest, NextResponse } from "next/server";
import { getDb, isStaffRole } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { runGlobalMatcher, runMatcherForReport } from "@/lib/matcher";

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.response) return auth.response;

  try {
    let reportId: string | undefined;
    try {
      const body = await request.json();
      if (typeof body?.reportId === "string" && body.reportId.trim()) {
        reportId = body.reportId.trim();
      }
    } catch {
      // Empty body triggers global run for staff
    }

    const db = getDb();
    if (reportId) {
      const report = db
        .prepare("SELECT id, reporter_id FROM item_reports WHERE id = ?")
        .get(reportId) as { id: string; reporter_id: string } | undefined;
      if (!report) {
        return NextResponse.json({ error: "Report not found." }, { status: 404 });
      }
      if (report.reporter_id !== auth.user.id && !isStaffRole(auth.user.role)) {
        return NextResponse.json({ error: "Forbidden." }, { status: 403 });
      }
      const result = runMatcherForReport(reportId, { notify: true, db });
      return NextResponse.json({ scope: "report", ...result });
    }

    if (!isStaffRole(auth.user.role)) {
      // Regular users re-run matching across their own active reports only
      const ownReports = db
        .prepare(
          "SELECT id FROM item_reports WHERE reporter_id = ? AND status NOT IN ('RETURNED', 'CLOSED', 'ARCHIVED')"
        )
        .all(auth.user.id) as Array<{ id: string }>;
      let evaluated = 0;
      let matched = 0;
      let created = 0;
      for (const r of ownReports) {
        const res = runMatcherForReport(r.id, { notify: false, db });
        evaluated += res.evaluated;
        matched += res.matched;
        created += res.created;
      }
      return NextResponse.json({
        scope: "mine",
        pairsEvaluated: evaluated,
        matchesFound: matched,
        matchesCreated: created,
      });
    }

    const result = runGlobalMatcher({ notify: true, db });
    return NextResponse.json({ scope: "global", ...result });
  } catch (err) {
    console.error("[POST /api/matches/run]", err);
    return NextResponse.json(
      { error: "Matching engine run failed." },
      { status: 500 }
    );
  }
}
