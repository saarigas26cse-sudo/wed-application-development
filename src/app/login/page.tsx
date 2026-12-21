"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, KeyRound, LogIn, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

const DEMO_ACCOUNTS = [
  {
    label: "Regular User (Maya)",
    role: "USER",
    email: "maya@traceback.local",
    password: "UserPass123!",
    hint: "Owns lost Sony headphones & teal bottle",
  },
  {
    label: "Regular User (Liam)",
    role: "USER",
    email: "liam@traceback.local",
    password: "UserPass123!",
    hint: "Found headphones; pending wallet claim",
  },
  {
    label: "Moderator (Marcus)",
    role: "MODERATOR",
    email: "mod@traceback.local",
    password: "ModPass123!",
    hint: "Reviews claims & moderates reports",
  },
  {
    label: "Admin (Elena)",
    role: "ADMIN",
    email: "admin@traceback.local",
    password: "AdminPass123!",
    hint: "Full analytics & role management",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { refresh } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (targetEmail: string, targetPassword: string) => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed.");
        return;
      }
      await refresh();
      router.push("/matches");
      router.refresh();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submit(email, password);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-12">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        <div className="card p-6 sm:p-8">
          <div className="flex items-center gap-2.5 mb-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-ink-900">Sign in to TraceBack</h1>
              <p className="text-xs text-ink-500">
                Access matches, private verification claims, and notifications
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="label">
                Email Address
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="input"
              />
            </div>

            <div>
              <label htmlFor="password" className="label">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="input"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full py-3"
            >
              <LogIn className="h-4 w-4" />
              {submitting ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-ink-600">
            New to TraceBack?{" "}
            <Link
              href="/register"
              className="font-semibold text-brand-600 hover:text-brand-700"
            >
              Create an account
            </Link>
          </p>
        </div>

        {/* Local Demo Quick-Fill */}
        <div className="card p-6 sm:p-8 bg-ink-50/70">
          <div className="flex items-center gap-2 text-brand-700 mb-2">
            <ShieldCheck className="h-5 w-5" />
            <h2 className="text-base font-bold text-ink-900">
              Seeded Evaluation Accounts
            </h2>
          </div>
          <p className="text-xs text-ink-600 mb-4 leading-relaxed">
            Use any pre-seeded local account below to explore role-based access,
            automated match pairs, and private claim review workflows.
          </p>

          <div className="space-y-2.5">
            {DEMO_ACCOUNTS.map((acct) => (
              <button
                key={acct.email}
                type="button"
                disabled={submitting}
                onClick={() => {
                  setEmail(acct.email);
                  setPassword(acct.password);
                  submit(acct.email, acct.password);
                }}
                className="w-full text-left rounded-xl border border-ink-200 bg-white p-3.5 transition hover:border-brand-400 hover:shadow-sm disabled:opacity-60"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-ink-900">
                    {acct.label}
                  </span>
                  <span className="rounded-md bg-ink-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-ink-600">
                    {acct.role}
                  </span>
                </div>
                <p className="text-xs text-ink-500 mt-0.5">{acct.hint}</p>
                <p className="text-[11px] font-mono text-brand-700 mt-1">
                  {acct.email}
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
