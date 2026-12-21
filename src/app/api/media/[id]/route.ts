import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getDb, getUploadDir, isStaffRole } from "@/lib/db";
import { getSessionUser, requireAuth } from "@/lib/auth";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const row = db
      .prepare(
        `SELECT m.id, m.report_id, m.uploader_id, m.file_name, m.mime_type,
                m.storage_path, m.is_private, r.reporter_id
         FROM item_media m
         JOIN item_reports r ON r.id = m.report_id
         WHERE m.id = ?`
      )
      .get(id) as
      | {
          id: string;
          report_id: string;
          uploader_id: string;
          file_name: string;
          mime_type: string;
          storage_path: string;
          is_private: number;
          reporter_id: string;
        }
      | undefined;

    if (!row) {
      return NextResponse.json({ error: "Media not found." }, { status: 404 });
    }

    if (row.is_private) {
      const viewer = await getSessionUser();
      const allowed =
        viewer &&
        (viewer.id === row.uploader_id ||
          viewer.id === row.reporter_id ||
          isStaffRole(viewer.role));
      if (!allowed) {
        return NextResponse.json(
          { error: "Private evidence media requires authorization." },
          { status: 403 }
        );
      }
    }

    let filePath: string;
    if (row.storage_path.startsWith("public:")) {
      const rel = row.storage_path.slice("public:".length).replace(/\.\./g, "");
      filePath = path.resolve(process.cwd(), "public", rel);
      const allowedRoot = path.resolve(process.cwd(), "public");
      if (!filePath.startsWith(allowedRoot)) {
        return NextResponse.json({ error: "Forbidden path." }, { status: 403 });
      }
    } else {
      const uploadDir = getUploadDir();
      filePath = path.resolve(uploadDir, path.basename(row.storage_path));
      if (!filePath.startsWith(uploadDir)) {
        return NextResponse.json({ error: "Forbidden path." }, { status: 403 });
      }
    }

    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: "File missing on disk." }, { status: 404 });
    }

    const data = fs.readFileSync(filePath);
    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": row.mime_type,
        "Content-Length": String(data.length),
        "Cache-Control": row.is_private
          ? "private, no-store"
          : "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("[GET /api/media/[id]]", err);
    return NextResponse.json({ error: "Failed to serve media." }, { status: 500 });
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
    const row = db
      .prepare(
        `SELECT m.id, m.uploader_id, m.storage_path, r.reporter_id
         FROM item_media m
         JOIN item_reports r ON r.id = m.report_id
         WHERE m.id = ?`
      )
      .get(id) as
      | { id: string; uploader_id: string; storage_path: string; reporter_id: string }
      | undefined;

    if (!row) {
      return NextResponse.json({ error: "Media not found." }, { status: 404 });
    }

    const canDelete =
      auth.user.id === row.uploader_id ||
      auth.user.id === row.reporter_id ||
      isStaffRole(auth.user.role);
    if (!canDelete) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    db.prepare("DELETE FROM item_media WHERE id = ?").run(id);

    if (!row.storage_path.startsWith("public:")) {
      const fullPath = path.resolve(getUploadDir(), path.basename(row.storage_path));
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/media/[id]]", err);
    return NextResponse.json({ error: "Failed to delete media." }, { status: 500 });
  }
}
