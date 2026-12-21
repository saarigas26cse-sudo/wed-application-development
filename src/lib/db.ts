import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { seedDatabaseIfEmpty } from "./seed-data";

let dbInstance: DatabaseSync | null = null;

export function getDatabasePath(): string {
  const configured = process.env.DATABASE_PATH?.trim() || "./data/lostfound.db";
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), configured);
}

export function getUploadDir(): string {
  const configured = process.env.UPLOAD_DIR?.trim() || "./data/uploads";
  const resolved = path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), configured);
  fs.mkdirSync(resolved, { recursive: true });
  return resolved;
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'USER' CHECK(role IN ('USER', 'MODERATOR', 'ADMIN')),
      phone TEXT,
      department TEXT,
      avatar_color TEXT NOT NULL DEFAULT '#2563EB',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS item_reports (
      id TEXT PRIMARY KEY,
      reporter_id TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('LOST', 'FOUND')),
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      brand TEXT,
      color TEXT NOT NULL,
      secondary_color TEXT,
      serial_or_id_hint TEXT,
      distinguishing_marks TEXT,
      location_zone TEXT NOT NULL,
      location_detail TEXT,
      incident_date TEXT NOT NULL,
      incident_time TEXT,
      reward_amount REAL,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN', 'MATCHED', 'UNDER_REVIEW', 'CLAIMED', 'RETURNED', 'CLOSED', 'ARCHIVED')),
      verification_question_1 TEXT,
      verification_answer_hash_1 TEXT,
      verification_question_2 TEXT,
      verification_answer_hash_2 TEXT,
      contact_preference TEXT NOT NULL DEFAULT 'IN_APP_ONLY' CHECK(contact_preference IN ('IN_APP_ONLY', 'EMAIL_AFTER_APPROVAL', 'PHONE_AFTER_APPROVAL')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS item_media (
      id TEXT PRIMARY KEY,
      report_id TEXT NOT NULL,
      uploader_id TEXT NOT NULL,
      file_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      storage_path TEXT NOT NULL,
      caption TEXT,
      is_primary INTEGER NOT NULL DEFAULT 0,
      is_private INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (report_id) REFERENCES item_reports(id) ON DELETE CASCADE,
      FOREIGN KEY (uploader_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      lost_report_id TEXT NOT NULL,
      found_report_id TEXT NOT NULL,
      score REAL NOT NULL,
      confidence TEXT NOT NULL CHECK(confidence IN ('HIGH', 'MEDIUM', 'LOW')),
      breakdown_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'SUGGESTED' CHECK(status IN ('SUGGESTED', 'DISMISSED', 'CONFIRMED')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(lost_report_id, found_report_id),
      FOREIGN KEY (lost_report_id) REFERENCES item_reports(id) ON DELETE CASCADE,
      FOREIGN KEY (found_report_id) REFERENCES item_reports(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS claims (
      id TEXT PRIMARY KEY,
      report_id TEXT NOT NULL,
      matched_report_id TEXT,
      claimant_id TEXT NOT NULL,
      answer_1 TEXT NOT NULL,
      answer_2 TEXT,
      proof_description TEXT NOT NULL,
      proof_media_id TEXT,
      answer_match_score REAL,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'MORE_INFO', 'APPROVED', 'REJECTED', 'WITHDRAWN')),
      reviewer_id TEXT,
      reviewer_note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (report_id) REFERENCES item_reports(id) ON DELETE CASCADE,
      FOREIGN KEY (matched_report_id) REFERENCES item_reports(id) ON DELETE SET NULL,
      FOREIGN KEY (claimant_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (proof_media_id) REFERENCES item_media(id) ON DELETE SET NULL,
      FOREIGN KEY (reviewer_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('MATCH_FOUND', 'CLAIM_SUBMITTED', 'CLAIM_DECISION', 'STATUS_CHANGED', 'SYSTEM')),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      link TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS status_events (
      id TEXT PRIMARY KEY,
      report_id TEXT NOT NULL,
      actor_id TEXT,
      from_status TEXT,
      to_status TEXT NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (report_id) REFERENCES item_reports(id) ON DELETE CASCADE,
      FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_reports_type_status ON item_reports(type, status);
    CREATE INDEX IF NOT EXISTS idx_reports_category ON item_reports(category);
    CREATE INDEX IF NOT EXISTS idx_reports_zone ON item_reports(location_zone);
    CREATE INDEX IF NOT EXISTS idx_reports_reporter ON item_reports(reporter_id);
    CREATE INDEX IF NOT EXISTS idx_media_report ON item_media(report_id);
    CREATE INDEX IF NOT EXISTS idx_matches_score ON matches(score DESC);
    CREATE INDEX IF NOT EXISTS idx_matches_lost ON matches(lost_report_id);
    CREATE INDEX IF NOT EXISTS idx_matches_found ON matches(found_report_id);
    CREATE INDEX IF NOT EXISTS idx_claims_report ON claims(report_id);
    CREATE INDEX IF NOT EXISTS idx_claims_claimant ON claims(claimant_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_status_events_report ON status_events(report_id, created_at DESC);
  `);
}

export function getDb(): DatabaseSync {
  if (dbInstance) {
    return dbInstance;
  }
  const dbPath = getDatabasePath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  initSchema(db);
  dbInstance = db;
  seedDatabaseIfEmpty(db);
  return db;
}

export function isStaffRole(role: string | undefined | null): boolean {
  return role === "ADMIN" || role === "MODERATOR";
}
