import { NextRequest, NextResponse } from "next/server";
import { getDb, isStaffRole } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { createNotification, transitionReportStatus } from "@/lib/notifications";
import { reviewClaimSchema } from "@/lib/validation";
import type { ClaimStatus } from "@/lib/constants";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.response) return auth.response;

  try {
    const { id } = await context.params;
    const db = getDb();

    const claim = db
      .prepare(
        `SELECT c.id, c.report_id, c.matched_report_id, c.claimant_id, c.status,
                r.reporter_id AS owner_id, r.title AS report_title
         FROM claims c
         JOIN item_reports r ON r.id = c.report_id
         WHERE c.id = ?`
      )
      .get(id) as
      | {
          id: string;
          report_id: string;
          matched_report_id: string | null;
          claimant_id: string;
          status: ClaimStatus;
          owner_id: string;
          report_title: string;
        }
      | undefined;

    if (!claim) {
      return NextResponse.json({ error: "Claim not found." }, { status: 404 });
    }

    const body = await request.json();
    const parsed = reviewClaimSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid claim decision." },
        { status: 400 }
      );
    }

    const { decision, reviewerNote } = parsed.data;
    const isClaimant = auth.user.id === claim.claimant_id;
    const isReviewer = auth.user.id === claim.owner_id || isStaffRole(auth.user.role);

    if (decision === "WITHDRAWN") {
      if (!isClaimant && !isStaffRole(auth.user.role)) {
        return NextResponse.json({ error: "Forbidden." }, { status: 403 });
      }
    } else if (!isReviewer) {
      return NextResponse.json(
        { error: "Only the item reporter or a moderator can review this claim." },
        { status: 403 }
      );
    }

    db.prepare(
      `UPDATE claims
       SET status = ?, reviewer_id = ?, reviewer_note = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(decision, auth.user.id, reviewerNote || null, id);

    if (decision === "APPROVED") {
      transitionReportStatus(
        {
          reportId: claim.report_id,
          actorId: auth.user.id,
          toStatus: "CLAIMED",
          note: "Private ownership verification approved. Ready for handoff.",
          notifyOwner: false,
        },
        db
      );

      // Automatically reject competing pending claims on the same item
      const competitors = db
        .prepare(
          `SELECT id, claimant_id FROM claims
           WHERE report_id = ? AND id != ? AND status IN ('PENDING', 'MORE_INFO')`
        )
        .all(claim.report_id, id) as Array<{ id: string; claimant_id: string }>;

      for (const comp of competitors) {
        db.prepare(
          `UPDATE claims
           SET status = 'REJECTED', reviewer_id = ?, reviewer_note = 'Another claimant verified ownership.', updated_at = datetime('now')
           WHERE id = ?`
        ).run(auth.user.id, comp.id);
        createNotification(
          {
            userId: comp.claimant_id,
            type: "CLAIM_DECISION",
            title: "Claim closed",
            message: `Another claimant completed ownership verification for "${claim.report_title}".`,
            link: "/claims",
          },
          db
        );
      }

      if (claim.matched_report_id) {
        db.prepare(
          `UPDATE matches SET status = 'CONFIRMED', updated_at = datetime('now')
           WHERE lost_report_id = ? AND found_report_id = ?`
        ).run(claim.matched_report_id, claim.report_id);
        transitionReportStatus(
          {
            reportId: claim.matched_report_id,
            actorId: auth.user.id,
            toStatus: "CLAIMED",
            note: "Linked found item claim approved.",
            notifyOwner: false,
          },
          db
        );
      }
    } else if (decision === "REJECTED" || decision === "WITHDRAWN") {
      const remaining = db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM claims
           WHERE report_id = ? AND status IN ('PENDING', 'MORE_INFO', 'APPROVED')`
        )
        .get(claim.report_id) as { cnt: number };
      if (remaining.cnt === 0) {
        const matchCnt = db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM matches
             WHERE (lost_report_id = ? OR found_report_id = ?) AND status != 'DISMISSED'`
          )
          .get(claim.report_id, claim.report_id) as { cnt: number };
        transitionReportStatus(
          {
            reportId: claim.report_id,
            actorId: auth.user.id,
            toStatus: matchCnt.cnt > 0 ? "MATCHED" : "OPEN",
            note: "No active claims remaining.",
            notifyOwner: false,
          },
          db
        );
      }
    }

    if (decision !== "WITHDRAWN") {
      createNotification(
        {
          userId: claim.claimant_id,
          type: "CLAIM_DECISION",
          title: `Claim ${decision.replace("_", " ").toLowerCase()}`,
          message: `Your ownership claim for "${claim.report_title}" is now ${decision.replace("_", " ")}${reviewerNote ? `: ${reviewerNote}` : "."}`,
          link: "/claims",
        },
        db
      );
    }

    return NextResponse.json({ ok: true, status: decision });
  } catch (err) {
    console.error("[PATCH /api/claims/[id]]", err);
    return NextResponse.json(
      { error: "Failed to update claim decision." },
      { status: 500 }
    );
  }
}
