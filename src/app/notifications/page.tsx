"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  CheckCheck,
  Lock,
  ShieldCheck,
  Sparkles,
  RefreshCw,
} from "lucide-react";
import type { NotificationDTO } from "@/lib/types";
import { formatRelativeTime } from "@/components/StatusBadge";
import { useAuth } from "@/components/AuthProvider";

const TYPE_META: Record<
  NotificationDTO["type"],
  { icon: typeof Bell; className: string; label: string }
> = {
  MATCH_FOUND: {
    icon: Sparkles,
    className: "bg-indigo-50 text-indigo-700",
    label: "Match",
  },
  CLAIM_SUBMITTED: {
    icon: ShieldCheck,
    className: "bg-amber-50 text-amber-700",
    label: "Claim",
  },
  CLAIM_DECISION: {
    icon: ShieldCheck,
    className: "bg-found-50 text-found-700",
    label: "Verification",
  },
  STATUS_CHANGED: {
    icon: RefreshCw,
    className: "bg-sky-50 text-sky-700",
    label: "Lifecycle",
  },
  SYSTEM: {
    icon: Bell,
    className: "bg-ink-100 text-ink-700",
    label: "System",
  },
};

export default function NotificationsPage() {
  const { user, loading: authLoading, setUnreadNotifications } = useAuth();
  const [items, setItems] = useState<NotificationDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [onlyUnread, setOnlyUnread] = useState(false);

  const load = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setItems(data.notifications || []);
        setUnreadNotifications(Number(data.unreadCount) || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [user, setUnreadNotifications]);

  useEffect(() => {
    load();
  }, [load]);

  const markRead = async (id: string) => {
    const res = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      const data = await res.json();
      setItems((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadNotifications(Number(data.unreadCount) || 0);
    }
  };

  const markAllRead = async () => {
    const res = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    if (res.ok) {
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadNotifications(0);
    }
  };

  if (!authLoading && !user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <div className="card p-8 text-center">
          <Lock className="mx-auto h-10 w-10 text-brand-600 mb-3" />
          <h1 className="text-xl font-bold text-ink-900">
            Sign in to view notifications
          </h1>
          <Link href="/login" className="btn-primary mt-5">
            Sign In
          </Link>
        </div>
      </div>
    );
  }

  const visible = onlyUnread ? items.filter((n) => !n.isRead) : items;
  const unreadCount = items.filter((n) => !n.isRead).length;

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink-900 flex items-center gap-2.5">
            <Bell className="h-7 w-7 text-brand-600" />
            Notifications
          </h1>
          <p className="text-sm text-ink-600 mt-1">
            {unreadCount} unread alert{unreadCount === 1 ? "" : "s"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyUnread((p) => !p)}
            className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              onlyUnread
                ? "border-brand-300 bg-brand-50 text-brand-700"
                : "border-ink-200 bg-white text-ink-700"
            }`}
          >
            Unread only
          </button>
          <button
            type="button"
            disabled={unreadCount === 0}
            onClick={markAllRead}
            className="btn-secondary py-2 px-3 text-xs"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark all read
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="card h-20 animate-pulse" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="card p-12 text-center text-sm text-ink-500">
          You&apos;re all caught up — no notifications to display.
        </div>
      ) : (
        <div className="card divide-y divide-ink-100 overflow-hidden">
          {visible.map((n) => {
            const meta = TYPE_META[n.type] || TYPE_META.SYSTEM;
            const Icon = meta.icon;
            return (
              <div
                key={n.id}
                className={`p-4 sm:p-5 flex items-start gap-4 transition ${
                  n.isRead ? "bg-white" : "bg-brand-50/40"
                }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.className}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {!n.isRead && (
                        <span className="h-2 w-2 rounded-full bg-brand-600" />
                      )}
                      <p className="text-sm font-bold text-ink-900">{n.title}</p>
                    </div>
                    <span className="text-[11px] text-ink-400">
                      {formatRelativeTime(n.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-ink-600">{n.message}</p>
                  <div className="mt-2.5 flex items-center gap-4">
                    {n.link && (
                      <Link
                        href={n.link}
                        onClick={() => {
                          if (!n.isRead) markRead(n.id);
                        }}
                        className="text-xs font-semibold text-brand-700 hover:text-brand-800"
                      >
                        Open details →
                      </Link>
                    )}
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => markRead(n.id)}
                        className="text-xs font-medium text-ink-500 hover:text-ink-800"
                      >
                        Mark as read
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
