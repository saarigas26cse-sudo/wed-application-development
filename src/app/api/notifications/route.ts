import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireAuth } from "@/lib/auth";

export async function GET() {
  const auth = await requireAuth();
  if (auth.response) return auth.response;

  try {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT id, user_id, type, title, message, link, is_read, created_at
         FROM notifications
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 50`
      )
      .all(auth.user.id) as Array<{
      id: string;
      user_id: string;
      type: "MATCH_FOUND" | "CLAIM_SUBMITTED" | "CLAIM_DECISION" | "STATUS_CHANGED" | "SYSTEM";
      title: string;
      message: string;
      link: string | null;
      is_read: number;
      created_at: string;
    }>;

    const notifications = rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      type: r.type,
      title: r.title,
      message: r.message,
      link: r.link,
      isRead: Boolean(r.is_read),
      createdAt: r.created_at,
    }));

    const unreadCount = notifications.filter((n) => !n.isRead).length;
    return NextResponse.json({ notifications, unreadCount });
  } catch (err) {
    console.error("[GET /api/notifications]", err);
    return NextResponse.json(
      { error: "Failed to load notifications." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const db = getDb();

    if (body?.markAllRead) {
      db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ?").run(
        auth.user.id
      );
    } else if (typeof body?.id === "string") {
      db.prepare(
        "UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?"
      ).run(body.id, auth.user.id);
    } else {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const unread = db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0"
      )
      .get(auth.user.id) as { cnt: number };

    return NextResponse.json({ ok: true, unreadCount: unread.cnt });
  } catch (err) {
    console.error("[PATCH /api/notifications]", err);
    return NextResponse.json(
      { error: "Failed to update notifications." },
      { status: 500 }
    );
  }
}
