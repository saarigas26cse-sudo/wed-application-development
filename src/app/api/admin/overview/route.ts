import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireStaff } from "@/lib/auth";

export async function GET() {
  const auth = await requireStaff();
  if (auth.response) return auth.response;

  try {
    const db = getDb();
    const totals = db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM users) AS users,
           (SELECT COUNT(*) FROM item_reports) AS reports,
           (SELECT COUNT(*) FROM item_reports WHERE type = 'LOST') AS lost_reports,
           (SELECT COUNT(*) FROM item_reports WHERE type = 'FOUND') AS found_reports,
           (SELECT COUNT(*) FROM item_media) AS media_files,
           (SELECT COUNT(*) FROM matches WHERE status != 'DISMISSED') AS matches,
           (SELECT COUNT(*) FROM claims WHERE status IN ('PENDING', 'MORE_INFO')) AS open_claims,
           (SELECT COUNT(*) FROM claims WHERE status = 'APPROVED') AS approved_claims`
      )
      .get() as Record<string, number>;

    const byStatus = db
      .prepare(
        `SELECT status, COUNT(*) AS count
         FROM item_reports
         GROUP BY status
         ORDER BY count DESC`
      )
      .all() as Array<{ status: string; count: number }>;

    const byZone = db
      .prepare(
        `SELECT location_zone AS zone, COUNT(*) AS count
         FROM item_reports
         GROUP BY location_zone
         ORDER BY count DESC
         LIMIT 8`
      )
      .all() as Array<{ zone: string; count: number }>;

    const users = db
      .prepare(
        `SELECT u.id, u.email, u.name, u.role, u.department, u.avatar_color, u.created_at,
                (SELECT COUNT(*) FROM item_reports r WHERE r.reporter_id = u.id) AS report_count,
                (SELECT COUNT(*) FROM claims c WHERE c.claimant_id = u.id) AS claim_count
         FROM users u
         ORDER BY u.created_at DESC`
      )
      .all() as Array<{
      id: string;
      email: string;
      name: string;
      role: string;
      department: string | null;
      avatar_color: string;
      created_at: string;
      report_count: number;
      claim_count: number;
    }>;

    const recentEvents = db
      .prepare(
        `SELECT e.id, e.report_id, r.title AS report_title, COALESCE(u.name, 'Matching Engine') AS actor_name,
                e.from_status, e.to_status, e.note, e.created_at
         FROM status_events e
         JOIN item_reports r ON r.id = e.report_id
         LEFT JOIN users u ON u.id = e.actor_id
         ORDER BY e.created_at DESC
         LIMIT 15`
      )
      .all() as Array<{
      id: string;
      report_id: string;
      report_title: string;
      actor_name: string;
      from_status: string | null;
      to_status: string;
      note: string | null;
      created_at: string;
    }>;

    return NextResponse.json({
      totals,
      byStatus,
      byZone,
      users: users.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.role,
        department: u.department,
        avatarColor: u.avatar_color,
        createdAt: u.created_at,
        reportCount: u.report_count,
        claimCount: u.claim_count,
      })),
      recentEvents,
    });
  } catch (err) {
    console.error("[GET /api/admin/overview]", err);
    return NextResponse.json(
      { error: "Failed to load admin overview." },
      { status: 500 }
    );
  }
}
