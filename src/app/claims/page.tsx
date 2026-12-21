"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type { ClaimDTO } from "@/lib/types";
import {
  ClaimStatusBadge,
  formatRelativeTime,
  StatusBadge,
} from "@/components/StatusBadge";
import { useAuth } from "@/components/AuthProvider";

interface ClaimsPayload {
  submitted: ClaimDTO[];
  received: ClaimDTO[];
  all: ClaimDTO[];
}

export default function ClaimsPage() {
  const { user, loading: authLoading, refresh: refreshAuth } = useAuth();
  const isStaff = user?.role === "ADMIN" || user?.role === "MODERATOR";

  const [tab, setTab] = useState<"received" | "submitted" | "all">("received");
  const [data, setData] = useState<ClaimsPayload>({
    submitted: [],
    received: [],
    all: [],
  });
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadClaims = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/claims?scope=all", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as ClaimsPayload;
        setData(json);
        if (json.received.length === 0 && json.submitted.length > 0 && !isStaff) {
          setTab("submitted");
        }
      }
    } finally {
      setLoading(false);
    }
  }, [user, isStaff]);

  useEffect(() => {
    loadClaims();
  }, [loadClaims]);

  const act = async (
    claimId: string,
    decision: "APPROVED" | "REJECTED" | "MORE_INFO" | "WITHDRAWN"
  ) => {
    setBusyId(claimId);
    setNotice(null);
    try {
      const res = await fetch(`/api/claims/${claimId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          reviewerNote: notes[claimId] || "",
        }),
      });
      if (res.ok) {
        setNotice(`Claim marked as ${decision.replace("_", " ")}.`);
        await loadClaims();
        await refreshAuth();
      }
    } finally {
      setBusyId(null);
    }
  };

  if (!authLoading && !user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <div className="card p-8 text-center">
          <Lock className="mx-auto h-10 w-10 text-found-600 mb-3" />
          <h1 className="text-xl font-bold text-ink-900">
            Private Verification Inbox
          </h1>
          <p className="mt-2 text-sm text-ink-600">
            Sign in to submit ownership claims or review private proof submitted for
            items you found.
          </p>
          <Link href="/login" className="btn-primary mt-5">
            Sign In
          </Link>
        </div>
      </div>
    );
  }

  const activeList =
    tab === "received"
      ? data.received
      : tab === "submitted"
      ? data.submitted
      : data.all;

  const canReviewTab = tab === "received" || tab === "all";

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink-900 flex items-center gap-2.5">
          <ShieldCheck className="h-7 w-7 text-found-600" />
          Private Ownership Verification
        </h1>
        <p className="text-sm text-ink-600 mt-1">
          Verification answers, similarity scores, and proof attachments are isolated
          to the item owner, claimant, and moderators.
        </p>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4.5 w-4.5 shrink-0" />
          {notice}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-ink-200 pb-3">
        {[
          { key: "received" as const, label: `Claims to Verify (${data.received.length})` },
          { key: "submitted" as const, label: `My Submitted Claims (${data.submitted.length})` },
          ...(isStaff
            ? [{ key: "all" as const, label: `All Claims (${data.all.length})` }]
            : []),
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === t.key
                ? "bg-found-600 text-white shadow-sm"
                : "bg-white border border-ink-200 text-ink-700 hover:bg-ink-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="card h-44 animate-pulse" />
          ))}
        </div>
      ) : activeList.length === 0 ? (
        <div className="card p-12 text-center">
          <p className="text-base font-bold text-ink-900">
            No claims in this queue
          </p>
          <p className="text-sm text-ink-600 mt-1">
            {tab === "submitted"
              ? "When you locate a matching found item, submit private verification proof on its detail page."
              : "Claims submitted by potential owners will appear here privately for review."}
          </p>
          <Link href="/items" className="btn-secondary mt-5">
            Explore Items
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {activeList.map((claim) => {
            const isReviewer = canReviewTab && claim.claimantId !== user?.id;
            const actionable =
              claim.status === "PENDING" || claim.status === "MORE_INFO";

            return (
              <div key={claim.id} className="card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 bg-ink-50/70 px-5 py-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <ClaimStatusBadge status={claim.status} />
                    <StatusBadge status={claim.reportStatus} />
                    <span className="text-xs text-ink-500">
                      Submitted {formatRelativeTime(claim.createdAt)}
                    </span>
                  </div>

                  {claim.answerMatchScore !== null && isReviewer && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${
                        claim.answerMatchScore >= 75
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                          : claim.answerMatchScore >= 40
                          ? "bg-amber-50 text-amber-700 ring-amber-200"
                          : "bg-rose-50 text-rose-700 ring-rose-200"
                      }`}
                    >
                      <Lock className="h-3 w-3" />
                      Private Answer Similarity: {claim.answerMatchScore}%
                    </span>
                  )}
                </div>

                <div className="p-5 grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Report summary */}
                  <div className="flex gap-3.5 items-start">
                    <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-ink-100">
                      {claim.reportPrimaryMediaUrl ? (
                        <img
                          src={claim.reportPrimaryMediaUrl}
                          alt={claim.reportTitle}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[10px] text-ink-400">
                          No photo
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <Link
                        href={`/items/${claim.reportId}`}
                        className="text-sm font-bold text-ink-900 hover:text-brand-700 line-clamp-2"
                      >
                        {claim.reportTitle}
                      </Link>
                      <p className="text-xs text-ink-500 mt-1">
                        Claimant:{" "}
                        <span className="font-semibold text-ink-800">
                          {claim.claimant.name}
                        </span>
                      </p>
                      {claim.claimant.department && (
                        <p className="text-[11px] text-ink-500">
                          {claim.claimant.department}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Private Verification Answers & Proof */}
                  <div className="lg:col-span-2 space-y-3">
                    <div className="rounded-xl border border-ink-200/80 bg-ink-50/60 p-3.5 space-y-2.5 text-sm">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wide text-ink-500">
                          {claim.verificationQuestion1 || "Ownership Challenge 1"}
                        </p>
                        <p className="font-semibold text-ink-900 mt-0.5">
                          {claim.answer1}
                        </p>
                      </div>

                      {claim.answer2 && (
                        <div className="pt-2 border-t border-ink-200/70">
                          <p className="text-[11px] font-bold uppercase tracking-wide text-ink-500">
                            {claim.verificationQuestion2 || "Ownership Challenge 2"}
                          </p>
                          <p className="font-semibold text-ink-900 mt-0.5">
                            {claim.answer2}
                          </p>
                        </div>
                      )}

                      <div className="pt-2 border-t border-ink-200/70">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-ink-500">
                          Supporting Proof
                        </p>
                        <p className="text-xs text-ink-700 mt-0.5 leading-relaxed">
                          {claim.proofDescription}
                        </p>
                      </div>

                      {claim.proofMedia && (
                        <div className="pt-2 border-t border-ink-200/70">
                          <p className="text-[11px] font-bold uppercase tracking-wide text-ink-500 mb-1.5 flex items-center gap-1">
                            <Lock className="h-3 w-3" />
                            Private Evidence Media
                          </p>
                          <a
                            href={claim.proofMedia.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block overflow-hidden rounded-lg border border-ink-200"
                          >
                            <img
                              src={claim.proofMedia.url}
                              alt="Private evidence"
                              className="h-24 w-auto object-cover"
                            />
                          </a>
                        </div>
                      )}
                    </div>

                    {claim.reviewerNote && (
                      <div className="rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2 text-xs text-blue-800">
                        <strong>Reviewer note:</strong> {claim.reviewerNote}
                      </div>
                    )}

                    {/* Contact revealed ONLY after approval */}
                    {claim.status === "APPROVED" && claim.ownerContact && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900 space-y-1">
                        <p className="font-bold flex items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4" />
                          Verified Handoff Contact Unlocked
                        </p>
                        <p>
                          {claim.ownerContact.name} • Preference:{" "}
                          {claim.ownerContact.preference.replace(/_/g, " ")}
                        </p>
                        {claim.ownerContact.email && (
                          <p className="flex items-center gap-1.5">
                            <Mail className="h-3.5 w-3.5" />
                            {claim.ownerContact.email}
                          </p>
                        )}
                        {claim.ownerContact.phone && (
                          <p className="flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5" />
                            {claim.ownerContact.phone}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Reviewer Controls */}
                    {isReviewer && actionable && (
                      <div className="pt-2 space-y-2.5">
                        <input
                          value={notes[claim.id] || ""}
                          onChange={(e) =>
                            setNotes((prev) => ({
                              ...prev,
                              [claim.id]: e.target.value,
                            }))
                          }
                          placeholder="Add private decision note (e.g., pickup desk location or follow-up question)…"
                          className="input text-xs py-2"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyId === claim.id}
                            onClick={() => act(claim.id, "APPROVED")}
                            className="btn-teal py-2 px-3.5 text-xs"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve &amp; Verify
                          </button>
                          <button
                            type="button"
                            disabled={busyId === claim.id}
                            onClick={() => act(claim.id, "MORE_INFO")}
                            className="btn-secondary py-2 px-3.5 text-xs"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            Request More Info
                          </button>
                          <button
                            type="button"
                            disabled={busyId === claim.id}
                            onClick={() => act(claim.id, "REJECTED")}
                            className="btn-danger py-2 px-3.5 text-xs"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Claimant Withdraw */}
                    {claim.claimantId === user?.id && actionable && (
                      <button
                        type="button"
                        disabled={busyId === claim.id}
                        onClick={() => act(claim.id, "WITHDRAWN")}
                        className="btn-secondary py-1.5 px-3 text-xs text-ink-600"
                      >
                        Withdraw Claim
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
