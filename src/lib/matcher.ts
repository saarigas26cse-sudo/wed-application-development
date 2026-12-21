import type { DatabaseSync } from "node:sqlite";
import {
  ADJACENT_ZONES,
  COLOR_FAMILY_MAP,
  RELATED_CATEGORIES,
  type ItemStatus,
} from "./constants";
import { getDb } from "./db";
import { createNotification, recordStatusEvent } from "./notifications";
import { generateId } from "./security";
import type { MatchFactor } from "./types";

const STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "was", "were", "has",
  "have", "had", "near", "around", "inside", "outside", "into", "onto", "left",
  "lost", "found", "item", "very", "some", "about", "there", "their", "been",
  "will", "would", "could", "should", "just", "over", "under", "side", "area",
  "building", "room", "floor", "hall", "next", "back", "front", "please",
  "help", "return", "contact", "looks", "like", "small", "large", "medium",
]);

interface MatchableReport {
  id: string;
  reporter_id: string;
  type: "LOST" | "FOUND";
  title: string;
  description: string;
  category: string;
  brand: string | null;
  color: string;
  secondary_color: string | null;
  distinguishing_marks: string | null;
  location_zone: string;
  location_detail: string | null;
  incident_date: string;
  status: ItemStatus;
}

function getThresholds() {
  const minScore = Number(process.env.MATCH_MIN_SCORE) || 30;
  const mediumScore = Number(process.env.MATCH_MEDIUM_SCORE) || 48;
  const highScore = Number(process.env.MATCH_HIGH_SCORE) || 70;
  return { minScore, mediumScore, highScore };
}

