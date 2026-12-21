import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDb, getUploadDir, isStaffRole } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { generateId } from "@/lib/security";
import { mapMediaRow } from "@/lib/serializers";
import { ALLOWED_IMAGE_MIME_TYPES, MAX_UPLOAD_BYTES } from "@/lib/constants";

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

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
      .prepare("SELECT id, reporter_id FROM item_reports WHERE id = ?")
      .get(reportId) as { id: string; reporter_id: string } | undefined;

    if (!report) {
      return NextResponse.json({ error: "Item report not found." }, { status: 404 });
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const caption = (formData.get("caption") as string | null)?.trim().slice(0, 200) || null;
    const isPrivateRaw = formData.get("isPrivate");
    const isPrivate =
      isPrivateRaw === "true" ||
      isPrivateRaw === "1" ||
      // Non-owners can only attach private ownership proof media
      (report.reporter_id !== auth.user.id && !isStaffRole(auth.user.role));

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please attach an image file." },
        { status: 400 }
      );
    }

    if (
      !ALLOWED_IMAGE_MIME_TYPES.includes(
        file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
      )
    ) {
      return NextResponse.json(
        { error: "Only JPG, PNG, WebP, or GIF images are allowed." },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      const maxMb = Math.round(MAX_UPLOAD_BYTES / (1024 * 1024));
      return NextResponse.json(
        { error: `Image must be between 1 byte and ${maxMb} MB.` },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const ext = EXT_BY_MIME[file.type] || ".bin";
    const safeDiskName = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${ext}`;
    const uploadDir = getUploadDir();
    const fullPath = path.join(uploadDir, safeDiskName);
    fs.writeFileSync(fullPath, buffer);

    const existingPrimary = db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM item_media WHERE report_id = ? AND is_private = 0"
      )
      .get(reportId) as { cnt: number };

    const isPrimary = !isPrivate && existingPrimary.cnt === 0 ? 1 : 0;
    const mediaId = generateId("med");
    const cleanOriginalName = path
      .basename(file.name || `upload${ext}`)
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 120);

    db.prepare(
      `INSERT INTO item_media (
        id, report_id, uploader_id, file_name, mime_type, size_bytes,
        storage_path, caption, is_primary, is_private, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(
      mediaId,
      reportId,
      auth.user.id,
      cleanOriginalName,
      file.type,
      file.size,
      safeDiskName,
      caption,
      isPrimary,
      isPrivate ? 1 : 0
    );

    const row = db
      .prepare(
        `SELECT id, report_id, uploader_id, file_name, mime_type, size_bytes,
                caption, is_primary, is_private, created_at
         FROM item_media WHERE id = ?`
      )
      .get(mediaId) as unknown as Parameters<typeof mapMediaRow>[0];

    return NextResponse.json({ media: mapMediaRow(row) }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/items/[id]/media]", err);
    return NextResponse.json(
      { error: "Failed to upload media file." },
      { status: 500 }
    );
  }
}
