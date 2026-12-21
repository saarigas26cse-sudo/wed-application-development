"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Compass,
  LogOut,
  Menu,
  PlusCircle,
  Search,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  X,
} from "lucide-react";
import { useAuth } from "./AuthProvider";
import { RoleBadge } from "./StatusBadge";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, unreadNotifications, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
    setUserMenuOpen(false);
  }, [pathname]);

  const isStaff = user?.role === "ADMIN" || user?.role === "MODERATOR";

  const navLinks = [
    { href: "/items", label: "Explore", icon: Search },
    ...(user
      ? [
          { href: "/matches", label: "Matches", icon: Sparkles },
          { href: "/claims", label: "Verification", icon: ShieldCheck },
        ]
      : []),
    ...(isStaff ? [{ href: "/admin", label: "Admin", icon: ShieldCheck }] : []),
  ];

  const handleLogout = async () => {
    await logout();
    router.push("/");
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-40 border-b border-ink-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          {/* Brand */}
          <Link href="/" className="flex items-center gap-2.5 group shrink-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-found-600 text-white shadow-sm transition group-hover:scale-105">
              <Compass className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <span className="text-base font-bold tracking-tight text-ink-900">
                Trace<span className="text-brand-600">Back</span>
              </span>
              <span className="hidden sm:block text-[10px] font-medium uppercase tracking-wider text-ink-500">
                Lost &amp; Found Matcher
              </span>
            </div>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden md:flex items-center gap-1">
            {navLinks.map((item) => {
              const active =
                pathname === item.href ||
                (item.href !== "/" && pathname.startsWith(item.href + "/"));
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    active
                      ? "bg-brand-50 text-brand-700"
                      : "text-ink-600 hover:bg-ink-100 hover:text-ink-900"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right actions */}
          <div className="flex items-center gap-2">
            <Link
              href="/report"
              className="hidden sm:inline-flex btn-primary py-2 px-3.5 text-sm"
            >
              <PlusCircle className="h-4 w-4" />
              Report Item
            </Link>

            {user ? (
              <>
                <Link
                  href="/notifications"
                  aria-label="Notifications"
                  className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-ink-200 bg-white text-ink-700 transition hover:bg-ink-50"
                >
                  <Bell className="h-4.5 w-4.5" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white ring-2 ring-white">
                      {unreadNotifications > 9 ? "9+" : unreadNotifications}
                    </span>
                  )}
                </Link>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setUserMenuOpen((prev) => !prev)}
                    className="flex items-center gap-2 rounded-xl border border-ink-200 bg-white p-1 pr-2.5 transition hover:bg-ink-50"
                  >
                    <span
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-white"
                      style={{ backgroundColor: user.avatarColor }}
                    >
                      {user.name
                        .split(" ")
                        .map((n) => n[0])
                        .slice(0, 2)
                        .join("")
                        .toUpperCase()}
                    </span>
                    <span className="hidden lg:inline text-sm font-semibold text-ink-800 max-w-[120px] truncate">
                      {user.name}
                    </span>
                  </button>

                  {userMenuOpen && (
                    <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-ink-200 bg-white p-2 shadow-elevated z-50">
                      <div className="px-3 py-2 border-b border-ink-100 mb-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-ink-900 truncate">
                            {user.name}
                          </p>
                          <RoleBadge role={user.role} />
                        </div>
                        <p className="text-xs text-ink-500 truncate mt-0.5">
                          {user.email}
                        </p>
                      </div>
                      <Link
                        href="/items?mine=true"
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-ink-700 hover:bg-ink-50"
                      >
                        <UserIcon className="h-4 w-4 text-ink-500" />
                        My Reports
                      </Link>
                      <Link
                        href="/matches"
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-ink-700 hover:bg-ink-50"
                      >
                        <Sparkles className="h-4 w-4 text-ink-500" />
                        Automated Matches
                      </Link>
                      <Link
                        href="/claims"
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-ink-700 hover:bg-ink-50"
                      >
                        <ShieldCheck className="h-4 w-4 text-ink-500" />
                        Ownership Claims
                      </Link>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50"
                      >
                        <LogOut className="h-4 w-4" />
                        Sign Out
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <Link href="/login" className="btn-secondary py-2 px-3.5">
                  Sign In
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle menu"
              className="md:hidden flex h-10 w-10 items-center justify-center rounded-xl border border-ink-200 bg-white text-ink-700"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="md:hidden border-t border-ink-200 bg-white px-4 py-3 space-y-1">
          {navLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-700 hover:bg-ink-50"
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
          <Link
            href="/report"
            className="flex items-center gap-2.5 rounded-xl bg-brand-600 px-3 py-2.5 text-sm font-semibold text-white"
          >
            <PlusCircle className="h-4 w-4" />
            Report Lost / Found Item
          </Link>
          {!user && (
            <div className="grid grid-cols-2 gap-2 pt-2">
              <Link href="/login" className="btn-secondary">
                Sign In
              </Link>
              <Link href="/register" className="btn-primary">
                Create Account
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
