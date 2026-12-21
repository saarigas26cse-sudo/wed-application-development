import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { computeAnswerSimilarity, generateId } from "@/lib/security";
import { createNotification, transitionReportStatus } from "@/lib/notifications";
import { createClaimSchema } from "@/lib/validation";
import type { ItemStatus } from "@/lib/constants";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.response) return auth.response;

  try {
    const { id: reportId } = await context.params;
    const db = getDb();

    const report = db
      .prepare(
        `SELECT id, reporter_id, type, title, status,
                verification_question_1, verification_answer_hash_1,
                verification_question_2, verification_answer_hash_2
         FROM item_reports WHERE id = ?`
      )
      .get(reportId) as
      | {
          id: string;
          reporter_id: string;
          type: "LOST" | "FOUND";
          title: string;
          status: ItemStatus;
          verification_question_1: string | null;
          verification_answer_hash_1: string | null;
          verification_question_2: string | null;
          verification_answer_hash_2: string | null;
        }
      | undefined;

    if (!report) {
      return NextResponse.json({ error: "Item report not found." }, { status: 404 });
    }
    if (report.type !== "FOUND") {
      return NextResponse.json(
        { error: "Ownership claims can only be submitted on FOUND item reports." },
        { status: 400 }
      );
    }
    if (report.reporter_id === auth.user.id) {
      return NextResponse.json(
        { error: "You cannot submit an ownership claim on your own report." },
        { status: 400 }
      );
    }
    if (["RETURNED", "CLOSED", "ARCHIVED"].includes(report.status)) {
      return NextResponse.json(
        { error: "This item report is no longer accepting claims." },
        { status: 400 }
      );
    }

    const existing = db
      .prepare(
        `SELECT id FROM claims
         WHERE report_id = ? AND claimant_id = ? AND status IN ('PENDING', 'MORE_INFO', 'APPROVED')`
      )
      .get(reportId, auth.user.id) as { id: string } | undefined;

    if (existing) {
      return NextResponse.json(
        { error: "You already have an active verification claim for this item." },
        { status: 409 }
      );
    }

    const body = await request.json();
    const parsed = createClaimSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid claim payload" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (report.verification_question_2 && !data.answer2?.trim()) {
      return NextResponse.json(
        { error: "Please answer both verification questions." },
        { status: 400 }
      );
    }

    // Compute private similarity hint against hashed owner answer(s)
    const scores: number[] = [];
    const s1 = computeAnswerSimilarity(data.answer1, report.verification_answer_hash_1);
    if (s1 !== null) scores.push(s1);
    if (data.answer2 && report.verification_answer_hash_2) {
      const s2 = computeAnswerSimilarity(data.answer2, report.verification_answer_hash_2);
      if (s2 !== null) scores.push(s2);
    }
    const answerMatchScore =
      scores.length > 0
        ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
        : null;

    const claimId = generateId("clm");
    db.prepare(
      `INSERT INTO claims (
        id, report_id, matched_report_id, claimant_id, answer_1, answer_2,
        proof_description, proof_media_id, answer_match_score, status,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', datetime('now'), datetime('now'))`
    ).run(
      claimId,
      reportId,
      data.matchedReportId || null,
      auth.user.id,
      data.answer1,
      data.answer2 || null,
      data.proofDescription,
      data.proofMediaId || null,
      answerMatchScore
    );

    if (report.status === "OPEN" || report.status === "MATCHED") {
      transitionReportStatus(
        {
          reportId,
          actorId: auth.user.id,
          toStatus: "UNDER_REVIEW",
          note: "Private ownership verification claim submitted.",
          notifyOwner: false,
        },
        db
      );
    }

    createNotification(
      {
        userId: report.reporter_id,
        type: "CLAIM_SUBMITTED",
        title: "New private ownership claim",
        message: `${auth.user.name} submitted private verification proof for "${report.title}". Review it securely in your Claims inbox.`,
        link: "/claims",
      },
      db
    );

    return NextResponse.json(
      {
        claim: {
          id: claimId,
          status: "PENDING",
          reportId,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/items/[id]/claims]", err);
    return NextResponse.json(
      { error: "Failed to submit ownership claim." },
      { status: 500 }
    );
  }
}
