"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  ImagePlus,
  Lock,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  ALLOWED_STATUS_TRANSITIONS,
  ITEM_STATUSES,
  LIFECYCLE_STEPS,
  STATUS_META,
  type ItemStatus,
} from "@/lib/constants";
import type { ItemReportDTO, MatchDTO, StatusEventDTO } from "@/lib/types";
import {
  ClaimStatusBadge,
  ColorSwatch,
  formatRelativeTime,
  formatShortDate,
  RoleBadge,
  StatusBadge,
  TypeBadge,
} from "@/components/StatusBadge";
import { MatchScoreCard } from "@/components/MatchScoreCard";
import { useAuth } from "@/components/AuthProvider";

interface ItemDetailResponse {
  item: ItemReportDTO;
  statusEvents: StatusEventDTO[];
  matches: MatchDTO[];
  myClaim: { id: string; status: string; reviewerNote: string | null } | null;
  pendingClaimsCount: number;
  permissions: {
    canEdit: boolean;
    canReviewClaims: boolean;
    canClaim: boolean;
  };
}

function ItemDetailInner() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, refresh: refreshAuth } = useAuth();
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const proofInputRef = useRef<HTMLInputElement>(null);

  const [data, setData] = useState<ItemDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(() => {
    if (searchParams.get("created") === "1") {
      const m = Number(searchParams.get("matched")) || 0;
      return m > 0
        ? `Report published! Automated matcher immediately found ${m} candidate match${m > 1 ? "es" : ""}.`
        : "Report published! You'll be notified automatically when potential matches arrive.";
    }
    return null;
  });

  const [activeMediaIdx, setActiveMediaIdx] = useState(0);
  const [nextStatus, setNextStatus] = useState<ItemStatus | "">("");
  const [statusNote, setStatusNote] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [rematching, setRematching] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // Private claim form
  const [answer1, setAnswer1] = useState("");
  const [answer2, setAnswer2] = useState("");
  const [proofDescription, setProofDescription] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [submittingClaim, setSubmittingClaim] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!params.id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/items/${params.id}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Item not found.");
        return;
      }
      setData(json);
      setActiveMediaIdx(0);
    } catch {
      setError("Network error while loading report.");
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleStatusTransition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nextStatus || !data) return;
    setUpdatingStatus(true);
    setError(null);
    try {
      const res = await fetch(`/api/items/${data.item.id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus, note: statusNote }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to update status.");
        return;
      }
      setStatusNote("");
      setNextStatus("");
      setBanner(`Status updated to ${STATUS_META[nextStatus as ItemStatus].label}.`);
      await load();
      await refreshAuth();
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleRematch = async () => {
    if (!data) return;
    setRematching(true);
    try {
      const res = await fetch("/api/matches/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reportId: data.item.id }),
      });
      const json = await res.json();
      if (res.ok) {
        setBanner(
          `Matching engine evaluated ${json.evaluated} opposite reports and found ${json.matched} match${json.matched === 1 ? "" : "es"}.`
        );
        await load();
      }
    } finally {
      setRematching(false);
    }
  };

  const handleOwnerMediaUpload = async (file: File | undefined) => {
    if (!file || !data) return;
    setUploadingMedia(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("isPrivate", "false");
      const res = await fetch(`/api/items/${data.item.id}/media`, {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Upload failed.");
        return;
      }
      setBanner("Photo added to report.");
      await load();
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleDeleteReport = async () => {
    if (!data) return;
    if (!confirm("Delete this item report permanently? This cannot be undone.")) return;
    const res = await fetch(`/api/items/${data.item.id}`, { method: "DELETE" });
    if (res.ok) {
      router.push("/items");
    }
  };

  const handleSubmitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setClaimError(null);
    setSubmittingClaim(true);
    try {
      let proofMediaId: string | null = null;
      if (proofFile) {
        const fd = new FormData();
        fd.append("file", proofFile);
        fd.append("isPrivate", "true");
        fd.append("caption", "Private ownership proof evidence");
        const mRes = await fetch(`/api/items/${data.item.id}/media`, {
          method: "POST",
          body: fd,
        });
        const mJson = await mRes.json();
        if (!mRes.ok) {
          setClaimError(mJson.error || "Could not upload proof photo.");
          return;
        }
        proofMediaId = mJson.media.id;
      }

      const linkedMatch = data.matches.find(
        (m) => m.lostReport.reporterId === user?.id
      );

      const res = await fetch(`/api/items/${data.item.id}/claims`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matchedReportId: linkedMatch?.lostReportId ?? null,
          answer1,
          answer2,
          proofDescription,
          proofMediaId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setClaimError(json.error || "Failed to submit verification claim.");
        return;
      }
      setBanner(
        "Private ownership claim submitted! The item reporter or a moderator will review your proof securely."
      );
      setAnswer1("");
      setAnswer2("");
      setProofDescription("");
      setProofFile(null);
      await load();
      await refreshAuth();
    } catch {
      setClaimError("Network error submitting claim.");
    } finally {
      setSubmittingClaim(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="card h-96 animate-pulse" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="card p-8">
          <p className="text-lg font-bold text-ink-900">
            {error || "Report not found"}
          </p>
          <Link href="/items" className="btn-primary mt-5">
            Back to Explorer
          </Link>
        </div>
      </div>
    );
  }

  const { item, statusEvents, matches, myClaim, permissions, pendingClaimsCount } = data;
  const activeMedia = item.media[activeMediaIdx];
  const currentStepIdx = LIFECYCLE_STEPS.indexOf(item.status);
  const allowedNext =
    user?.role === "ADMIN" || user?.role === "MODERATOR"
      ? ITEM_STATUSES.filter((s) => s !== item.status)
      : ALLOWED_STATUS_TRANSITIONS[item.status] ?? [];

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/items"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Explore
        </Link>

        {permissions.canEdit && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={rematching}
              onClick={handleRematch}
              className="btn-secondary py-2 px-3 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${rematching ? "animate-spin" : ""}`} />
              Re-run Matcher
            </button>
            <button
              type="button"
              onClick={handleDeleteReport}
              className="btn-secondary py-2 px-3 text-xs text-rose-600 hover:bg-rose-50 hover:border-rose-200"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        )}
      </div>

      {banner && (
        <div className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4.5 w-4.5 mt-0.5 shrink-0" />
          <span>{banner}</span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4.5 w-4.5 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left: Media + Details */}
        <div className="lg:col-span-2 space-y-6">
          <div className="card overflow-hidden">
            <div className="relative aspect-[16/10] bg-ink-100">
              {activeMedia ? (
                <img
                  src={activeMedia.url}
                  alt={activeMedia.caption || item.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-sm text-ink-400">
                  No media uploaded yet
                </div>
              )}
              {activeMedia?.isPrivate && (
                <div className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-ink-900/80 px-3 py-1 text-xs font-semibold text-white">
                  <Lock className="h-3 w-3" />
                  Private Media
                </div>
              )}
            </div>

            {(item.media.length > 1 || permissions.canEdit) && (
              <div className="flex flex-wrap items-center gap-2 p-3 border-t border-ink-100 bg-ink-50/50">
                {item.media.map((m, i) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setActiveMediaIdx(i)}
                    className={`relative h-14 w-20 overflow-hidden rounded-lg border-2 transition ${
                      i === activeMediaIdx
                        ? "border-brand-600"
                        : "border-transparent opacity-75 hover:opacity-100"
                    }`}
                  >
                    <img
                      src={m.url}
                      alt={m.caption || "Thumbnail"}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
                {permissions.canEdit && (
                  <>
                    <button
                      type="button"
                      disabled={uploadingMedia}
                      onClick={() => mediaInputRef.current?.click()}
                      className="h-14 px-3 rounded-lg border-2 border-dashed border-ink-300 bg-white text-xs font-semibold text-ink-600 hover:border-brand-400 hover:text-brand-700 inline-flex items-center gap-1.5"
                    >
                      <ImagePlus className="h-4 w-4" />
                      {uploadingMedia ? "Uploading…" : "Add Photo"}
                    </button>
                    <input
                      ref={mediaInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => handleOwnerMediaUpload(e.target.files?.[0])}
                    />
                  </>
                )}
              </div>
            )}

            <div className="p-6">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <TypeBadge type={item.type} />
                <StatusBadge status={item.status} />
                <span className="rounded-full bg-ink-100 px-2.5 py-0.5 text-[11px] font-semibold text-ink-700">
                  {item.category}
                </span>
                {item.rewardAmount ? (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                    Reward: ${item.rewardAmount}
                  </span>
                ) : null}
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink-900">
                {item.title}
              </h1>
              <p className="mt-3 text-sm sm:text-base text-ink-700 leading-relaxed whitespace-pre-line">
                {item.description}
              </p>

              {/* Structured Attributes Grid */}
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl bg-ink-50 p-4 border border-ink-100">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">
                    Location
                  </span>
                  <p className="mt-1 text-sm font-semibold text-ink-900 flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-brand-600 shrink-0" />
                    {item.locationZone}
                  </p>
                  {item.locationDetail && (
                    <p className="text-xs text-ink-600 mt-0.5 pl-5">
                      {item.locationDetail}
                    </p>
                  )}
                </div>

                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">
                    Date &amp; Time
                  </span>
                  <p className="mt-1 text-sm font-semibold text-ink-900 flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 text-brand-600 shrink-0" />
                    {formatShortDate(item.incidentDate)}
                    {item.incidentTime ? ` at ${item.incidentTime}` : ""}
                  </p>
                </div>

                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">
                    Colors
                  </span>
                  <div className="mt-1 flex flex-wrap items-center gap-3">
                    <ColorSwatch colorName={item.color} />
                    {item.secondaryColor && (
                      <ColorSwatch colorName={item.secondaryColor} />
                    )}
                  </div>
                </div>

                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">
                    Brand / Model
                  </span>
                  <p className="mt-1 text-sm font-semibold text-ink-900">
                    {item.brand || "Not specified"}
                  </p>
                </div>

                {item.distinguishingMarks && (
                  <div className="sm:col-span-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">
                      Distinguishing Marks
                    </span>
                    <p className="mt-1 text-sm text-ink-800">
                      {item.distinguishingMarks}
                    </p>
                  </div>
                )}

                {item.serialOrIdHint && (
                  <div className="sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-amber-800">
                      <Lock className="h-3 w-3" />
                      Private Owner / Staff Note
                    </span>
                    <p className="mt-1 text-sm text-amber-900 font-medium">
                      {item.serialOrIdHint}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Status Lifecycle Timeline */}
          <div className="card p-6">
            <h2 className="text-base font-bold text-ink-900 mb-4 flex items-center gap-2">
              <Clock className="h-4.5 w-4.5 text-brand-600" />
              Status Lifecycle
            </h2>

            <div className="grid grid-cols-5 gap-2 mb-6">
              {LIFECYCLE_STEPS.map((step, idx) => {
                const done = currentStepIdx >= idx;
                const current = item.status === step;
                return (
                  <div key={step} className="text-center">
                    <div
                      className={`h-2 rounded-full mb-2 transition ${
                        current
                          ? "bg-brand-600"
                          : done
                          ? "bg-found-500"
                          : "bg-ink-200"
                      }`}
                    />
                    <span
                      className={`text-[10px] sm:text-xs font-semibold ${
                        current
                          ? "text-brand-700"
                          : done
                          ? "text-ink-800"
                          : "text-ink-400"
                      }`}
                    >
                      {STATUS_META[step].label}
                    </span>
                  </div>
                );
              })}
            </div>

            {permissions.canEdit && (
              <form
                onSubmit={handleStatusTransition}
                className="mb-6 rounded-xl border border-ink-200 bg-ink-50/70 p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
              >
                <div className="sm:w-44">
                  <label className="label">Transition To</label>
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as ItemStatus)}
                    required
                    className="input py-2 text-xs"
                  >
                    <option value="">Select status…</option>
                    {allowedNext.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_META[s].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex-1">
                  <label className="label">Audit Note (optional)</label>
                  <input
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    placeholder="e.g., Handed over at Student Center desk"
                    className="input py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={updatingStatus || !nextStatus}
                  className="btn-primary py-2 px-4 text-xs"
                >
                  {updatingStatus ? "Updating…" : "Update Status"}
                </button>
              </form>
            )}

            <div className="space-y-3">
              {statusEvents.map((evt) => (
                <div
                  key={evt.id}
                  className="flex items-start gap-3 text-xs border-l-2 border-brand-200 pl-3 py-0.5"
                >
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 font-semibold text-ink-800">
                      <span>{evt.actorName}</span>
                      <span className="text-ink-400">→</span>
                      <StatusBadge status={evt.toStatus} />
                    </div>
                    {evt.note && (
                      <p className="text-ink-600 mt-0.5">{evt.note}</p>
                    )}
                  </div>
                  <span className="text-ink-400 shrink-0">
                    {formatRelativeTime(evt.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Automated Matches Section */}
          {matches.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-ink-900 flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-brand-600" />
                  Automated Match Candidates ({matches.length})
                </h2>
                <Link
                  href="/matches"
                  className="text-xs font-semibold text-brand-700 hover:text-brand-800"
                >
                  Open Match Dashboard
                </Link>
              </div>
              {matches.map((m) => (
                <MatchScoreCard key={m.id} match={m} showActions={false} />
              ))}
            </div>
          )}
        </div>

        {/* Right Sidebar: Reporter + Private Ownership Verification */}
        <div className="space-y-6">
          {/* Reporter Card */}
          <div className="card p-5">
            <h2 className="text-xs font-bold uppercase tracking-wide text-ink-500 mb-3">
              Reported By
            </h2>
            <div className="flex items-center gap-3">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white"
                style={{ backgroundColor: item.reporter.avatarColor }}
              >
                {item.reporter.name
                  .split(" ")
                  .map((n) => n[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-ink-900 truncate">
                    {item.reporter.name}
                  </p>
                  <RoleBadge role={item.reporter.role} />
                </div>
                <p className="text-xs text-ink-500 truncate">
                  {item.reporter.department || "Verified member"}
                </p>
              </div>
            </div>
            <p className="mt-3 text-[11px] text-ink-500 leading-relaxed">
              Contact details stay hidden by default and are only shared after private
              ownership verification is approved.
            </p>
          </div>

          {/* Pending Claims Alert for Owner / Staff */}
          {permissions.canReviewClaims && item.type === "FOUND" && (
            <div className="card p-5 border-found-200 bg-found-50/40">
              <div className="flex items-center gap-2 text-found-800 font-bold text-sm">
                <ShieldCheck className="h-4.5 w-4.5" />
                Private Claim Reviews
              </div>
              <p className="mt-1.5 text-xs text-ink-600">
                {pendingClaimsCount > 0
                  ? `You have ${pendingClaimsCount} pending ownership claim${pendingClaimsCount > 1 ? "s" : ""} waiting for private review.`
                  : "No pending claims yet. You'll be notified immediately when someone submits proof."}
              </p>
              <Link href="/claims" className="btn-teal w-full mt-4 text-xs py-2">
                Open Verification Inbox
              </Link>
            </div>
          )}

          {/* Private Ownership Verification Claim Form */}
          {item.type === "FOUND" && !permissions.canReviewClaims && (
            <div className="card p-5">
              <div className="flex items-center gap-2 text-ink-900 font-bold text-base mb-1">
                <Lock className="h-4.5 w-4.5 text-found-600" />
                Private Ownership Claim
              </div>

              {!user ? (
                <div className="mt-3 text-xs text-ink-600 space-y-3">
                  <p>
                    Think this is yours? Sign in to answer private verification
                    questions and attach proof visible only to the finder and moderators.
                  </p>
                  <Link href="/login" className="btn-primary w-full text-xs py-2.5">
                    Sign In to Verify Ownership
                  </Link>
                </div>
              ) : myClaim ? (
                <div className="mt-3 space-y-3 rounded-xl border border-ink-200 bg-ink-50 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink-700">
                      Your Claim Status
                    </span>
                    <ClaimStatusBadge
                      status={
                        myClaim.status as
                          | "PENDING"
                          | "MORE_INFO"
                          | "APPROVED"
                          | "REJECTED"
                          | "WITHDRAWN"
                      }
                    />
                  </div>
                  {myClaim.reviewerNote && (
                    <p className="text-xs text-ink-600">
                      <strong>Reviewer note:</strong> {myClaim.reviewerNote}
                    </p>
                  )}
                  <Link href="/claims" className="btn-secondary w-full text-xs py-2">
                    View Claim Details
                  </Link>
                </div>
              ) : permissions.canClaim ? (
                <form onSubmit={handleSubmitClaim} className="mt-3 space-y-3.5">
                  <p className="text-xs text-ink-600">
                    Your answers and proof are strictly private to the item finder and
                    moderators.
                  </p>

                  {claimError && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      {claimError}
                    </div>
                  )}

                  <div>
                    <label className="label">
                      {item.verificationQuestion1 || "Describe a private identifying detail *"}
                    </label>
                    <input
                      required
                      value={answer1}
                      onChange={(e) => setAnswer1(e.target.value)}
                      placeholder="Your private answer…"
                      className="input text-sm"
                    />
                  </div>

                  {item.verificationQuestion2 && (
                    <div>
                      <label className="label">{item.verificationQuestion2} *</label>
                      <input
                        required
                        value={answer2}
                        onChange={(e) => setAnswer2(e.target.value)}
                        placeholder="Your private answer…"
                        className="input text-sm"
                      />
                    </div>
                  )}

                  <div>
                    <label className="label">Proof of Ownership Details *</label>
                    <textarea
                      required
                      minLength={10}
                      rows={3}
                      value={proofDescription}
                      onChange={(e) => setProofDescription(e.target.value)}
                      placeholder="Serial number, receipt details, contents, or exact spot you lost it…"
                      className="input text-sm"
                    />
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => proofInputRef.current?.click()}
                      className="btn-secondary w-full py-2 text-xs"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      {proofFile
                        ? `Attached: ${proofFile.name}`
                        : "Attach Private Receipt / Photo (optional)"}
                    </button>
                    <input
                      ref={proofInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submittingClaim}
                    className="btn-teal w-full py-2.5 text-sm"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {submittingClaim ? "Submitting…" : "Submit Private Claim"}
                  </button>
                </form>
              ) : (
                <p className="mt-2 text-xs text-ink-500">
                  This report is currently closed to new ownership claims.
                </p>
              )}
            </div>
          )}

          {item.type === "LOST" && (
            <div className="card p-5 bg-brand-50/40 border-brand-200/70">
              <p className="text-sm font-bold text-ink-900">Did you find this item?</p>
              <p className="mt-1 text-xs text-ink-600 leading-relaxed">
                Publish a structured Found report with private verification questions
                and our matching engine will link it automatically.
              </p>
              <Link
                href="/report?type=FOUND"
                className="btn-primary w-full mt-4 text-xs py-2.5"
              >
                Report Found Item
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ItemDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 text-sm text-ink-500">
          Loading item report…
        </div>
      }
    >
      <ItemDetailInner />
    </Suspense>
  );
}
