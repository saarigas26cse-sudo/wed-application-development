"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { ItemReportDTO } from "@/lib/types";
import { ItemCard } from "@/components/ItemCard";

interface PublicStats {
  lostCount: number;
  foundCount: number;
  activeCount: number;
  resolvedCount: number;
  matchCount: number;
  highMatchCount: number;
}

export default function HomePage() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [recentItems, setRecentItems] = useState<ItemReportDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/stats").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/items?limit=6&sort=newest").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([statsData, itemsData]) => {
        if (statsData) setStats(statsData);
        if (itemsData?.items) setRecentItems(itemsData.items);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
    router.push(`/items${qs}`);
  };

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-ink-200 bg-gradient-to-b from-white via-brand-50/40 to-ink-50">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-16 pb-16 lg:pt-24 lg:pb-20">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-brand-700 shadow-sm mb-6">
              <Sparkles className="h-3.5 w-3.5" />
              Automated Multi-Factor Matching &amp; Private Verification
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-ink-900">
              Reunite lost items with{" "}
              <span className="bg-gradient-to-r from-brand-600 to-found-600 bg-clip-text text-transparent">
                verified owners
              </span>
            </h1>
            <p className="mt-5 text-base sm:text-lg text-ink-600 max-w-2xl mx-auto leading-relaxed">
              Submit structured reports with photos, let our scoring engine match
              lost and found items automatically, and protect handoffs with private
              hashed ownership challenges.
            </p>

            {/* Quick Search */}
            <form
              onSubmit={handleSearch}
              className="mt-8 mx-auto max-w-xl flex flex-col sm:flex-row gap-2.5"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4.5 w-4.5 text-ink-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search headphones, wallet, keys, library…"
                  className="input pl-10 py-3 rounded-2xl bg-white"
                />
              </div>
              <button type="submit" className="btn-primary py-3 px-6 rounded-2xl">
                Search Reports
              </button>
            </form>

            {/* Dual CTAs */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/report?type=LOST"
                className="inline-flex items-center gap-2 rounded-xl border border-lost-500/30 bg-lost-50 px-4 py-2 text-sm font-semibold text-lost-700 hover:bg-lost-100 transition"
              >
                Report a Lost Item
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/report?type=FOUND"
                className="inline-flex items-center gap-2 rounded-xl border border-found-500/30 bg-found-50 px-4 py-2 text-sm font-semibold text-found-700 hover:bg-found-100 transition"
              >
                Report a Found Item
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* Live Metrics */}
          <div className="mt-14 grid grid-cols-2 lg:grid-cols-4 gap-4 max-w-4xl mx-auto">
            {[
              {
                label: "Lost Reports",
                value: stats?.lostCount ?? "—",
                accent: "text-lost-700",
                bg: "bg-lost-50/70 border-lost-200/60",
              },
              {
                label: "Found Reports",
                value: stats?.foundCount ?? "—",
                accent: "text-found-700",
                bg: "bg-found-50/70 border-found-200/60",
              },
              {
                label: "Auto-Matched Pairs",
                value: stats?.matchCount ?? "—",
                accent: "text-brand-700",
                bg: "bg-brand-50/70 border-brand-200/60",
              },
              {
                label: "High-Confidence",
                value: stats?.highMatchCount ?? "—",
                accent: "text-emerald-700",
                bg: "bg-emerald-50/70 border-emerald-200/60",
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className={`rounded-2xl border ${stat.bg} p-4 text-center shadow-sm`}
              >
                <p className={`text-3xl font-extrabold tracking-tight ${stat.accent}`}>
                  {stat.value}
                </p>
                <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-ink-600">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink-900">
            End-to-end recovery built for trust
          </h2>
          <p className="mt-2 text-sm sm:text-base text-ink-600">
            Every stage from structured reporting to verified return is tracked, audited,
            and privacy-preserving.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
          {[
            {
              icon: ClipboardList,
              step: "01",
              title: "Structured Reporting",
              desc: "Capture category, colors, brand, zone, incident date, distinguishing marks, and uploaded item media.",
              color: "bg-brand-50 text-brand-700",
            },
            {
              icon: Sparkles,
              step: "02",
              title: "Automated Matching",
              desc: "Weighted scoring compares opposite reports across 6 factors including zone adjacency and keyword overlap.",
              color: "bg-indigo-50 text-indigo-700",
            },
            {
              icon: Lock,
              step: "03",
              title: "Private Verification",
              desc: "Finders set hashed challenge questions; claimants submit private proof and evidence visible only to reviewers.",
              color: "bg-found-50 text-found-700",
            },
            {
              icon: BellRing,
              step: "04",
              title: "Lifecycle & Alerts",
              desc: "Full status progression from Open to Returned with instant notifications and moderated audit logs.",
              color: "bg-amber-50 text-amber-700",
            },
          ].map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.step} className="card p-6 relative">
                <div className="flex items-center justify-between mb-4">
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${f.color}`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="text-xs font-extrabold text-ink-300">
                    {f.step}
                  </span>
                </div>
                <h3 className="text-base font-bold text-ink-900">{f.title}</h3>
                <p className="mt-2 text-sm text-ink-600 leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent Reports */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-10">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-ink-900">
              Recently reported items
            </h2>
            <p className="text-sm text-ink-600 mt-1">
              Browse active lost &amp; found listings with live automated match counts.
            </p>
          </div>
          <Link
            href="/items"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-800"
          >
            View all &amp; filter
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="card h-80 animate-pulse bg-white/80"
              />
            ))}
          </div>
        ) : recentItems.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {recentItems.map((item) => (
              <ItemCard key={item.id} item={item} />
            ))}
          </div>
        ) : (
          <div className="card p-10 text-center text-sm text-ink-500">
            No items reported yet. Create the first lost or found report!
          </div>
        )}
      </section>

      {/* Trust callout */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-6">
        <div className="rounded-3xl bg-gradient-to-r from-ink-900 via-slate-900 to-brand-900/90 p-8 sm:p-10 text-white shadow-elevated flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-teal-300 mb-2">
              <ShieldCheck className="h-4 w-4" />
              Role-Based Security &amp; Privacy
            </div>
            <h3 className="text-2xl font-bold tracking-tight">
              Secret proof stays private until ownership is verified
            </h3>
            <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-slate-300">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0" />
                Salted scrypt answer &amp; password hashing
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0" />
                Private evidence media access control
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0" />
                User, Moderator, and Admin role permissions
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0" />
                Contact info revealed only after approval
              </li>
            </ul>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/register"
              className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-ink-900 shadow-sm hover:bg-ink-100 transition"
            >
              Create Account
            </Link>
            <Link
              href="/login"
              className="rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white hover:bg-white/20 transition"
            >
              Demo Sign In
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
