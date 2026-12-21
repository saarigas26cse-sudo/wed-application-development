"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  CheckCircle2,
  Database,
  Lock,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { STATUS_META, type ItemStatus, type UserRole } from "@/lib/constants";
import {
  formatRelativeTime,
  RoleBadge,
  StatusBadge,
} from "@/components/StatusBadge";
import { useAuth } from "@/components/AuthProvider";

interface OverviewData {
  totals: {
    users: number;
    reports: number;
    lost_reports: number;
    found_reports: number;
    media_files: number;
    matches: number;
    open_claims: number;
    approved_claims: number;
  };
  byStatus: Array<{ status: ItemStatus; count: number }>;
  byZone: Array<{ zone: string; count: number }>;
  users: Array<{
    id: string;
    email: string;
    name: string;
    role: UserRole;
    department: string | null;
    avatarColor: string;
    createdAt: string;
    reportCount: number;
    claimCount: number;
  }>;
  recentEvents: Array<{
    id: string;
    report_id: string;
    report_title: string;
    actor_name: string;
    from_status: string | null;
    to_status: ItemStatus;
    note: string | null;
    created_at: string;
  }>;
}

export default function AdminPage() {
  const { user, loading: authLoading } = useAuth();
  const isStaff = user?.role === "ADMIN" || user?.role === "MODERATOR";
  const isAdmin = user?.role === "ADMIN";

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isStaff) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.ok) {
        setOverview(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [isStaff]);

  useEffect(() => {
    load();
  }, [load]);

  const handleGlobalMatch = async () => {
    setRunning(true);
    setNotice(null);
    try {
      const res = await fetch("/api/matches/run", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setNotice(
          `Global match scan finished: ${data.pairsEvaluated} pairs evaluated, ${data.matchesFound} active matches (${data.matchesCreated} new).`
        );
        await load();
      }
    } finally {
      setRunning(false);
    }
  };

  const handleRoleChange = async (userId: string, role: UserRole) => {
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice(data.error || "Could not update role.");
      return;
    }
    setNotice("User role updated successfully.");
    await load();
  };

  if (!authLoading && !isStaff) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <div className="card p-8 text-center">
          <Lock className="mx-auto h-10 w-10 text-rose-600 mb-3" />
          <h1 className="text-xl font-bold text-ink-900">Restricted Console</h1>
          <p className="mt-2 text-sm text-ink-600">
            Moderator or Administrator privileges are required to view system
            analytics and manage roles.
          </p>
          <Link href="/login" className="btn-primary mt-5">
            Sign in with Staff Account
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink-900 flex items-center gap-2.5">
            <ShieldCheck className="h-7 w-7 text-brand-600" />
            Moderation &amp; Admin Console
          </h1>
          <p className="text-sm text-ink-600 mt-1">
            Monitor item lifecycles, hotspot zones, media storage, and user roles.
          </p>
        </div>

        <button
          type="button"
          disabled={running}
          onClick={handleGlobalMatch}
          className="btn-primary"
        >
          <RefreshCw className={`h-4 w-4 ${running ? "animate-spin" : ""}`} />
          {running ? "Scanning All Pairs…" : "Run Global Matcher"}
        </button>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4.5 w-4.5 shrink-0" />
          {notice}
        </div>
      )}

      {loading || !overview ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="card h-28 animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: "Total Reports", value: overview.totals.reports, sub: `${overview.totals.lost_reports} lost • ${overview.totals.found_reports} found` },
              { label: "Active Matches", value: overview.totals.matches, sub: "Weighted score ≥ 30" },
              { label: "Open Claims", value: overview.totals.open_claims, sub: `${overview.totals.approved_claims} verified & approved` },
              { label: "Users & Media", value: overview.totals.users, sub: `${overview.totals.media_files} stored media files` },
            ].map((k) => (
              <div key={k.label} className="card p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">
                  {k.label}
                </p>
                <p className="mt-1 text-3xl font-extrabold text-ink-900">
                  {k.value}
                </p>
                <p className="mt-1 text-xs text-ink-500">{k.sub}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Status Breakdown */}
            <div className="card p-6">
              <h2 className="text-base font-bold text-ink-900 mb-4 flex items-center gap-2">
                <Database className="h-4.5 w-4.5 text-brand-600" />
                Report Status Breakdown
              </h2>
              <div className="space-y-3">
                {overview.byStatus.map((s) => {
                  const pct =
                    overview.totals.reports > 0
                      ? Math.round((s.count / overview.totals.reports) * 100)
                      : 0;
                  return (
                    <div key={s.status}>
                      <div className="flex items-center justify-between text-xs font-semibold mb-1">
                        <span>{STATUS_META[s.status]?.label || s.status}</span>
                        <span className="text-ink-500">
                          {s.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-ink-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-brand-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Hotspot Zones */}
            <div className="card p-6">
              <h2 className="text-base font-bold text-ink-900 mb-4">
                Top Location Hotspots
              </h2>
              <div className="space-y-3">
                {overview.byZone.map((z) => {
                  const max = overview.byZone[0]?.count || 1;
                  const pct = Math.round((z.count / max) * 100);
                  return (
                    <div key={z.zone}>
                      <div className="flex items-center justify-between text-xs font-semibold mb-1">
                        <span className="text-ink-800">{z.zone}</span>
                        <span className="text-ink-500">{z.count} reports</span>
                      </div>
                      <div className="h-2 rounded-full bg-ink-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-found-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Users Table */}
          <div className="card overflow-hidden">
            <div className="px-6 py-4 border-b border-ink-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-ink-900 flex items-center gap-2">
                <Users className="h-4.5 w-4.5 text-brand-600" />
                User Directory &amp; Roles
              </h2>
              {!isAdmin && (
                <span className="text-xs text-ink-500">
                  Only Admins may change roles
                </span>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-ink-50 text-xs uppercase text-ink-500">
                  <tr>
                    <th className="px-6 py-3">User</th>
                    <th className="px-6 py-3">Department</th>
                    <th className="px-6 py-3">Reports</th>
                    <th className="px-6 py-3">Claims</th>
                    <th className="px-6 py-3">Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {overview.users.map((u) => (
                    <tr key={u.id} className="hover:bg-ink-50/50">
                      <td className="px-6 py-3.5">
                        <div className="flex items-center gap-3">
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                            style={{ backgroundColor: u.avatarColor }}
                          >
                            {u.name
                              .split(" ")
                              .map((p) => p[0])
                              .slice(0, 2)
                              .join("")
                              .toUpperCase()}
                          </span>
                          <div>
                            <p className="font-semibold text-ink-900">{u.name}</p>
                            <p className="text-xs text-ink-500">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-3.5 text-xs text-ink-600">
                        {u.department || "—"}
                      </td>
                      <td className="px-6 py-3.5 text-xs font-semibold text-ink-800">
                        {u.reportCount}
                      </td>
                      <td className="px-6 py-3.5 text-xs font-semibold text-ink-800">
                        {u.claimCount}
                      </td>
                      <td className="px-6 py-3.5">
                        {isAdmin ? (
                          <select
                            value={u.role}
                            onChange={(e) =>
                              handleRoleChange(u.id, e.target.value as UserRole)
                            }
                            className="input py-1.5 px-2.5 text-xs font-semibold w-auto"
                          >
                            <option value="USER">USER</option>
                            <option value="MODERATOR">MODERATOR</option>
                            <option value="ADMIN">ADMIN</option>
                          </select>
                        ) : (
                          <RoleBadge role={u.role} />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Audit Feed */}
          <div className="card p-6">
            <h2 className="text-base font-bold text-ink-900 mb-4 flex items-center gap-2">
              <Activity className="h-4.5 w-4.5 text-brand-600" />
              Recent Status Lifecycle Audit Trail
            </h2>
            <div className="space-y-3">
              {overview.recentEvents.map((evt) => (
                <div
                  key={evt.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-ink-100 pb-2.5 last:border-0"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink-900">
                      {evt.actor_name}
                    </span>
                    <span className="text-ink-400">updated</span>
                    <Link
                      href={`/items/${evt.report_id}`}
                      className="font-semibold text-brand-700 hover:underline"
                    >
                      {evt.report_title}
                    </Link>
                    <StatusBadge status={evt.to_status} />
                    {evt.note && (
                      <span className="text-ink-500">— {evt.note}</span>
                    )}
                  </div>
                  <span className="text-ink-400">
                    {formatRelativeTime(evt.created_at)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
