"use client";

import { useState } from "react";
import { BarChart3, ChevronDown, ChevronUp } from "lucide-react";
import type { MarketAnalyticsSummary, MarketSegmentStat } from "@/lib/types/lead";

interface MarketAnalyticsPanelProps {
  readonly analytics: MarketAnalyticsSummary;
  readonly onSelectCity: (citySlug: string) => void;
  readonly onSelectCategory: (categorySlug: string) => void;
}

function pct(part: number, total: number): string {
  if (total <= 0) return "0%";
  return `${Math.round((part / total) * 100)}%`;
}

export function MarketAnalyticsPanel({
  analytics,
  onSelectCity,
  onSelectCategory
}: MarketAnalyticsPanelProps) {
  const [open, setOpen] = useState(false);

  if (analytics.byCity.length === 0 && analytics.byCategory.length === 0) {
    return null;
  }

  return (
    <section className="rounded-2xl border border-[#e4e2da] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-5 py-3.5 text-right transition hover:bg-stone-50/70"
      >
        <div className="flex items-center gap-2.5">
          <BarChart3 className="h-4 w-4 text-emerald-800" />
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              ملخص إحصائيات السوق المغربي (حسب المدينة والمجال)
            </h3>
            <p className="text-[11px] text-stone-500">
              نسبة الشركات بدون موقع أو بموقع ضعيف والدومينات القريبة من الانتهاء — اضغط على أي سطر
              للفلترة
            </p>
          </div>
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 text-stone-500" />
        ) : (
          <ChevronDown className="h-4 w-4 text-stone-500" />
        )}
      </button>

      {open && (
        <div className="grid grid-cols-1 gap-5 border-t border-stone-200 p-5 lg:grid-cols-2">
          <SegmentTable
            title="توزيع الفرص حسب المدينة"
            rows={analytics.byCity}
            onSelect={onSelectCity}
          />
          <SegmentTable
            title="توزيع الفرص حسب المجال"
            rows={analytics.byCategory}
            onSelect={onSelectCategory}
          />
        </div>
      )}
    </section>
  );
}

function SegmentTable({
  title,
  rows,
  onSelect
}: {
  readonly title: string;
  readonly rows: readonly MarketSegmentStat[];
  readonly onSelect: (slug: string) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-stone-200">
      <div className="border-b border-stone-200 bg-stone-50 px-3 py-2 text-xs font-bold text-stone-800">
        {title}
      </div>
      <table className="w-full border-collapse text-right text-[11px]">
        <thead>
          <tr className="border-b border-stone-100 text-stone-500">
            <th className="px-3 py-2">التصنيف</th>
            <th className="px-2 py-2">المجموع</th>
            <th className="px-2 py-2">بدون موقع</th>
            <th className="px-2 py-2">ضعيف</th>
            <th className="px-2 py-2">قرب يسالي</th>
            <th className="px-2 py-2">Tier A</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100 tabular-nums">
          {rows.map((row) => (
            <tr
              key={row.slug}
              onClick={() => onSelect(row.slug)}
              className="cursor-pointer hover:bg-emerald-50/40"
            >
              <td className="px-3 py-2 font-semibold text-stone-900">{row.label}</td>
              <td className="px-2 py-2 font-bold">{row.total}</td>
              <td className="px-2 py-2 text-rose-700">
                {row.noWebsite} ({pct(row.noWebsite, row.total)})
              </td>
              <td className="px-2 py-2 text-amber-800">
                {row.weakWebsite} ({pct(row.weakWebsite, row.total)})
              </td>
              <td className="px-2 py-2 font-semibold text-orange-700">
                {row.expiringDomains}
              </td>
              <td className="px-2 py-2 font-semibold text-emerald-800">{row.tierA}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
