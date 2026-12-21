import { NextRequest, NextResponse } from "next/server";
import { getDb, isStaffRole } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { createNotification } from "@/lib/notifications";
import { updateMatchSchema } from "@/lib/validation";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.response) return auth.response;

  try {
    const { id } = await context.params;
    const db = getDb();
    const row = db
      .prepare(
        `SELECT m.id, m.lost_report_id, m.found_report_id, m.score,
                lr.reporter_id AS lost_owner, lr.title AS lost_title,
                fr.reporter_id AS found_owner, fr.title AS found_title
         FROM matches m
         JOIN item_reports lr ON lr.id = m.lost_report_id
         JOIN item_reports fr ON fr.id = m.found_report_id
         WHERE m.id = ?`
      )
      .get(id) as
      | {
          id: string;
          lost_report_id: string;
          found_report_id: string;
          score: number;
          lost_owner: string;
          lost_title: string;
          found_owner: string;
          found_title: string;
        }
      | undefined;

    if (!row) {
      return NextResponse.json({ error: "Match not found." }, { status: 404 });
    }

    const canUpdate =
      auth.user.id === row.lost_owner ||
      auth.user.id === row.found_owner ||
      isStaffRole(auth.user.role);
    if (!canUpdate) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const body = await request.json();
    const parsed = updateMatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid match status." }, { status: 400 });
    }

    db.prepare(
      "UPDATE matches SET status = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(parsed.data.status, id);

    if (parsed.data.status === "CONFIRMED") {
      const otherUser =
        auth.user.id === row.lost_owner ? row.found_owner : row.lost_owner;
      if (otherUser !== auth.user.id) {
        createNotification(
          {
            userId: otherUser,
            type: "MATCH_FOUND",
            title: "Match confirmed by counterpart",
            message: `Someone confirmed the ${Math.round(row.score)}% match between "${row.lost_title}" and "${row.found_title}". Proceed to private ownership verification.`,
            link: `/items/${row.found_report_id}`,
          },
          db
        );
      }
    }

    return NextResponse.json({ ok: true, status: parsed.data.status });
  } catch (err) {
    console.error("[PATCH /api/matches/[id]]", err);
    return NextResponse.json(
      { error: "Failed to update match status." },
      { status: 500 }
    );
  }
}
