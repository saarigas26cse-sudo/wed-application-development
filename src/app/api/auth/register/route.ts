import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { attachSessionCookie, mapUserRow } from "@/lib/auth";
import { generateId, hashPassword } from "@/lib/security";
import { createNotification } from "@/lib/notifications";
import { registerSchema } from "@/lib/validation";

const AVATAR_PALETTE = [
  "#2563EB",
  "#0D9488",
  "#D97706",
  "#7C3AED",
  "#DC2626",
  "#059669",
  "#4F46E5",
];

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid registration details" },
        { status: 400 }
      );
    }

    const { name, email, password, phone, department } = parsed.data;
    const normalizedEmail = email.toLowerCase();
    const db = getDb();

    const existing = db
      .prepare("SELECT id FROM users WHERE email = ?")
      .get(normalizedEmail) as { id: string } | undefined;
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const userId = generateId("usr");
    const avatarColor =
      AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)];
    const passwordHash = hashPassword(password);

    db.prepare(
      `INSERT INTO users (id, email, password_hash, name, role, phone, department, avatar_color, created_at)
       VALUES (?, ?, ?, ?, 'USER', ?, ?, ?, datetime('now'))`
    ).run(
      userId,
      normalizedEmail,
      passwordHash,
      name,
      phone || null,
      department || null,
      avatarColor
    );

    createNotification(
      {
        userId,
        type: "SYSTEM",
        title: "Welcome to TraceBack",
        message:
          "Your account is active. Report lost or found items and let our automated matching engine notify you privately.",
        link: "/report",
      },
      db
    );

    const row = db
      .prepare(
        "SELECT id, email, name, role, phone, department, avatar_color, created_at FROM users WHERE id = ?"
      )
      .get(userId) as unknown as {
      id: string;
      email: string;
      name: string;
      role: "USER" | "MODERATOR" | "ADMIN";
      phone: string | null;
      department: string | null;
      avatar_color: string;
      created_at: string;
    };

    const user = mapUserRow(row);
    const response = NextResponse.json({ user }, { status: 201 });
    return attachSessionCookie(response, user, request);
  } catch (err) {
    console.error("[auth/register]", err);
    return NextResponse.json(
      { error: "Unable to create account right now." },
      { status: 500 }
    );
  }
}
