import { NextRequest, NextResponse } from "next/server";
import { getDb, isStaffRole } from "@/lib/db";
import { getSessionUser, requireAuth } from "@/lib/auth";
import { generateId, hashVerificationAnswer } from "@/lib/security";
import { recordStatusEvent } from "@/lib/notifications";
import { runMatcherForReport } from "@/lib/matcher";
import {
  fetchReportById,
  hydrateReports,
  REPORT_SELECT_SQL,
} from "@/lib/serializers";
import { createReportSchema } from "@/lib/validation";

export async function GET(request: NextRequest) {
  try {
    const viewer = await getSessionUser();
    const sp = request.nextUrl.searchParams;

    const q = sp.get("q")?.trim() ?? "";
    const type = sp.get("type")?.trim().toUpperCase() ?? "";
    const category = sp.get("category")?.trim() ?? "";
    const color = sp.get("color")?.trim() ?? "";
    const zone = sp.get("zone")?.trim() ?? "";
    const status = sp.get("status")?.trim().toUpperCase() ?? "";
    const dateFrom = sp.get("dateFrom")?.trim() ?? "";
    const dateTo = sp.get("dateTo")?.trim() ?? "";
    const mine = sp.get("mine") === "true";
    const sort = sp.get("sort")?.trim() ?? "newest";
    const limit = Math.min(100, Math.max(1, Number(sp.get("limit")) || 40));
    const offset = Math.max(0, Number(sp.get("offset")) || 0);

    const where: string[] = [];
    const params: Array<string | number> = [];

    if (mine) {
      if (!viewer) {
        return NextResponse.json(
          { error: "Sign in to view your reports." },
          { status: 401 }
        );
      }
      where.push("r.reporter_id = ?");
      params.push(viewer.id);
    } else if (!isStaffRole(viewer?.role) && status !== "ARCHIVED") {
      where.push("r.status != 'ARCHIVED'");
    }

    if (type === "LOST" || type === "FOUND") {
      where.push("r.type = ?");
      params.push(type);
    }
    if (category && category !== "ALL") {
      where.push("r.category = ?");
      params.push(category);
    }
    if (color && color !== "ALL") {
      where.push("(LOWER(r.color) = LOWER(?) OR LOWER(r.secondary_color) = LOWER(?))");
      params.push(color, color);
    }
    if (zone && zone !== "ALL") {
      where.push("r.location_zone = ?");
      params.push(zone);
    }
    if (status && status !== "ALL") {
      where.push("r.status = ?");
      params.push(status);
    }
    if (dateFrom) {
      where.push("r.incident_date >= ?");
      params.push(dateFrom);
    }
    if (dateTo) {
      where.push("r.incident_date <= ?");
      params.push(dateTo);
    }
    if (q) {
      const like = `%${q}%`;
      where.push(
        "(r.title LIKE ? OR r.description LIKE ? OR r.brand LIKE ? OR r.category LIKE ? OR r.location_zone LIKE ? OR r.location_detail LIKE ? OR r.distinguishing_marks LIKE ?)"
      );
      params.push(like, like, like, like, like, like, like);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

    let orderSql = "ORDER BY r.created_at DESC";
    if (sort === "oldest") orderSql = "ORDER BY r.created_at ASC";
    else if (sort === "incident_desc") orderSql = "ORDER BY r.incident_date DESC, r.created_at DESC";
    else if (sort === "matches_desc") orderSql = "ORDER BY match_count DESC, r.created_at DESC";
    else if (sort === "reward_desc") orderSql = "ORDER BY COALESCE(r.reward_amount, 0) DESC, r.created_at DESC";

    const db = getDb();
    const countRow = db
      .prepare(`SELECT COUNT(*) AS cnt FROM item_reports r ${whereSql}`)
      .get(...params) as { cnt: number };

    const rows = db
      .prepare(`${REPORT_SELECT_SQL} ${whereSql} ${orderSql} LIMIT ? OFFSET ?`)
      .all(...params, limit, offset) as unknown as Parameters<typeof hydrateReports>[0];

    const items = hydrateReports(rows, viewer, db);
    return NextResponse.json({
      items,
      total: countRow.cnt,
      limit,
      offset,
    });
  } catch (err) {
    console.error("[GET /api/items]", err);
    return NextResponse.json(
      { error: "Failed to load item reports." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const parsed = createReportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid item report payload" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (data.type === "FOUND" && data.verificationQuestion1 && !data.verificationAnswer1) {
      return NextResponse.json(
        { error: "Provide an expected answer for verification question 1." },
        { status: 400 }
      );
    }
    if (data.verificationQuestion2 && !data.verificationAnswer2) {
      return NextResponse.json(
        { error: "Provide an expected answer for verification question 2." },
        { status: 400 }
      );
    }

    const db = getDb();
    const id = generateId("rpt");

    db.prepare(
      `INSERT INTO item_reports (
        id, reporter_id, type, title, description, category, brand, color, secondary_color,
        serial_or_id_hint, distinguishing_marks, location_zone, location_detail,
        incident_date, incident_time, reward_amount, status,
        verification_question_1, verification_answer_hash_1,
        verification_question_2, verification_answer_hash_2,
        contact_preference, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
    ).run(
      id,
      auth.user.id,
      data.type,
      data.title,
      data.description,
      data.category,
      data.brand || null,
      data.color,
      data.secondaryColor || null,
      data.serialOrIdHint || null,
      data.distinguishingMarks || null,
      data.locationZone,
      data.locationDetail || null,
      data.incidentDate,
      data.incidentTime || null,
      data.rewardAmount ?? null,
      data.verificationQuestion1 || null,
      data.verificationAnswer1 ? hashVerificationAnswer(data.verificationAnswer1) : null,
      data.verificationQuestion2 || null,
      data.verificationAnswer2 ? hashVerificationAnswer(data.verificationAnswer2) : null,
      data.contactPreference
    );

    recordStatusEvent(
      {
        reportId: id,
        actorId: auth.user.id,
        fromStatus: null,
        toStatus: "OPEN",
        note: `${data.type === "LOST" ? "Lost" : "Found"} item report submitted.`,
      },
      db
    );

    // Run automated matching engine immediately on new reports
    const matchSummary = runMatcherForReport(id, { notify: true, db });
    const report = fetchReportById(id, auth.user);

    return NextResponse.json({ item: report, matchSummary }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/items]", err);
    return NextResponse.json(
      { error: "Failed to publish item report." },
      { status: 500 }
    );
  }
}
