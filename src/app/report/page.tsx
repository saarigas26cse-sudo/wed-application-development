"use client";

import React, { Suspense, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  Lock,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import {
  CONTACT_PREFERENCES,
  ITEM_CATEGORIES,
  ITEM_COLORS,
  LOCATION_ZONES,
  type ReportType,
} from "@/lib/constants";
import { useAuth } from "@/components/AuthProvider";

interface PendingFile {
  file: File;
  preview: string;
  caption: string;
  isPrivate: boolean;
}

function ReportPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initialType: ReportType =
    searchParams.get("type")?.toUpperCase() === "FOUND" ? "FOUND" : "LOST";

  const [type, setType] = useState<ReportType>(initialType);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>(ITEM_CATEGORIES[0]);
  const [brand, setBrand] = useState("");
  const [color, setColor] = useState<string>("Black");
  const [secondaryColor, setSecondaryColor] = useState("");
  const [distinguishingMarks, setDistinguishingMarks] = useState("");
  const [serialOrIdHint, setSerialOrIdHint] = useState("");
  const [locationZone, setLocationZone] = useState<string>(LOCATION_ZONES[0]);
  const [locationDetail, setLocationDetail] = useState("");
  const [incidentDate, setIncidentDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [incidentTime, setIncidentTime] = useState("");
  const [rewardAmount, setRewardAmount] = useState("");
  const [contactPreference, setContactPreference] = useState<
    (typeof CONTACT_PREFERENCES)[number]
  >("IN_APP_ONLY");
  const [q1, setQ1] = useState("");
  const [a1, setA1] = useState("");
  const [q2, setQ2] = useState("");
  const [a2, setA2] = useState("");
  const [files, setFiles] = useState<PendingFile[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onFilesPicked = (list: FileList | null) => {
    if (!list) return;
    const next: PendingFile[] = [];
    for (const file of Array.from(list)) {
      if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) {
        setError("Only JPG, PNG, WebP, or GIF images are accepted.");
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        setError("Each image must be 5 MB or smaller.");
        continue;
      }
      next.push({
        file,
        preview: URL.createObjectURL(file),
        caption: "",
        isPrivate: false,
      });
    }
    setFiles((prev) => [...prev, ...next].slice(0, 5));
  };

  const removeFile = (idx: number) => {
    setFiles((prev) => {
      URL.revokeObjectURL(prev[idx].preview);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (type === "FOUND" && q1.trim() && !a1.trim()) {
      setError("Provide the expected answer for Verification Question 1.");
      return;
    }
    if (q2.trim() && !a2.trim()) {
      setError("Provide the expected answer for Verification Question 2.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          title,
          description,
          category,
          brand,
          color,
          secondaryColor,
          distinguishingMarks,
          serialOrIdHint,
          locationZone,
          locationDetail,
          incidentDate,
          incidentTime,
          rewardAmount: type === "LOST" && rewardAmount ? Number(rewardAmount) : null,
          contactPreference,
          verificationQuestion1: type === "FOUND" ? q1 : "",
          verificationAnswer1: type === "FOUND" ? a1 : "",
          verificationQuestion2: type === "FOUND" ? q2 : "",
          verificationAnswer2: type === "FOUND" ? a2 : "",
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit report.");
        return;
      }

      const reportId = data.item.id as string;

      // Upload attached media files sequentially
      for (const item of files) {
        const fd = new FormData();
        fd.append("file", item.file);
        fd.append("caption", item.caption);
        fd.append("isPrivate", String(item.isPrivate));
        await fetch(`/api/items/${reportId}/media`, {
          method: "POST",
          body: fd,
        });
      }

      const matched = data.matchSummary?.matched ?? 0;
      router.push(`/items/${reportId}?created=1&matched=${matched}`);
    } catch {
      setError("Network error while publishing report.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!authLoading && !user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <div className="card p-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-ink-900">Sign in to submit a report</h1>
          <p className="mt-2 text-sm text-ink-600">
            Reports are tied to authenticated accounts so we can notify you about
            matches and protect private ownership claims.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href="/login" className="btn-primary">
              Sign In
            </Link>
            <Link href="/register" className="btn-secondary">
              Create Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink-900">
          Structured Item Report
        </h1>
        <p className="text-sm text-ink-600 mt-1">
          The more specific your attributes, the higher the accuracy of our automated
          matching engine.
        </p>
      </div>

      {error && (
        <div className="mb-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Step 1: Type */}
        <section className="card p-6">
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink-500 mb-3">
            1. Report Type
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setType("LOST")}
              className={`rounded-2xl border-2 p-4 text-left transition ${
                type === "LOST"
                  ? "border-lost-500 bg-lost-50/70"
                  : "border-ink-200 bg-white hover:border-ink-300"
              }`}
            >
              <span className="inline-block rounded-full bg-lost-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-lost-700">
                Lost Item
              </span>
              <p className="mt-2 text-sm font-bold text-ink-900">
                I lost something
              </p>
              <p className="text-xs text-ink-600 mt-0.5">
                Get automatically notified when matching found items are reported.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setType("FOUND")}
              className={`rounded-2xl border-2 p-4 text-left transition ${
                type === "FOUND"
                  ? "border-found-500 bg-found-50/70"
                  : "border-ink-200 bg-white hover:border-ink-300"
              }`}
            >
              <span className="inline-block rounded-full bg-found-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-found-700">
                Found Item
              </span>
              <p className="mt-2 text-sm font-bold text-ink-900">
                I found something
              </p>
              <p className="text-xs text-ink-600 mt-0.5">
                Protect return handoffs with private ownership verification questions.
              </p>
            </button>
          </div>
        </section>

        {/* Step 2: Structured Details */}
        <section className="card p-6 space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink-500">
            2. Item Details &amp; Attributes
          </h2>

          <div>
            <label htmlFor="title" className="label">
              Item Title *
            </label>
            <input
              id="title"
              required
              minLength={3}
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                type === "LOST"
                  ? "e.g., Black Sony WH-1000XM5 Headphones"
                  : "e.g., Found Black Wireless Headphones in Gray Case"
              }
              className="input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="category" className="label">
                Category *
              </label>
              <select
                id="category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="input"
              >
                {ITEM_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="brand" className="label">
                Brand / Model
              </label>
              <input
                id="brand"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g., Apple, Fossil, Hydro Flask"
                className="input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="color" className="label">
                Primary Color *
              </label>
              <select
                id="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="input"
              >
                {ITEM_COLORS.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="secondaryColor" className="label">
                Secondary Color
              </label>
              <select
                id="secondaryColor"
                value={secondaryColor}
                onChange={(e) => setSecondaryColor(e.target.value)}
                className="input"
              >
                <option value="">None</option>
                {ITEM_COLORS.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="description" className="label">
              Description *
            </label>
            <textarea
              id="description"
              required
              minLength={10}
              maxLength={2000}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe appearance, contents, condition, and context. Avoid posting secret details publicly on FOUND items."
              className="input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="marks" className="label">
                Distinguishing Marks
              </label>
              <input
                id="marks"
                value={distinguishingMarks}
                onChange={(e) => setDistinguishingMarks(e.target.value)}
                placeholder="Scratches, stickers, charms, wear..."
                className="input"
              />
            </div>
            <div>
              <label htmlFor="serialHint" className="label">
                Private Serial / Locker Note
              </label>
              <input
                id="serialHint"
                value={serialOrIdHint}
                onChange={(e) => setSerialOrIdHint(e.target.value)}
                placeholder="Visible only to you &amp; moderators"
                className="input"
              />
            </div>
          </div>
        </section>

        {/* Step 3: Location & Time */}
        <section className="card p-6 space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink-500">
            3. Location &amp; Timeline
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="zone" className="label">
                Location Zone *
              </label>
              <select
                id="zone"
                value={locationZone}
                onChange={(e) => setLocationZone(e.target.value)}
                className="input"
              >
                {LOCATION_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="locationDetail" className="label">
                Specific Spot / Room
              </label>
              <input
                id="locationDetail"
                value={locationDetail}
                onChange={(e) => setLocationDetail(e.target.value)}
                placeholder="e.g., 3rd floor desk 14, Room 204"
                className="input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="incidentDate" className="label">
                Date {type === "LOST" ? "Lost" : "Found"} *
              </label>
              <input
                id="incidentDate"
                type="date"
                required
                value={incidentDate}
                onChange={(e) => setIncidentDate(e.target.value)}
                className="input"
              />
            </div>
            <div>
              <label htmlFor="incidentTime" className="label">
                Approx. Time
              </label>
              <input
                id="incidentTime"
                type="time"
                value={incidentTime}
                onChange={(e) => setIncidentTime(e.target.value)}
                className="input"
              />
            </div>
            {type === "LOST" ? (
              <div>
                <label htmlFor="reward" className="label">
                  Optional Reward ($)
                </label>
                <input
                  id="reward"
                  type="number"
                  min={0}
                  max={10000}
                  value={rewardAmount}
                  onChange={(e) => setRewardAmount(e.target.value)}
                  placeholder="0"
                  className="input"
                />
              </div>
            ) : (
              <div>
                <label htmlFor="contactPref" className="label">
                  Contact Reveal
                </label>
                <select
                  id="contactPref"
                  value={contactPreference}
                  onChange={(e) =>
                    setContactPreference(
                      e.target.value as (typeof CONTACT_PREFERENCES)[number]
                    )
                  }
                  className="input"
                >
                  <option value="IN_APP_ONLY">In-app only</option>
                  <option value="EMAIL_AFTER_APPROVAL">Email after approval</option>
                  <option value="PHONE_AFTER_APPROVAL">Phone after approval</option>
                </select>
              </div>
            )}
          </div>
        </section>

        {/* Step 4: Item Media */}
        <section className="card p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wide text-ink-500">
                4. Item Media (up to 5 photos)
              </h2>
              <p className="text-xs text-ink-500 mt-0.5">
                JPG, PNG, WebP, or GIF up to 5 MB each. Mark sensitive images as private.
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-secondary py-2 px-3 text-xs"
            >
              <ImagePlus className="h-4 w-4" />
              Add Photo
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={(e) => onFilesPicked(e.target.files)}
              className="hidden"
            />
          </div>

          {files.length === 0 ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full rounded-2xl border-2 border-dashed border-ink-200 bg-ink-50/50 py-8 flex flex-col items-center justify-center text-ink-500 hover:border-brand-400 hover:text-brand-700 transition"
            >
              <Upload className="h-6 w-6 mb-2" />
              <span className="text-sm font-semibold">Click to attach item photos</span>
              <span className="text-xs mt-0.5">
                Helps owners and moderators confirm visual matches faster
              </span>
            </button>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {files.map((item, idx) => (
                <div
                  key={item.preview}
                  className="rounded-xl border border-ink-200 p-2.5 flex gap-3 items-start"
                >
                  <img
                    src={item.preview}
                    alt="Preview"
                    className="h-20 w-24 rounded-lg object-cover bg-ink-100 shrink-0"
                  />
                  <div className="flex-1 min-w-0 space-y-2">
                    <input
                      type="text"
                      placeholder="Caption (optional)"
                      value={item.caption}
                      onChange={(e) =>
                        setFiles((prev) =>
                          prev.map((f, i) =>
                            i === idx ? { ...f, caption: e.target.value } : f
                          )
                        )
                      }
                      className="input py-1.5 text-xs"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-xs text-ink-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.isPrivate}
                          onChange={(e) =>
                            setFiles((prev) =>
                              prev.map((f, i) =>
                                i === idx ? { ...f, isPrivate: e.target.checked } : f
                              )
                            )
                          }
                          className="rounded border-ink-300"
                        />
                        Private photo
                      </label>
                      <button
                        type="button"
                        onClick={() => removeFile(idx)}
                        className="text-rose-600 hover:text-rose-700 p-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Step 5: Private Ownership Verification (FOUND items) */}
        {type === "FOUND" && (
          <section className="card p-6 space-y-4 border-found-200 bg-found-50/30">
            <div className="flex items-start gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-found-100 text-found-700">
                <Lock className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wide text-found-800">
                  5. Private Ownership Verification Challenges
                </h2>
                <p className="text-xs text-ink-600 mt-0.5">
                  Expected answers are hashed with salted scrypt and are never exposed
                  publicly. Reviewers see a similarity score when evaluating claims.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 pt-1">
              <div className="rounded-xl border border-found-200 bg-white p-4 space-y-3">
                <div>
                  <label className="label">Verification Question 1</label>
                  <input
                    value={q1}
                    onChange={(e) => setQ1(e.target.value)}
                    placeholder="e.g., What initials are stamped inside the wallet?"
                    className="input"
                  />
                </div>
                <div>
                  <label className="label">Expected Secret Answer 1</label>
                  <input
                    value={a1}
                    onChange={(e) => setA1(e.target.value)}
                    placeholder="Stored securely as a salted hash"
                    className="input"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-found-200 bg-white p-4 space-y-3">
                <div>
                  <label className="label">Verification Question 2 (Optional)</label>
                  <input
                    value={q2}
                    onChange={(e) => setQ2(e.target.value)}
                    placeholder="e.g., What color is the cord or sticker attached?"
                    className="input"
                  />
                </div>
                <div>
                  <label className="label">Expected Secret Answer 2</label>
                  <input
                    value={a2}
                    onChange={(e) => setA2(e.target.value)}
                    placeholder="Optional second verification factor"
                    className="input"
                  />
                </div>
              </div>
            </div>
          </section>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <div className="flex items-center gap-2 text-xs text-ink-500">
            <Sparkles className="h-4 w-4 text-brand-600" />
            Automated matching runs immediately upon publishing.
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="btn-primary py-3 px-6 text-sm"
          >
            <CheckCircle2 className="h-4 w-4" />
            {submitting
              ? "Publishing & Matching…"
              : `Publish ${type === "LOST" ? "Lost" : "Found"} Report`}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function ReportPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl px-4 py-12 text-sm text-ink-500">
          Loading report form…
        </div>
      }
    >
      <ReportPageInner />
    </Suspense>
  );
}
