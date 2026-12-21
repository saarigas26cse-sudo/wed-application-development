import type { DatabaseSync } from "node:sqlite";
import { getDb } from "./db";
import { generateId } from "./security";
import type { ItemStatus } from "./constants";

export type NotificationType =
  | "MATCH_FOUND"
  | "CLAIM_SUBMITTED"
  | "CLAIM_DECISION"
  | "STATUS_CHANGED"
  | "SYSTEM";

export function createNotification(
  input: {
    userId: string;
    type: NotificationType;
    title: string;
    message: string;
    link?: string | null;
  },
  dbOverride?: DatabaseSync
) {
  const db = dbOverride ?? getDb();
  const id = generateId("ntf");
  db.prepare(
    `INSERT INTO notifications (id, user_id, type, title, message, link, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, datetime('now'))`
  ).run(
    id,
    input.userId,
    input.type,
    input.title,
    input.message,
    input.link ?? null
  );
  return id;
}

export function recordStatusEvent(
  input: {
    reportId: string;
    actorId: string | null;
    fromStatus: ItemStatus | null;
    toStatus: ItemStatus;
    note?: string | null;
  },
  dbOverride?: DatabaseSync
) {
  const db = dbOverride ?? getDb();
  const id = generateId("evt");
  db.prepare(
    `INSERT INTO status_events (id, report_id, actor_id, from_status, to_status, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`
  ).run(
    id,
    input.reportId,
    input.actorId,
    input.fromStatus,
    input.toStatus,
    input.note ?? null
  );
  return id;
}

export function transitionReportStatus(
  input: {
    reportId: string;
    actorId: string | null;
    toStatus: ItemStatus;
    note?: string | null;
    notifyOwner?: boolean;
  },
  dbOverride?: DatabaseSync
): { fromStatus: ItemStatus; toStatus: ItemStatus } | null {
  const db = dbOverride ?? getDb();
  const report = db
    .prepare("SELECT id, title, reporter_id, status FROM item_reports WHERE id = ?")
    .get(input.reportId) as
    | { id: string; title: string; reporter_id: string; status: ItemStatus }
    | undefined;

  if (!report) return null;
  const fromStatus = report.status;
  if (fromStatus === input.toStatus) {
    return { fromStatus, toStatus: input.toStatus };
  }

  db.prepare(
    "UPDATE item_reports SET status = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(input.toStatus, input.reportId);

  recordStatusEvent(
    {
      reportId: input.reportId,
      actorId: input.actorId,
      fromStatus,
      toStatus: input.toStatus,
      note: input.note ?? null,
    },
    db
  );

  if (input.notifyOwner !== false && report.reporter_id !== input.actorId) {
    createNotification(
      {
        userId: report.reporter_id,
        type: "STATUS_CHANGED",
        title: `Status updated: ${input.toStatus.replace("_", " ")}`,
        message: `"${report.title}" moved from ${fromStatus.replace("_", " ")} to ${input.toStatus.replace("_", " ")}${input.note ? ` — ${input.note}` : "."}`,
        link: `/items/${report.id}`,
      },
      db
    );
  }

  return { fromStatus, toStatus: input.toStatus };
}
