import React from "react";
import Link from "next/link";
import { Compass, ShieldCheck } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-ink-200 bg-white mt-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-brand-600 to-found-600 text-white">
                <Compass className="h-4 w-4" />
              </div>
              <span className="text-sm font-bold text-ink-900">
                TraceBack Lost &amp; Found Matcher
              </span>
            </div>
            <p className="mt-2 max-w-md text-xs text-ink-500">
              Structured reporting, automated multi-factor matching, private ownership
              verification, and full status lifecycle tracking with role-based access control.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-ink-600">
            <Link href="/items" className="hover:text-brand-600 transition">
              Explore Items
            </Link>
            <Link href="/report" className="hover:text-brand-600 transition">
              Report Item
            </Link>
            <Link href="/matches" className="hover:text-brand-600 transition">
              Automated Matching
            </Link>
            <Link href="/claims" className="hover:text-brand-600 transition">
              Private Verification
            </Link>
            <span className="inline-flex items-center gap-1 text-found-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Hashed Secret Verification
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
