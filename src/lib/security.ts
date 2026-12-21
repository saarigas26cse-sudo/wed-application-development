import crypto from "node:crypto";

const EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString("hex");
let warnedMissingSecret = false;

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (!warnedMissingSecret) {
    warnedMissingSecret = true;
    console.warn(
      "[security] SESSION_SECRET is not set or too short. Using an ephemeral runtime secret; set SESSION_SECRET in .env.local for persistent sessions."
    );
  }
  return EPHEMERAL_DEV_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, "hex");
  if (derived.length !== original.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, original);
}

/**
 * Normalizes a secret ownership verification answer before hashing/comparison
 * so trivial differences in casing or punctuation don't penalize true owners.
 */
export function normalizeVerificationText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function hashVerificationAnswer(answer: string): string {
  const normalized = normalizeVerificationText(answer);
  const salt = crypto.randomBytes(12).toString("hex");
  const digest = crypto.scryptSync(normalized, salt, 32).toString("hex");
  // Also store salted token hashes for private similarity hints during review
  const tokens = Array.from(new Set(normalized.split(" ").filter((t) => t.length >= 2)));
  const tokenHashes = tokens.map((token) =>
    crypto.createHmac("sha256", salt).update(token).digest("hex").slice(0, 12)
  );
  return `ver:${salt}:${digest}:${tokenHashes.join(",")}`;
}

export function computeAnswerSimilarity(
  submittedAnswer: string,
  storedHash: string | null
): number | null {
  if (!storedHash || !submittedAnswer.trim()) return null;
  const parts = storedHash.split(":");
  if (parts.length !== 4 || parts[0] !== "ver") return null;
  const [, salt, exactHex, tokenList] = parts;

  const normalized = normalizeVerificationText(submittedAnswer);
  if (!normalized) return 0;

  // Check exact match with constant-time compare
  const derived = crypto.scryptSync(normalized, salt, 32);
  const exact = Buffer.from(exactHex, "hex");
  if (derived.length === exact.length && crypto.timingSafeEqual(derived, exact)) {
    return 100;
  }

  // Token overlap against HMAC'd expected tokens (never stores plaintext answer)
  const expectedHashes = new Set(tokenList ? tokenList.split(",").filter(Boolean) : []);
  if (expectedHashes.size === 0) return 0;

  const submittedTokens = Array.from(new Set(normalized.split(" ").filter((t) => t.length >= 2)));
  if (submittedTokens.length === 0) return 0;

  let hits = 0;
  for (const token of submittedTokens) {
    const h = crypto.createHmac("sha256", salt).update(token).digest("hex").slice(0, 12);
    if (expectedHashes.has(h)) hits++;
  }

  const recall = hits / expectedHashes.size;
  const precision = hits / submittedTokens.length;
  if (recall === 0) return 0;
  const f1 = (2 * recall * precision) / (recall + precision);
  return Math.min(95, Math.round(f1 * 100));
}

export interface SessionPayload {
  userId: string;
  role: string;
  exp: number;
}

export const SESSION_COOKIE_NAME = "traceback_session";

export function signSessionToken(payload: Omit<SessionPayload, "exp">): string {
  const ttlHours = Number(process.env.SESSION_TTL_HOURS) > 0
    ? Number(process.env.SESSION_TTL_HOURS)
    : 168;
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlHours * 3600,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed.userId || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}
