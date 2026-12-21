"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MapPin,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type { MatchDTO } from "@/lib/types";
import { ConfidenceBadge, formatShortDate, StatusBadge, TypeBadge } from "./StatusBadge";

interface MatchScoreCardProps {
  match: MatchDTO;
  onStatusChange?: (matchId: string, status: "CONFIRMED" | "DISMISSED") => Promise<void>;
  showActions?: boolean;
}

export function MatchScoreCard({
  match,
  onStatusChange,
  showActions = true,
}: MatchScoreCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);

  const lostImg = match.lostReport.media[0]?.url;
  const foundImg = match.foundReport.media[0]?.url;

  const act = async (status: "CONFIRMED" | "DISMISSED") => {
    if (!onStatusChange) return;
    setBusy(true);
    try {
      await onStatusChange(match.id, status);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card overflow-hidden">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 bg-ink-50/70 px-5 py-3">
        <div className="flex items-center gap-3">
          <ConfidenceBadge confidence={match.confidence} score={match.score} />
          {match.status === "CONFIRMED" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
              <CheckCircle2 className="h-3 w-3" />
              Confirmed Pair
            </span>
          )}
          {match.status === "DISMISSED" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
              Dismissed
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:text-brand-800"
        >
          {expanded ? "Hide" : "Show"} score breakdown
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {/* Side-by-side comparison */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 p-5 items-center">
        {[
          { item: match.lostReport, img: lostImg },
          { item: match.foundReport, img: foundImg },
        ].map((side, idx) => (
          <React.Fragment key={side.item.id}>
            {idx === 1 && (
              <div className="hidden md:flex flex-col items-center justify-center px-1">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-600 ring-1 ring-brand-200">
                  <ArrowRightLeft className="h-4 w-4" />
                </div>
                <span className="mt-1 text-[10px] font-bold text-ink-500">
                  {Math.round(match.score)}/100
                </span>
              </div>
            )}
            <Link
              href={`/items/${side.item.id}`}
              className="group flex gap-3.5 rounded-xl border border-ink-200/80 p-3 transition hover:border-brand-300 hover:bg-brand-50/20"
            >
              <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg bg-ink-100">
                {side.img ? (
                  <img
                    src={side.img}
                    alt={side.item.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[10px] text-ink-400">
                    No photo
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                  <TypeBadge type={side.item.type} />
                  <StatusBadge status={side.item.status} />
                </div>
                <p className="text-sm font-bold text-ink-900 truncate group-hover:text-brand-700">
                  {side.item.title}
                </p>
                <p className="text-xs text-ink-500 mt-0.5 flex items-center gap-1 truncate">
                  <MapPin className="h-3 w-3 shrink-0" />
                  {side.item.locationZone} • {formatShortDate(side.item.incidentDate)}
                </p>
                <p className="text-[11px] text-ink-500 mt-1">
                  {side.item.color}
                  {side.item.brand ? ` • ${side.item.brand}` : ""}
                </p>
              </div>
            </Link>
          </React.Fragment>
        ))}
      </div>

      {/* Expandable Breakdown */}
      {expanded && (
        <div className="border-t border-ink-100 bg-ink-50/50 px-5 py-4">
          <p className="text-xs font-bold uppercase tracking-wide text-ink-600 mb-3">
            Automated Matching Factor Breakdown
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {match.breakdown.map((factor) => {
              const pct = Math.min(100, (factor.points / factor.maxPoints) * 100);
              return (
                <div
                  key={factor.key}
                  className="rounded-xl border border-ink-200/70 bg-white p-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span className="text-ink-800">{factor.label}</span>
                    <span className="text-brand-700">
                      {factor.points}/{factor.maxPoints}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full rounded-full bg-ink-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-brand-500 to-found-500 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-ink-500 leading-snug">
                    {factor.reason}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Actions */}
      {showActions && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 px-5 py-3 bg-white">
          <Link
            href={`/items/${match.foundReportId}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-found-700 hover:text-found-800"
          >
            <ShieldCheck className="h-4 w-4" />
            Proceed to private verification on Found item
          </Link>
          {onStatusChange && match.status !== "DISMISSED" && (
            <div className="flex items-center gap-2">
              {match.status !== "CONFIRMED" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => act("CONFIRMED")}
                  className="btn-teal py-1.5 px-3 text-xs"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Confirm Match
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => act("DISMISSED")}
                className="btn-secondary py-1.5 px-3 text-xs text-ink-600"
              >
                <XCircle className="h-3.5 w-3.5" />
                Dismiss
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
