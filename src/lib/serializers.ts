import type { DatabaseSync } from "node:sqlite";
import { getDb, isStaffRole } from "./db";
import type {
  ItemMediaDTO,
  ItemReportDTO,
  MatchDTO,
  MatchFactor,
  UserDTO,
} from "./types";
import type { ContactPreference, ItemStatus, ReportType, UserRole } from "./constants";

interface MediaRow {
  id: string;
  report_id: string;
  uploader_id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  caption: string | null;
  is_primary: number;
  is_private: number;
  created_at: string;
}

export function mapMediaRow(row: MediaRow): ItemMediaDTO {
  return {
    id: row.id,
    reportId: row.report_id,
    uploaderId: row.uploader_id,
    fileName: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    url: `/api/media/${row.id}`,
    caption: row.caption,
    isPrimary: Boolean(row.is_primary),
    isPrivate: Boolean(row.is_private),
    createdAt: row.created_at,
  };
}

interface ReportJoinRow {
  id: string;
  reporter_id: string;
  type: ReportType;
  title: string;
  description: string;
  category: string;
  brand: string | null;
  color: string;
  secondary_color: string | null;
  serial_or_id_hint: string | null;
  distinguishing_marks: string | null;
  location_zone: string;
  location_detail: string | null;
  incident_date: string;
  incident_time: string | null;
  reward_amount: number | null;
  status: ItemStatus;
  verification_question_1: string | null;
  verification_question_2: string | null;
  contact_preference: ContactPreference;
  created_at: string;
  updated_at: string;
  reporter_name: string;
  reporter_role: UserRole;
  reporter_department: string | null;
  reporter_avatar_color: string;
  reporter_email: string;
  reporter_phone: string | null;
  match_count?: number;
  claim_count?: number;
}

