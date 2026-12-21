"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Lock, RefreshCw, Sparkles } from "lucide-react";
import type { MatchDTO } from "@/lib/types";
import { MatchScoreCard } from "@/components/MatchScoreCard";
import { useAuth } from "@/components/AuthProvider";

export default function MatchesPage() {
  const { user, loading: authLoading } = useAuth();
  const isStaff = user?.role === "ADMIN" || user?.role === "MODERATOR";

  const [matches, setMatches] = useState<MatchDTO[]>([]);
  const [confidence, setConfidence] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadMatches = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const params = new URLSearchParams();
    if (confidence !== "ALL") params.set("confidence", confidence);
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    params.set("scope", isStaff ? scope : "mine");

    try {
      const res = await fetch(`/api/matches?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setMatches(data.matches || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user, confidence, statusFilter, scope, isStaff]);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  const handleRunEngine = async () => {
    setRunning(true);
    setNotice(null);
    try {
      const res = await fetch("/api/matches/run", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setNotice(
          `Engine evaluated ${data.pairsEvaluated} pair${data.pairsEvaluated === 1 ? "" : "s"} — ${data.matchesFound} total match${data.matchesFound === 1 ? "" : "es"} (${data.matchesCreated} new).`
        );
        await loadMatches();
      }
    } finally {
      setRunning(false);
    }
  };

  const handleStatusChange = async (
    matchId: string,
    status: "CONFIRMED" | "DISMISSED"
  ) => {
    const res = await fetch(`/api/matches/${matchId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setNotice(
        status === "CONFIRMED"
          ? "Match confirmed! The counterpart has been notified to proceed with verification."
          : "Match dismissed from your active suggestions."
      );
      await loadMatches();
    }
  };

  if (!authLoading && !user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <div className="card p-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-ink-900">Sign in to view your matches</h1>
          <p className="mt-2 text-sm text-ink-600">
            Our automated matching engine pairs lost and found items and privately
            notifies both parties with full factor breakdowns.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href="/login" className="btn-primary">
              Sign In
            </Link>
            <Link href="/items" className="btn-secondary">
              Browse Reports
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink-900 flex items-center gap-2.5">
            <Sparkles className="h-7 w-7 text-brand-600" />
            Automated Matching Engine
          </h1>
          <p className="text-sm text-ink-600 mt-1">
            Weighted scoring across Category (25), Keywords &amp; Marks (25), Color (15),
            Location Proximity (15), Timeline (10), and Brand (10).
          </p>
        </div>

        <button
          type="button"
          disabled={running}
          onClick={handleRunEngine}
          className="btn-primary"
        >
          <RefreshCw className={`h-4 w-4 ${running ? "animate-spin" : ""}`} />
          {running ? "Scanning…" : "Re-run Matcher"}
        </button>
      </div>

      {notice && (
        <div className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4.5 w-4.5 mt-0.5 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Filters */}
      <div className="card p-4 flex flex-wrap items-center gap-3">
        {isStaff && (
          <div className="inline-flex rounded-xl border border-ink-200 bg-ink-50 p-1">
            <button
              type="button"
              onClick={() => setScope("mine")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                scope === "mine" ? "bg-white text-ink-900 shadow-sm" : "text-ink-600"
              }`}
            >
              My Items
            </button>
            <button
              type="button"
              onClick={() => setScope("all")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                scope === "all" ? "bg-white text-ink-900 shadow-sm" : "text-ink-600"
              }`}
            >
              All System Matches
            </button>
          </div>
        )}

        <select
          value={confidence}
          onChange={(e) => setConfidence(e.target.value)}
          className="input w-auto py-2 text-xs font-semibold"
        >
          <option value="ALL">All confidence bands</option>
          <option value="HIGH">High confidence (≥70%)</option>
          <option value="MEDIUM">Medium confidence (48–69%)</option>
          <option value="LOW">Low confidence (30–47%)</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input w-auto py-2 text-xs font-semibold"
        >
          <option value="ALL">Active matches</option>
          <option value="SUGGESTED">Suggested only</option>
          <option value="CONFIRMED">Confirmed pairs</option>
          <option value="DISMISSED">Dismissed</option>
        </select>

        <span className="ml-auto text-xs font-semibold text-ink-500">
          {matches.length} pair{matches.length === 1 ? "" : "s"}
        </span>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="card h-48 animate-pulse" />
          ))}
        </div>
      ) : matches.length > 0 ? (
        <div className="space-y-5">
          {matches.map((m) => (
            <MatchScoreCard
              key={m.id}
              match={m}
              onStatusChange={handleStatusChange}
            />
          ))}
        </div>
      ) : (
        <div className="card p-12 text-center">
          <p className="text-base font-bold text-ink-900">No automated matches yet</p>
          <p className="text-sm text-ink-600 mt-1 max-w-md mx-auto">
            Publish a lost or found report and click &ldquo;Re-run Matcher&rdquo; any time
            to scan against new community submissions.
          </p>
          <Link href="/report" className="btn-primary mt-5">
            Report an Item
          </Link>
        </div>
      )}
    </div>
  );
}
