import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ user: null, unreadNotifications: 0 });
  }
  const db = getDb();
  const unread = db
    .prepare(
      "SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0"
    )
    .get(user.id) as { cnt: number };

  return NextResponse.json({
    user,
    unreadNotifications: unread.cnt,
  });
}
