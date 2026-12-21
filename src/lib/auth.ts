import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb } from "./db";
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifySessionToken,
} from "./security";
import type { UserDTO } from "./types";
import type { UserRole } from "./constants";

interface UserRow {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  phone: string | null;
  department: string | null;
  avatar_color: string;
  created_at: string;
}

export function mapUserRow(row: UserRow): UserDTO {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    phone: row.phone,
    department: row.department,
    avatarColor: row.avatar_color,
    createdAt: row.created_at,
  };
}

export async function getSessionUser(): Promise<UserDTO | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const payload = verifySessionToken(token);
    if (!payload) return null;

    const db = getDb();
    const row = db
      .prepare(
        "SELECT id, email, name, role, phone, department, avatar_color, created_at FROM users WHERE id = ?"
      )
      .get(payload.userId) as unknown as UserRow | undefined;

    if (!row) return null;
    return mapUserRow(row);
  } catch {
    return null;
  }
}

function shouldUseSecureCookie(request?: Request): boolean {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  if (request) {
    const forwardedProto = request.headers.get("x-forwarded-proto");
    if (forwardedProto) {
      return forwardedProto.split(",")[0].trim() === "https";
    }
    try {
      return new URL(request.url).protocol === "https:";
    } catch {
      return false;
    }
  }
  return process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://") ?? false;
}

export function attachSessionCookie(
  response: NextResponse,
  user: UserDTO,
  request?: Request
): NextResponse {
  const token = signSessionToken({ userId: user.id, role: user.role });
  const maxAge =
    (Number(process.env.SESSION_TTL_HOURS) > 0
      ? Number(process.env.SESSION_TTL_HOURS)
      : 168) * 3600;

  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge,
    secure: shouldUseSecureCookie(request),
  });
  return response;
}

export function clearSessionCookie(
  response: NextResponse,
  request?: Request
): NextResponse {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure: shouldUseSecureCookie(request),
  });
  return response;
}

export async function requireAuth(): Promise<
  { user: UserDTO; response?: never } | { user?: never; response: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) {
    return {
      response: NextResponse.json(
        { error: "Authentication required. Please sign in to continue." },
        { status: 401 }
      ),
    };
  }
  return { user };
}

export async function requireStaff(): Promise<
  { user: UserDTO; response?: never } | { user?: never; response: NextResponse }
> {
  const auth = await requireAuth();
  if (auth.response) return auth;
  if (auth.user.role !== "ADMIN" && auth.user.role !== "MODERATOR") {
    return {
      response: NextResponse.json(
        { error: "Insufficient permissions. Moderator or Admin role required." },
        { status: 403 }
      ),
    };
  }
  return auth;
}
