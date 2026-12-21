import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { attachSessionCookie, mapUserRow } from "@/lib/auth";
import { verifyPassword } from "@/lib/security";
import { loginSchema } from "@/lib/validation";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid credentials" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const password = parsed.data.password;
    const db = getDb();

    const row = db
      .prepare(
        `SELECT id, email, password_hash, name, role, phone, department, avatar_color, created_at
         FROM users WHERE email = ?`
      )
      .get(email) as unknown as
      | {
          id: string;
          email: string;
          password_hash: string;
          name: string;
          role: "USER" | "MODERATOR" | "ADMIN";
          phone: string | null;
          department: string | null;
          avatar_color: string;
          created_at: string;
        }
      | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const user = mapUserRow(row);
    const response = NextResponse.json({ user });
    return attachSessionCookie(response, user, request);
  } catch (err) {
    console.error("[auth/login]", err);
    return NextResponse.json(
      { error: "Unable to sign in right now." },
      { status: 500 }
    );
  }
}
