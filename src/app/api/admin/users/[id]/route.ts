import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { updateUserRoleSchema } from "@/lib/validation";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.response) return auth.response;

  if (auth.user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Only administrators can modify user roles." },
      { status: 403 }
    );
  }

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateUserRoleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid role." }, { status: 400 });
    }

    if (id === auth.user.id && parsed.data.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Administrators cannot demote their own account." },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db.prepare("SELECT id FROM users WHERE id = ?").get(id);
    if (!existing) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    db.prepare("UPDATE users SET role = ? WHERE id = ?").run(parsed.data.role, id);
    return NextResponse.json({ ok: true, role: parsed.data.role });
  } catch (err) {
    console.error("[PATCH /api/admin/users/[id]]", err);
    return NextResponse.json(
      { error: "Failed to update user role." },
      { status: 500 }
    );
  }
}
