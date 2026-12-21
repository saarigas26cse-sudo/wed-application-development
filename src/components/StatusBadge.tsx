import React from "react";
import {
  CLAIM_STATUS_META,
  ITEM_COLORS,
  STATUS_META,
  type ClaimStatus,
  type ItemStatus,
  type ReportType,
  type UserRole,
} from "@/lib/constants";

export function TypeBadge({ type }: { type: ReportType }) {
  return type === "LOST" ? (
    <span className="inline-flex items-center rounded-full bg-lost-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-lost-700 ring-1 ring-inset ring-lost-500/30">
      Lost
    </span>
  ) : (
    <span className="inline-flex items-center rounded-full bg-found-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-found-700 ring-1 ring-inset ring-found-500/30">
      Found
    </span>
  );
}

export function StatusBadge({ status }: { status: ItemStatus }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${meta.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      {meta.label}
    </span>
  );
}

export function ClaimStatusBadge({ status }: { status: ClaimStatus }) {
  const meta = CLAIM_STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${meta.badgeClass}`}
    >
      {meta.label}
    </span>
  );
}

export function ConfidenceBadge({
  confidence,
  score,
}: {
  confidence: "HIGH" | "MEDIUM" | "LOW";
  score: number;
}) {
  const style =
    confidence === "HIGH"
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
      : confidence === "MEDIUM"
      ? "bg-indigo-50 text-indigo-700 ring-indigo-200"
      : "bg-slate-100 text-slate-700 ring-slate-200";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${style}`}
    >
      <span>{Math.round(score)}% Match</span>
      <span className="opacity-60">•</span>
      <span className="uppercase text-[10px] tracking-wide">{confidence}</span>
    </span>
  );
}

export function RoleBadge({ role }: { role: UserRole }) {
  const style =
    role === "ADMIN"
      ? "bg-rose-50 text-rose-700 ring-rose-200"
      : role === "MODERATOR"
      ? "bg-brand-50 text-brand-700 ring-brand-200"
      : "bg-ink-100 text-ink-600 ring-ink-200";
  return (
    <span
      className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ring-1 ring-inset ${style}`}
    >
      {role}
    </span>
  );
}

export function ColorSwatch({ colorName }: { colorName: string }) {
  const match = ITEM_COLORS.find(
    (c) => c.name.toLowerCase() === colorName.toLowerCase()
  );
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-700">
      <span
        className="h-3 w-3 rounded-full ring-1 ring-inset ring-black/15"
        style={{ backgroundColor: match?.hex || "#94A3B8" }}
      />
      {colorName}
    </span>
  );
}

export function formatShortDate(dateStr: string): string {
  const d = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatRelativeTime(isoStr: string): string {
  const normalized = isoStr.includes("T") ? isoStr : isoStr.replace(" ", "T") + "Z";
  const time = new Date(normalized).getTime();
  if (Number.isNaN(time)) return isoStr;
  const diffSec = Math.round((Date.now() - time) / 1000);
  if (diffSec < 60) return "just now";
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return formatShortDate(isoStr);
}