export function hydrateReports(
  rows: ReportJoinRow[],
  viewer: UserDTO | null,
  dbOverride?: DatabaseSync
): ItemReportDTO[] {
  if (rows.length === 0) return [];
  const db = dbOverride ?? getDb();
  const viewerIsStaff = isStaffRole(viewer?.role);

  const ids = rows.map((r) => r.id);
  const placeholders = ids.map(() => "?").join(",");

  const mediaRows = db
    .prepare(
      `SELECT id, report_id, uploader_id, file_name, mime_type, size_bytes, caption,
              is_primary, is_private, created_at
       FROM item_media
       WHERE report_id IN (${placeholders})
       ORDER BY is_primary DESC, created_at ASC`
    )
    .all(...ids) as unknown as MediaRow[];

  const mediaByReport = new Map<string, ItemMediaDTO[]>();
  for (const m of mediaRows) {
    const report = rows.find((r) => r.id === m.report_id);
    const canSeePrivate =
      viewerIsStaff ||
      (viewer && (viewer.id === m.uploader_id || viewer.id === report?.reporter_id));
    if (m.is_private && !canSeePrivate) continue;

    const list = mediaByReport.get(m.report_id) ?? [];
    list.push(mapMediaRow(m));
    mediaByReport.set(m.report_id, list);
  }

  return rows.map((row) => {
    const isOwner = viewer?.id === row.reporter_id;
    const canViewPrivateFields = isOwner || viewerIsStaff;

    return {
      id: row.id,
      reporterId: row.reporter_id,
      reporter: {
        id: row.reporter_id,
        name: row.reporter_name,
        role: row.reporter_role,
        department: row.reporter_department,
        avatarColor: row.reporter_avatar_color,
        ...(canViewPrivateFields
          ? { email: row.reporter_email, phone: row.reporter_phone }
          : {}),
      },
      type: row.type,
      title: row.title,
      description: row.description,
      category: row.category,
      brand: row.brand,
      color: row.color,
      secondaryColor: row.secondary_color,
      distinguishingMarks: row.distinguishing_marks,
      ...(canViewPrivateFields ? { serialOrIdHint: row.serial_or_id_hint } : {}),
      locationZone: row.location_zone,
      locationDetail: row.location_detail,
      incidentDate: row.incident_date,
      incidentTime: row.incident_time,
      rewardAmount: row.reward_amount,
      status: row.status,
      hasVerificationQuestions: Boolean(
        row.verification_question_1 || row.verification_question_2
      ),
      verificationQuestion1: row.verification_question_1,
      verificationQuestion2: row.verification_question_2,
      contactPreference: row.contact_preference,
      media: mediaByReport.get(row.id) ?? [],
      matchCount: row.match_count ?? 0,
      claimCount: row.claim_count ?? 0,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });
}

export const REPORT_SELECT_SQL = `
  SELECT
    r.id, r.reporter_id, r.type, r.title, r.description, r.category, r.brand,
    r.color, r.secondary_color, r.serial_or_id_hint, r.distinguishing_marks,
    r.location_zone, r.location_detail, r.incident_date, r.incident_time,
    r.reward_amount, r.status, r.verification_question_1, r.verification_question_2,
    r.contact_preference, r.created_at, r.updated_at,
    u.name AS reporter_name,
    u.role AS reporter_role,
    u.department AS reporter_department,
    u.avatar_color AS reporter_avatar_color,
    u.email AS reporter_email,
    u.phone AS reporter_phone,
    (SELECT COUNT(*) FROM matches m
      WHERE (m.lost_report_id = r.id OR m.found_report_id = r.id)
        AND m.status != 'DISMISSED') AS match_count,
    (SELECT COUNT(*) FROM claims c
      WHERE c.report_id = r.id AND c.status != 'WITHDRAWN') AS claim_count
  FROM item_reports r
  JOIN users u ON u.id = r.reporter_id
`;

export function fetchReportById(
  id: string,
  viewer: UserDTO | null
): ItemReportDTO | null {
  const db = getDb();
  const row = db
    .prepare(`${REPORT_SELECT_SQL} WHERE r.id = ?`)
    .get(id) as unknown as ReportJoinRow | undefined;
  if (!row) return null;
  return hydrateReports([row], viewer, db)[0] ?? null;
}

export function hydrateMatches(
  matchRows: Array<{
    id: string;
    lost_report_id: string;
    found_report_id: string;
    score: number;
    confidence: "HIGH" | "MEDIUM" | "LOW";
    breakdown_json: string;
    status: "SUGGESTED" | "DISMISSED" | "CONFIRMED";
    created_at: string;
    updated_at: string;
  }>,
  viewer: UserDTO | null
): MatchDTO[] {
  if (matchRows.length === 0) return [];
  const db = getDb();
  const reportIds = Array.from(
    new Set(matchRows.flatMap((m) => [m.lost_report_id, m.found_report_id]))
  );
  const placeholders = reportIds.map(() => "?").join(",");
  const reportRows = db
    .prepare(`${REPORT_SELECT_SQL} WHERE r.id IN (${placeholders})`)
    .all(...reportIds) as unknown as ReportJoinRow[];
  const hydrated = hydrateReports(reportRows, viewer, db);
  const byId = new Map(hydrated.map((r) => [r.id, r]));

  const out: MatchDTO[] = [];
  for (const m of matchRows) {
    const lostReport = byId.get(m.lost_report_id);
    const foundReport = byId.get(m.found_report_id);
    if (!lostReport || !foundReport) continue;
    let breakdown: MatchFactor[] = [];
    try {
      breakdown = JSON.parse(m.breakdown_json) as MatchFactor[];
    } catch {
      breakdown = [];
    }
    out.push({
      id: m.id,
      lostReportId: m.lost_report_id,
      foundReportId: m.found_report_id,
      score: Math.round(m.score * 10) / 10,
      confidence: m.confidence,
      breakdown,
      status: m.status,
      lostReport,
      foundReport,
      createdAt: m.created_at,
      updatedAt: m.updated_at,
    });
  }
  return out;
}