function tokenize(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

function bigrams(tokens: string[]): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < tokens.length - 1; i++) {
    out.add(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return out;
}

function computeKeywordScore(lost: MatchableReport, found: MatchableReport): MatchFactor {
  const lostText = `${lost.title} ${lost.title} ${lost.description} ${lost.distinguishing_marks ?? ""}`;
  const foundText = `${found.title} ${found.title} ${found.description} ${found.distinguishing_marks ?? ""}`;
  const lostTokens = new Set(tokenize(lostText));
  const foundTokens = new Set(tokenize(foundText));

  if (lostTokens.size === 0 || foundTokens.size === 0) {
    return {
      key: "keywords",
      label: "Description & Marks",
      points: 0,
      maxPoints: 25,
      reason: "Insufficient text tokens to compare.",
    };
  }

  const shared: string[] = [];
  for (const t of lostTokens) {
    if (foundTokens.has(t)) shared.push(t);
  }

  const titleLost = new Set(tokenize(lost.title));
  const titleFound = new Set(tokenize(found.title));
  let titleShared = 0;
  for (const t of titleLost) {
    if (titleFound.has(t)) titleShared++;
  }

  const unionSize = new Set([...lostTokens, ...foundTokens]).size;
  const jaccard = unionSize > 0 ? shared.length / unionSize : 0;

  const lostBi = bigrams(tokenize(lostText));
  const foundBi = bigrams(tokenize(foundText));
  let biHits = 0;
  for (const b of lostBi) {
    if (foundBi.has(b)) biHits++;
  }

  const rawRatio = Math.min(1, jaccard * 2.1 + titleShared * 0.14 + biHits * 0.08);
  const points = Math.round(rawRatio * 25 * 10) / 10;

  return {
    key: "keywords",
    label: "Description & Marks",
    points: Math.min(25, points),
    maxPoints: 25,
    reason:
      shared.length > 0
        ? `Shared terms: ${shared.slice(0, 6).join(", ")}${shared.length > 6 ? "…" : ""}`
        : "No overlapping descriptive terms found.",
  };
}

function computeCategoryScore(lost: MatchableReport, found: MatchableReport): MatchFactor {
  if (lost.category === found.category) {
    return {
      key: "category",
      label: "Category",
      points: 25,
      maxPoints: 25,
      reason: `Exact category match (${lost.category}).`,
    };
  }
  const related = RELATED_CATEGORIES[lost.category] ?? [];
  if (related.includes(found.category)) {
    return {
      key: "category",
      label: "Category",
      points: 11,
      maxPoints: 25,
      reason: `Related categories (${lost.category} ↔ ${found.category}).`,
    };
  }
  return {
    key: "category",
    label: "Category",
    points: 0,
    maxPoints: 25,
    reason: `Different categories (${lost.category} vs ${found.category}).`,
  };
}

function computeColorScore(lost: MatchableReport, found: MatchableReport): MatchFactor {
  const lostColors = [lost.color, lost.secondary_color].filter(Boolean).map((c) => c!.toLowerCase());
  const foundColors = [found.color, found.secondary_color].filter(Boolean).map((c) => c!.toLowerCase());

  if (lostColors[0] === foundColors[0]) {
    let pts = 13;
    let reason = `Exact primary color match (${lost.color}).`;
    if (
      lost.secondary_color &&
      found.secondary_color &&
      lost.secondary_color.toLowerCase() === found.secondary_color.toLowerCase()
    ) {
      pts = 15;
      reason = `Exact primary & secondary colors (${lost.color} / ${lost.secondary_color}).`;
    }
    return { key: "color", label: "Color Profile", points: pts, maxPoints: 15, reason };
  }

  for (const lc of lostColors) {
    if (foundColors.includes(lc)) {
      return {
        key: "color",
        label: "Color Profile",
        points: 10,
        maxPoints: 15,
        reason: `Cross-color match on ${lc}.`,
      };
    }
  }

  const lostFam = COLOR_FAMILY_MAP[lostColors[0]];
  const foundFam = COLOR_FAMILY_MAP[foundColors[0]];
  if (lostFam && foundFam && lostFam === foundFam) {
    return {
      key: "color",
      label: "Color Profile",
      points: 8,
      maxPoints: 15,
      reason: `Similar color family (${lost.color} ≈ ${found.color}).`,
    };
  }

  return {
    key: "color",
    label: "Color Profile",
    points: 0,
    maxPoints: 15,
    reason: `Colors differ (${lost.color} vs ${found.color}).`,
  };
}

function computeBrandScore(lost: MatchableReport, found: MatchableReport): MatchFactor {
  const lb = (lost.brand ?? "").trim().toLowerCase();
  const fb = (found.brand ?? "").trim().toLowerCase();
  if (!lb || !fb) {
    return {
      key: "brand",
      label: "Brand / Model",
      points: 2,
      maxPoints: 10,
      reason: "Brand omitted on one or both reports.",
    };
  }
  if (lb === fb) {
    return {
      key: "brand",
      label: "Brand / Model",
      points: 10,
      maxPoints: 10,
      reason: `Exact brand match (${lost.brand}).`,
    };
  }
  if (lb.includes(fb) || fb.includes(lb)) {
    return {
      key: "brand",
      label: "Brand / Model",
      points: 7,
      maxPoints: 10,
      reason: `Partial brand match (${lost.brand} / ${found.brand}).`,
    };
  }
  return {
    key: "brand",
    label: "Brand / Model",
    points: 0,
    maxPoints: 10,
    reason: `Different brands (${lost.brand} vs ${found.brand}).`,
  };
}

function computeLocationScore(lost: MatchableReport, found: MatchableReport): MatchFactor {
  const lostDetail = new Set(tokenize(lost.location_detail));
  const foundDetail = new Set(tokenize(found.location_detail));
  const sharedDetail = [...lostDetail].filter((t) => foundDetail.has(t));

  if (lost.location_zone === found.location_zone) {
    const bonus = Math.min(3, sharedDetail.length * 1.5);
    const pts = Math.min(15, 12 + bonus);
    return {
      key: "location",
      label: "Location Proximity",
      points: pts,
      maxPoints: 15,
      reason:
        sharedDetail.length > 0
          ? `Same zone (${lost.location_zone}) & nearby spot (${sharedDetail.slice(0, 3).join(", ")}).`
          : `Same location zone (${lost.location_zone}).`,
    };
  }

  const adjacent = ADJACENT_ZONES[lost.location_zone] ?? [];
  if (adjacent.includes(found.location_zone)) {
    return {
      key: "location",
      label: "Location Proximity",
      points: Math.min(10, 7 + sharedDetail.length),
      maxPoints: 15,
      reason: `Adjacent zones (${lost.location_zone} ↔ ${found.location_zone}).`,
    };
  }

  return {
    key: "location",
    label: "Location Proximity",
    points: sharedDetail.length > 0 ? 3 : 0,
    maxPoints: 15,
    reason: `Separate zones (${lost.location_zone} vs ${found.location_zone}).`,
  };
}

function computeDateScore(lost: MatchableReport, found: MatchableReport): MatchFactor {
  const lostTime = new Date(`${lost.incident_date}T00:00:00Z`).getTime();
  const foundTime = new Date(`${found.incident_date}T00:00:00Z`).getTime();
  if (Number.isNaN(lostTime) || Number.isNaN(foundTime)) {
    return {
      key: "date",
      label: "Timeline Proximity",
      points: 3,
      maxPoints: 10,
      reason: "Dates could not be compared precisely.",
    };
  }

  const diffDays = (foundTime - lostTime) / (1000 * 60 * 60 * 24);
  if (diffDays >= 0 && diffDays <= 1) {
    return {
      key: "date",
      label: "Timeline Proximity",
      points: 10,
      maxPoints: 10,
      reason: diffDays === 0 ? "Same day." : "Found 1 day after reported lost.",
    };
  }
  if (diffDays >= 0 && diffDays <= 4) {
    return {
      key: "date",
      label: "Timeline Proximity",
      points: 8,
      maxPoints: 10,
      reason: `Found ${Math.round(diffDays)} days after reported lost.`,
    };
  }
  if (diffDays > 4 && diffDays <= 10) {
    return {
      key: "date",
      label: "Timeline Proximity",
      points: 5,
      maxPoints: 10,
      reason: `Found ${Math.round(diffDays)} days after reported lost.`,
    };
  }
  if (diffDays >= -2 && diffDays < 0) {
    return {
      key: "date",
      label: "Timeline Proximity",
      points: 6,
      maxPoints: 10,
      reason: `Within ${Math.abs(Math.round(diffDays))} day(s) of estimated date.`,
    };
  }
  if (diffDays > 10 && diffDays <= 30) {
    return {
      key: "date",
      label: "Timeline Proximity",
      points: 2,
      maxPoints: 10,
      reason: `${Math.round(diffDays)} days apart.`,
    };
  }
  return {
    key: "date",
    label: "Timeline Proximity",
    points: 0,
    maxPoints: 10,
    reason: `Timeline unlikely (${Math.abs(Math.round(diffDays))} days apart).`,
  };
}

export function evaluatePair(
  lost: MatchableReport,
  found: MatchableReport
): {
  score: number;
  confidence: "HIGH" | "MEDIUM" | "LOW";
  breakdown: MatchFactor[];
} {
  const { mediumScore, highScore } = getThresholds();
  const breakdown: MatchFactor[] = [
    computeCategoryScore(lost, found),
    computeKeywordScore(lost, found),
    computeColorScore(lost, found),
    computeLocationScore(lost, found),
    computeDateScore(lost, found),
    computeBrandScore(lost, found),
  ];

  const total = Math.round(
    breakdown.reduce((sum, f) => sum + f.points, 0) * 10
  ) / 10;
  const clamped = Math.max(0, Math.min(100, total));

  const confidence: "HIGH" | "MEDIUM" | "LOW" =
    clamped >= highScore ? "HIGH" : clamped >= mediumScore ? "MEDIUM" : "LOW";

  return { score: clamped, confidence, breakdown };
}

function upsertMatchPair(
  db: DatabaseSync,
  lost: MatchableReport,
  found: MatchableReport,
  options: { notify: boolean }
): { matchId: string; isNew: boolean; score: number; confidence: "HIGH" | "MEDIUM" | "LOW" } | null {
  const { minScore } = getThresholds();
  const result = evaluatePair(lost, found);
  if (result.score < minScore) {
    return null;
  }

  const existing = db
    .prepare("SELECT id, status FROM matches WHERE lost_report_id = ? AND found_report_id = ?")
    .get(lost.id, found.id) as { id: string; status: string } | undefined;

  if (existing) {
    db.prepare(
      `UPDATE matches
       SET score = ?, confidence = ?, breakdown_json = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(result.score, result.confidence, JSON.stringify(result.breakdown), existing.id);
    return {
      matchId: existing.id,
      isNew: false,
      score: result.score,
      confidence: result.confidence,
    };
  }

  const matchId = generateId("mat");
  db.prepare(
    `INSERT INTO matches (id, lost_report_id, found_report_id, score, confidence, breakdown_json, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'SUGGESTED', datetime('now'), datetime('now'))`
  ).run(
    matchId,
    lost.id,
    found.id,
    result.score,
    result.confidence,
    JSON.stringify(result.breakdown)
  );

  // Promote OPEN items to MATCHED when a MEDIUM or HIGH confidence match appears
  if (result.confidence !== "LOW") {
    for (const r of [lost, found]) {
      if (r.status === "OPEN") {
        db.prepare(
          "UPDATE item_reports SET status = 'MATCHED', updated_at = datetime('now') WHERE id = ?"
        ).run(r.id);
        recordStatusEvent(
          {
            reportId: r.id,
            actorId: null,
            fromStatus: "OPEN",
            toStatus: "MATCHED",
            note: `Automated engine found a ${result.confidence.toLowerCase()}-confidence match (${Math.round(result.score)}%).`,
          },
          db
        );
        r.status = "MATCHED";
      }
    }
  }

  if (options.notify && lost.reporter_id !== found.reporter_id) {
    createNotification(
      {
        userId: lost.reporter_id,
        type: "MATCH_FOUND",
        title: `${result.confidence === "HIGH" ? "Strong" : "Potential"} match (${Math.round(result.score)}%)`,
        message: `Found report "${found.title}" may match your lost item "${lost.title}".`,
        link: `/items/${found.id}`,
      },
      db
    );
    createNotification(
      {
        userId: found.reporter_id,
        type: "MATCH_FOUND",
        title: `${result.confidence === "HIGH" ? "Strong" : "Potential"} match (${Math.round(result.score)}%)`,
        message: `Lost report "${lost.title}" may match the item you found: "${found.title}".`,
        link: `/matches`,
      },
      db
    );
  }

  return {
    matchId,
    isNew: true,
    score: result.score,
    confidence: result.confidence,
  };
}

export function runMatcherForReport(
  reportId: string,
  options: { notify?: boolean; db?: DatabaseSync } = {}
): { evaluated: number; matched: number; created: number } {
  const db = options.db ?? getDb();
  const notify = options.notify ?? true;

  const source = db
    .prepare(
      `SELECT id, reporter_id, type, title, description, category, brand, color,
              secondary_color, distinguishing_marks, location_zone, location_detail,
              incident_date, status
       FROM item_reports WHERE id = ?`
    )
    .get(reportId) as unknown as MatchableReport | undefined;

  if (!source) return { evaluated: 0, matched: 0, created: 0 };
  if (["RETURNED", "CLOSED", "ARCHIVED"].includes(source.status)) {
    return { evaluated: 0, matched: 0, created: 0 };
  }

  const oppositeType = source.type === "LOST" ? "FOUND" : "LOST";
  const candidates = db
    .prepare(
      `SELECT id, reporter_id, type, title, description, category, brand, color,
              secondary_color, distinguishing_marks, location_zone, location_detail,
              incident_date, status
       FROM item_reports
       WHERE type = ? AND status NOT IN ('RETURNED', 'CLOSED', 'ARCHIVED')`
    )
    .all(oppositeType) as unknown as MatchableReport[];

  let matched = 0;
  let created = 0;
  for (const candidate of candidates) {
    const lost = source.type === "LOST" ? source : candidate;
    const found = source.type === "FOUND" ? source : candidate;
    const res = upsertMatchPair(db, lost, found, { notify });
    if (res) {
      matched++;
      if (res.isNew) created++;
    }
  }

  return { evaluated: candidates.length, matched, created };
}

export function runGlobalMatcher(options: { notify?: boolean; db?: DatabaseSync } = {}): {
  pairsEvaluated: number;
  matchesFound: number;
  matchesCreated: number;
} {
  const db = options.db ?? getDb();
  const notify = options.notify ?? false;

  const lostReports = db
    .prepare(
      `SELECT id, reporter_id, type, title, description, category, brand, color,
              secondary_color, distinguishing_marks, location_zone, location_detail,
              incident_date, status
       FROM item_reports
       WHERE type = 'LOST' AND status NOT IN ('RETURNED', 'CLOSED', 'ARCHIVED')`
    )
    .all() as unknown as MatchableReport[];

  const foundReports = db
    .prepare(
      `SELECT id, reporter_id, type, title, description, category, brand, color,
              secondary_color, distinguishing_marks, location_zone, location_detail,
              incident_date, status
       FROM item_reports
       WHERE type = 'FOUND' AND status NOT IN ('RETURNED', 'CLOSED', 'ARCHIVED')`
    )
    .all() as unknown as MatchableReport[];

  let pairsEvaluated = 0;
  let matchesFound = 0;
  let matchesCreated = 0;

  for (const lost of lostReports) {
    for (const found of foundReports) {
      pairsEvaluated++;
      const res = upsertMatchPair(db, lost, found, { notify });
      if (res) {
        matchesFound++;
        if (res.isNew) matchesCreated++;
      }
    }
  }

  return { pairsEvaluated, matchesFound, matchesCreated };
}
