import { NextRequest, NextResponse } from "next/server";
import { getDb, isStaffRole } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { mapMediaRow } from "@/lib/serializers";
import type { ClaimDTO } from "@/lib/types";
import type { ClaimStatus, ContactPreference, ItemStatus, ReportType, UserRole } from "@/lib/constants";

interface ClaimRow {
  id: string;
  report_id: string;
  report_title: string;
  report_type: ReportType;
  report_status: ItemStatus;
  report_owner_id: string;
  report_owner_name: string;
  report_owner_email: string;
  report_owner_phone: string | null;
  report_contact_preference: ContactPreference;
  report_q1: string | null;
  report_q2: string | null;
  primary_media_id: string | null;
  matched_report_id: string | null;
  claimant_id: string;
  claimant_name: string;
  claimant_role: UserRole;
  claimant_department: string | null;
  claimant_avatar_color: string;
  claimant_email: string;
  claimant_phone: string | null;
  answer_1: string;
  answer_2: string | null;
  proof_description: string;
  proof_media_id: string | null;
  answer_match_score: number | null;
  status: ClaimStatus;
  reviewer_id: string | null;
  reviewer_note: string | null;
  created_at: string;
  updated_at: string;
}

const BASE_CLAIM_SELECT = `
  SELECT
    c.id, c.report_id, c.matched_report_id, c.claimant_id,
    c.answer_1, c.answer_2, c.proof_description, c.proof_media_id,
    c.answer_match_score, c.status, c.reviewer_id, c.reviewer_note,
    c.created_at, c.updated_at,
    r.title AS report_title, r.type AS report_type, r.status AS report_status,
    r.reporter_id AS report_owner_id, r.contact_preference AS report_contact_preference,
    r.verification_question_1 AS report_q1, r.verification_question_2 AS report_q2,
    owner.name AS report_owner_name, owner.email AS report_owner_email, owner.phone AS report_owner_phone,
    claimant.name AS claimant_name, claimant.role AS claimant_role,
    claimant.department AS claimant_department, claimant.avatar_color AS claimant_avatar_color,
    claimant.email AS claimant_email, claimant.phone AS claimant_phone,
    (SELECT id FROM item_media m WHERE m.report_id = r.id AND m.is_private = 0
      ORDER BY m.is_primary DESC, m.created_at ASC LIMIT 1) AS primary_media_id
  FROM claims c
  JOIN item_reports r ON r.id = c.report_id
  JOIN users owner ON owner.id = r.reporter_id
  JOIN users claimant ON claimant.id = c.claimant_id
`;

export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.response) return auth.response;

  try {
    const scope = request.nextUrl.searchParams.get("scope") || "mine";
    const db = getDb();
    const isStaff = isStaffRole(auth.user.role);

    let where = "WHERE (c.claimant_id = ? OR r.reporter_id = ?)";
    let params: string[] = [auth.user.id, auth.user.id];

    if (scope === "submitted") {
      where = "WHERE c.claimant_id = ?";
      params = [auth.user.id];
    } else if (scope === "received") {
      where = "WHERE r.reporter_id = ?";
      params = [auth.user.id];
    } else if (scope === "all" && isStaff) {
      where = "";
      params = [];
    }

    const rows = db
      .prepare(`${BASE_CLAIM_SELECT} ${where} ORDER BY c.created_at DESC`)
      .all(...params) as unknown as ClaimRow[];

    const proofIds = rows
      .map((r) => r.proof_media_id)
      .filter((x): x is string => Boolean(x));
    const proofMap = new Map<string, ReturnType<typeof mapMediaRow>>();
    if (proofIds.length > 0) {
      const ph = proofIds.map(() => "?").join(",");
      const mediaRows = db
        .prepare(
          `SELECT id, report_id, uploader_id, file_name, mime_type, size_bytes,
                  caption, is_primary, is_private, created_at
           FROM item_media WHERE id IN (${ph})`
        )
        .all(...proofIds) as unknown as Array<Parameters<typeof mapMediaRow>[0]>;
      for (const m of mediaRows) {
        proofMap.set(m.id, mapMediaRow(m));
      }
    }

    const mapClaim = (row: ClaimRow): ClaimDTO => {
      const isReviewer = auth.user.id === row.report_owner_id || isStaff;
      const isApproved = row.status === "APPROVED";

      return {
        id: row.id,
        reportId: row.report_id,
        reportTitle: row.report_title,
        reportType: row.report_type,
        reportStatus: row.report_status,
        reportPrimaryMediaUrl: row.primary_media_id
          ? `/api/media/${row.primary_media_id}`
          : null,
        matchedReportId: row.matched_report_id,
        claimantId: row.claimant_id,
        claimant: {
          id: row.claimant_id,
          name: row.claimant_name,
          role: row.claimant_role,
          department: row.claimant_department,
          avatarColor: row.claimant_avatar_color,
          ...(isApproved || isStaff
            ? { email: row.claimant_email, phone: row.claimant_phone }
            : {}),
        },
        verificationQuestion1: row.report_q1,
        verificationQuestion2: row.report_q2,
        answer1: row.answer_1,
        answer2: row.answer_2,
        proofDescription: row.proof_description,
        proofMedia: row.proof_media_id ? proofMap.get(row.proof_media_id) ?? null : null,
        // Never leak the computed similarity score to the claimant — private to reviewer/staff!
        answerMatchScore: isReviewer ? row.answer_match_score : null,
        status: row.status,
        reviewerId: row.reviewer_id,
        reviewerNote: row.reviewer_note,
        ...(isApproved
          ? {
              ownerContact: {
                name: row.report_owner_name,
                preference: row.report_contact_preference,
                ...(row.report_contact_preference === "EMAIL_AFTER_APPROVAL" || isStaff
                  ? { email: row.report_owner_email }
                  : {}),
                ...(row.report_contact_preference === "PHONE_AFTER_APPROVAL" || isStaff
                  ? { phone: row.report_owner_phone }
                  : {}),
              },
            }
          : {}),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    };

    const claims = rows.map(mapClaim);
    return NextResponse.json({
      submitted: claims.filter((c) => c.claimantId === auth.user.id),
      received: claims.filter((c) =>
        rows.some((r) => r.id === c.id && r.report_owner_id === auth.user.id)
      ),
      all: isStaff ? claims : [],
    });
  } catch (err) {
    console.error("[GET /api/claims]", err);
    return NextResponse.json(
      { error: "Failed to load verification claims." },
      { status: 500 }
    );
  }
}
