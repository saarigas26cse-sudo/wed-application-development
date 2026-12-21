import { NextRequest, NextResponse } from "next/server";
import { getDb, isStaffRole } from "@/lib/db";
import { getSessionUser, requireAuth } from "@/lib/auth";
import { hashVerificationAnswer } from "@/lib/security";
import { transitionReportStatus } from "@/lib/notifications";
import { runMatcherForReport } from "@/lib/matcher";
import { fetchReportById, hydrateMatches } from "@/lib/serializers";
import { updateReportSchema } from "@/lib/validation";
import type { ItemStatus } from "@/lib/constants";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const viewer = await getSessionUser();
    const item = fetchReportById(id, viewer);
    if (!item) {
      return NextResponse.json({ error: "Item report not found." }, { status: 404 });
    }

    const db = getDb();
    const isOwner = viewer?.id === item.reporterId;
    const isStaff = isStaffRole(viewer?.role);

    const eventsRaw = db
      .prepare(
        `SELECT e.id, e.report_id, e.actor_id, COALESCE(u.name, 'Matching Engine') AS actor_name,
                e.from_status, e.to_status, e.note, e.created_at
         FROM status_events e
         LEFT JOIN users u ON u.id = e.actor_id
         WHERE e.report_id = ?
         ORDER BY e.created_at DESC`
      )
      .all(id) as Array<{
      id: string;
      report_id: string;
      actor_id: string | null;
      actor_name: string;
      from_status: ItemStatus | null;
      to_status: ItemStatus;
      note: string | null;
      created_at: string;
    }>;

    const statusEvents = eventsRaw.map((e) => ({
      id: e.id,
      reportId: e.report_id,
      actorId: e.actor_id,
      actorName: e.actor_name,
      fromStatus: e.from_status,
      toStatus: e.to_status,
      note: e.note,
      createdAt: e.created_at,
    }));

    // Suggested matches visible to everyone on summary level (excluding dismissed unless staff)
    const matchRows = db
      .prepare(
        `SELECT id, lost_report_id, found_report_id, score, confidence, breakdown_json,
                status, created_at, updated_at
         FROM matches
         WHERE (lost_report_id = ? OR found_report_id = ?)
           ${isStaff ? "" : "AND status != 'DISMISSED'"}
         ORDER BY score DESC
         LIMIT 10`
      )
      .all(id, id) as Parameters<typeof hydrateMatches>[0];

    const matches = hydrateMatches(matchRows, viewer);

    // Check viewer's own existing claim if signed in
    let myClaim: { id: string; status: string; reviewerNote: string | null } | null = null;
    if (viewer && !isOwner) {
      const c = db
        .prepare(
          `SELECT id, status, reviewer_note
           FROM claims
           WHERE report_id = ? AND claimant_id = ? AND status != 'WITHDRAWN'
           ORDER BY created_at DESC LIMIT 1`
        )
        .get(id, viewer.id) as
        | { id: string; status: string; reviewer_note: string | null }
        | undefined;
      if (c) {
        myClaim = { id: c.id, status: c.status, reviewerNote: c.reviewer_note };
      }
    }

    // If owner or staff, also return pending claim count
    const pendingClaimsRow =
      isOwner || isStaff
        ? (db
            .prepare(
              "SELECT COUNT(*) AS cnt FROM claims WHERE report_id = ? AND status IN ('PENDING', 'MORE_INFO')"
            )
            .get(id) as { cnt: number })
        : { cnt: 0 };

    return NextResponse.json({
      item,
      statusEvents,
      matches,
      myClaim,
      permissions: {
        canEdit: isOwner || isStaff,
        canReviewClaims: isOwner || isStaff,
        canClaim: Boolean(viewer && !isOwner && item.type === "FOUND" && !["RETURNED", "CLOSED", "ARCHIVED"].includes(item.status)),
      },
      pendingClaimsCount: pendingClaimsRow.cnt,
    });
  } catch (err) {
    console.error("[GET /api/items/[id]]", err);
    return NextResponse.json(
      { error: "Failed to load item report." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.response) return auth.response;

  try {
    const { id } = await context.params;
    const db = getDb();
    const existing = db
      .prepare("SELECT id, reporter_id, status FROM item_reports WHERE id = ?")
      .get(id) as { id: string; reporter_id: string; status: ItemStatus } | undefined;

    if (!existing) {
      return NextResponse.json({ error: "Item report not found." }, { status: 404 });
    }
    if (existing.reporter_id !== auth.user.id && !isStaffRole(auth.user.role)) {
      return NextResponse.json(
        { error: "You do not have permission to edit this report." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = updateReportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update payload" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const sets: string[] = [];
    const values: Array<string | number | null> = [];

    const mapField: Array<[keyof typeof data, string]> = [
      ["title", "title"],
      ["description", "description"],
      ["category", "category"],
      ["brand", "brand"],
      ["color", "color"],
      ["secondaryColor", "secondary_color"],
      ["serialOrIdHint", "serial_or_id_hint"],
      ["distinguishingMarks", "distinguishing_marks"],
      ["locationZone", "location_zone"],
      ["locationDetail", "location_detail"],
      ["incidentDate", "incident_date"],
      ["incidentTime", "incident_time"],
      ["rewardAmount", "reward_amount"],
      ["verificationQuestion1", "verification_question_1"],
      ["verificationQuestion2", "verification_question_2"],
      ["contactPreference", "contact_preference"],
    ];

    for (const [key, col] of mapField) {
      if (data[key] !== undefined) {
        sets.push(`${col} = ?`);
        const val = data[key];
        values.push(val === "" ? null : (val as string | number | null));
      }
    }

    if (data.verificationAnswer1) {
      sets.push("verification_answer_hash_1 = ?");
      values.push(hashVerificationAnswer(data.verificationAnswer1));
    }
    if (data.verificationAnswer2) {
      sets.push("verification_answer_hash_2 = ?");
      values.push(hashVerificationAnswer(data.verificationAnswer2));
    }

    if (sets.length > 0) {
      sets.push("updated_at = datetime('now')");
      db.prepare(`UPDATE item_reports SET ${sets.join(", ")} WHERE id = ?`).run(
        ...values,
        id
      );
    }

    if (data.status && data.status !== existing.status) {
      transitionReportStatus(
        {
          reportId: id,
          actorId: auth.user.id,
          toStatus: data.status,
          note: data.statusNote || "Updated by reporter.",
        },
        db
      );
    }

    const matchSummary = runMatcherForReport(id, { notify: true, db });
    const item = fetchReportById(id, auth.user);
    return NextResponse.json({ item, matchSummary });
  } catch (err) {
    console.error("[PATCH /api/items/[id]]", err);
    return NextResponse.json(
      { error: "Failed to update report." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.response) return auth.response;

  try {
    const { id } = await context.params;
    const db = getDb();
    const existing = db
      .prepare("SELECT id, reporter_id FROM item_reports WHERE id = ?")
      .get(id) as { id: string; reporter_id: string } | undefined;

    if (!existing) {
      return NextResponse.json({ error: "Item report not found." }, { status: 404 });
    }
    if (existing.reporter_id !== auth.user.id && !isStaffRole(auth.user.role)) {
      return NextResponse.json(
        { error: "You do not have permission to delete this report." },
        { status: 403 }
      );
    }

    db.prepare("DELETE FROM item_reports WHERE id = ?").run(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/items/[id]]", err);
    return NextResponse.json(
      { error: "Failed to delete report." },
      { status: 500 }
    );
  }
}
