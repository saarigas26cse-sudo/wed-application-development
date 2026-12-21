"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Filter,
  PlusCircle,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import {
  ITEM_CATEGORIES,
  ITEM_COLORS,
  ITEM_STATUSES,
  LOCATION_ZONES,
  STATUS_META,
} from "@/lib/constants";
import type { ItemReportDTO } from "@/lib/types";
import { ItemCard } from "@/components/ItemCard";
import { useAuth } from "@/components/AuthProvider";

function ItemsExplorerInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const [q, setQ] = useState(searchParams.get("q") || "");
  const [type, setType] = useState(searchParams.get("type") || "ALL");
  const [category, setCategory] = useState(searchParams.get("category") || "ALL");
  const [color, setColor] = useState(searchParams.get("color") || "ALL");
  const [zone, setZone] = useState(searchParams.get("zone") || "ALL");
  const [status, setStatus] = useState(searchParams.get("status") || "ALL");
  const [dateFrom, setDateFrom] = useState(searchParams.get("dateFrom") || "");
  const [dateTo, setDateTo] = useState(searchParams.get("dateTo") || "");
  const [sort, setSort] = useState(searchParams.get("sort") || "newest");
  const [mine, setMine] = useState(searchParams.get("mine") === "true");
  const [showFilters, setShowFilters] = useState(false);

  const [items, setItems] = useState<ItemReportDTO[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (type !== "ALL") params.set("type", type);
    if (category !== "ALL") params.set("category", category);
    if (color !== "ALL") params.set("color", color);
    if (zone !== "ALL") params.set("zone", zone);
    if (status !== "ALL") params.set("status", status);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    if (sort) params.set("sort", sort);
    if (mine) params.set("mine", "true");

    try {
      const res = await fetch(`/api/items?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not load item reports.");
        setItems([]);
        setTotal(0);
        return;
      }
      setItems(data.items || []);
      setTotal(Number(data.total) || 0);
    } catch {
      setError("Network error while fetching reports.");
    } finally {
      setLoading(false);
    }
  }, [q, type, category, color, zone, status, dateFrom, dateTo, sort, mine]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchItems();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchItems]);

  const resetFilters = () => {
    setQ("");
    setType("ALL");
    setCategory("ALL");
    setColor("ALL");
    setZone("ALL");
    setStatus("ALL");
    setDateFrom("");
    setDateTo("");
    setSort("newest");
    setMine(false);
    router.replace("/items");
  };

  const activeFilterCount = [
    category !== "ALL",
    color !== "ALL",
    zone !== "ALL",
    status !== "ALL",
    Boolean(dateFrom),
    Boolean(dateTo),
  ].filter(Boolean).length;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink-900">
            {mine ? "My Item Reports" : "Explore Lost & Found"}
          </h1>
          <p className="text-sm text-ink-600 mt-1">
            {loading
              ? "Searching reports…"
              : `${total} report${total === 1 ? "" : "s"} matching current filters`}
          </p>
        </div>
        <Link href="/report" className="btn-primary">
          <PlusCircle className="h-4 w-4" />
          New Report
        </Link>
      </div>

      {/* Search & Primary Controls */}
      <div className="card p-4 mb-6 space-y-4">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by title, brand, mark, room, or description…"
              className="input pl-10"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Segmented Type Toggle */}
            <div className="inline-flex rounded-xl border border-ink-200 bg-ink-50 p-1">
              {[
                { key: "ALL", label: "All" },
                { key: "LOST", label: "Lost" },
                { key: "FOUND", label: "Found" },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setType(opt.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    type === opt.key
                      ? "bg-white text-ink-900 shadow-sm"
                      : "text-ink-600 hover:text-ink-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {user && (
              <button
                type="button"
                onClick={() => setMine((prev) => !prev)}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  mine
                    ? "border-brand-300 bg-brand-50 text-brand-700"
                    : "border-ink-200 bg-white text-ink-700 hover:bg-ink-50"
                }`}
              >
                My Reports
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowFilters((prev) => !prev)}
              className="btn-secondary py-2 px-3 text-xs"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filters
              {activeFilterCount > 0 && (
                <span className="ml-1 rounded-full bg-brand-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              aria-label="Sort results"
              className="input w-auto py-2 text-xs font-semibold"
            >
              <option value="newest">Newest first</option>
              <option value="incident_desc">Most recent incident</option>
              <option value="matches_desc">Most matches</option>
              <option value="reward_desc">Highest reward</option>
              <option value="oldest">Oldest first</option>
            </select>
          </div>
        </div>

        {/* Advanced Filter Panel */}
        {showFilters && (
          <div className="pt-4 border-t border-ink-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="label">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="input text-xs"
              >
                <option value="ALL">All categories</option>
                {ITEM_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Color</label>
              <select
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="input text-xs"
              >
                <option value="ALL">Any color</option>
                {ITEM_COLORS.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Location Zone</label>
              <select
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                className="input text-xs"
              >
                <option value="ALL">All zones</option>
                {LOCATION_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="input text-xs"
              >
                <option value="ALL">All active statuses</option>
                {ITEM_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_META[s].label}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">From</label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="input text-xs px-2"
                />
              </div>
              <div>
                <label className="label">To</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="input text-xs px-2"
                />
              </div>
            </div>
          </div>
        )}

        {(q || type !== "ALL" || activeFilterCount > 0 || mine) && (
          <div className="flex items-center justify-between pt-2 border-t border-ink-100">
            <span className="inline-flex items-center gap-1.5 text-xs text-ink-500">
              <Filter className="h-3.5 w-3.5" />
              Active filters applied
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:text-brand-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset all
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="card h-80 animate-pulse" />
          ))}
        </div>
      ) : items.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {items.map((item) => (
            <ItemCard key={item.id} item={item} />
          ))}
        </div>
      ) : (
        <div className="card p-12 text-center">
          <p className="text-base font-bold text-ink-900">No matching reports found</p>
          <p className="text-sm text-ink-600 mt-1">
            Try clearing a filter or submit a new structured report so our engine can
            watch for matches automatically.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <button type="button" onClick={resetFilters} className="btn-secondary">
              Clear Filters
            </button>
            <Link href="/report" className="btn-primary">
              Report an Item
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ItemsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-ink-500">
          Loading explorer…
        </div>
      }
    >
      <ItemsExplorerInner />
    </Suspense>
  );
}
