import { NextRequest, NextResponse } from "next/server";
import { getDb, isStaffRole } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { transitionReportStatus } from "@/lib/notifications";
import { fetchReportById } from "@/lib/serializers";
import { updateStatusSchema } from "@/lib/validation";
import { ALLOWED_STATUS_TRANSITIONS, type ItemStatus } from "@/lib/constants";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.response) return auth.response;

  try {
    const { id } = await context.params;
    const db = getDb();
    const existing = db
      .prepare("SELECT id, reporter_id, status FROM item_reports WHERE id = ?")
      .get(id) as { id: string; reporter_id: string; status: ItemStatus } | undefined;

    if (!existing) {
      return NextResponse.json({ error: "Item report not found." }, { status: 404 });
    }

    const isOwner = existing.reporter_id === auth.user.id;
    const isStaff = isStaffRole(auth.user.role);
    if (!isOwner && !isStaff) {
      return NextResponse.json(
        { error: "Only the reporter or a moderator can update item status." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = updateStatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid status update" },
        { status: 400 }
      );
    }

    const allowed = ALLOWED_STATUS_TRANSITIONS[existing.status] ?? [];
    if (!isStaff && existing.status !== parsed.data.status && !allowed.includes(parsed.data.status)) {
      return NextResponse.json(
        {
          error: `Cannot transition from ${existing.status} to ${parsed.data.status}.`,
        },
        { status: 400 }
      );
    }

    transitionReportStatus(
      {
        reportId: id,
        actorId: auth.user.id,
        toStatus: parsed.data.status,
        note: parsed.data.note || null,
      },
      db
    );

    const item = fetchReportById(id, auth.user);
    return NextResponse.json({ item });
  } catch (err) {
    console.error("[POST /api/items/[id]/status]", err);
    return NextResponse.json(
      { error: "Failed to transition item status." },
      { status: 500 }
    );
  }
}
