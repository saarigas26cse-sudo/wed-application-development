import React from "react";
import Link from "next/link";
import { Calendar, Lock, MapPin, Sparkles } from "lucide-react";
import type { ItemReportDTO } from "@/lib/types";
import {
  ColorSwatch,
  formatShortDate,
  StatusBadge,
  TypeBadge,
} from "./StatusBadge";

export function ItemCard({ item }: { item: ItemReportDTO }) {
  const cover = item.media.find((m) => !m.isPrivate) ?? item.media[0];

  return (
    <Link
      href={`/items/${item.id}`}
      className="group card overflow-hidden flex flex-col transition duration-200 hover:-translate-y-0.5 hover:shadow-elevated hover:border-ink-300"
    >
      <div className="relative aspect-[16/10] bg-ink-100 overflow-hidden">
        {cover ? (
          <img
            src={cover.url}
            alt={item.title}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-ink-100 to-ink-200 text-xs font-medium text-ink-500">
            No photo uploaded
          </div>
        )}

        <div className="absolute top-3 left-3 flex items-center gap-1.5">
          <TypeBadge type={item.type} />
          {item.matchCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
              <Sparkles className="h-3 w-3" />
              {item.matchCount} match{item.matchCount > 1 ? "es" : ""}
            </span>
          )}
        </div>

        {item.hasVerificationQuestions && (
          <div
            title="Protected by private ownership verification questions"
            className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-lg bg-ink-900/75 px-2 py-1 text-[10px] font-semibold text-white backdrop-blur-sm"
          >
            <Lock className="h-3 w-3" />
            Protected
          </div>
        )}
      </div>

      <div className="p-4 flex-1 flex flex-col">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-brand-600">
            {item.category}
          </span>
          <StatusBadge status={item.status} />
        </div>

        <h3 className="text-base font-bold text-ink-900 line-clamp-1 group-hover:text-brand-700 transition">
          {item.title}
        </h3>
        <p className="mt-1 text-sm text-ink-600 line-clamp-2 flex-1">
          {item.description}
        </p>

        <div className="mt-4 pt-3 border-t border-ink-100 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-500">
          <span className="inline-flex items-center gap-1 min-w-0 truncate">
            <MapPin className="h-3.5 w-3.5 text-ink-400 shrink-0" />
            <span className="truncate">{item.locationZone}</span>
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <ColorSwatch colorName={item.color} />
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-ink-400" />
              {formatShortDate(item.incidentDate)}
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
