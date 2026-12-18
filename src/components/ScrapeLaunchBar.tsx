"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Radar, Loader2, ShieldCheck, Globe, SlidersHorizontal, MapPin } from "lucide-react";
import {
  BUSINESS_CATEGORIES,
  MOROCCAN_CITIES,
  getNeighborhoodsForCity
} from "@/lib/morocco/catalog";
import type { ScrapeRunRecord } from "@/lib/types/lead";

export interface SystemCapabilities {
  readonly aiProvider: "gemini" | "openai" | "rule_based";
  readonly proxyCount: number;
  readonly rateLimitMs: number;
  readonly concurrency: number;
  readonly playwrightAuditEnabled: boolean;
  readonly googlePlacesConfigured: boolean;
  readonly googleSheetsConfigured: boolean;
  readonly smtpConfigured: boolean;
  readonly whatsappCloudConfigured: boolean;
}

interface ScrapeLaunchBarProps {
  readonly capabilities: SystemCapabilities;
  readonly onJobFinished: (run: ScrapeRunRecord, exportPath: string | null) => void;
}

const COUNT_PRESETS = [15, 30, 50, 100, 200] as const;

export function ScrapeLaunchBar({ capabilities, onJobFinished }: ScrapeLaunchBarProps) {
  const [citySlug, setCitySlug] = useState("casablanca");
  const [neighborhood, setNeighborhood] = useState("");
  const [categorySlug, setCategorySlug] = useState("clinics");
  const [keyword, setKeyword] = useState("");
  const [targetCount, setTargetCount] = useState<number>(30);
  const [useDirectories, setUseDirectories] = useState(true);
  const [useOsm, setUseOsm] = useState(true);
  const [useGooglePlaces, setUseGooglePlaces] = useState(false);
  const [enrichMissingContacts, setEnrichMissingContacts] = useState(true);
  const [verifyEmailMxEnabled, setVerifyEmailMxEnabled] = useState(true);
  const [skipWithoutContact, setSkipWithoutContact] = useState(false);
  const [directoryUrlsText, setDirectoryUrlsText] = useState("");
  const [showOptions, setShowOptions] = useState(false);
  const [autoGenerateOutreach, setAutoGenerateOutreach] = useState(true);
  const [autoExportExcel, setAutoExportExcel] = useState(true);
  const [running, setRunning] = useState(false);
  const [lastRun, setLastRun] = useState<ScrapeRunRecord | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const cityNeighborhoods = useMemo(
    () => getNeighborhoodsForCity(citySlug),
    [citySlug]
  );

  async function handleLaunch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setRunning(true);
    setLastRun(null);
    setStatusError(null);

    const directoryUrls = directoryUrlsText
      .split(/\r?\n/)
      .map((u) => u.trim())
      .filter(Boolean);

    const sources: Array<
      "morocco_directories" | "openstreetmap" | "google_places" | "directory_urls"
    > = [];
    if (useDirectories) sources.push("morocco_directories");
    if (useOsm) sources.push("openstreetmap");
    if (useGooglePlaces && capabilities.googlePlacesConfigured) sources.push("google_places");
    if (directoryUrls.length > 0) sources.push("directory_urls");

    if (sources.length === 0) {
      setStatusError("اختر مصدراً واحداً على الأقل أو أضف روابط.");
      setRunning(false);
      return;
    }

    const safeTargetCount = Math.min(Math.max(Number(targetCount) || 30, 1), 500);

    try {
      const response = await fetch("/api/scrape", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          citySlug,
          neighborhood: neighborhood.trim() || undefined,
          categorySlug,
          keyword: keyword.trim() || undefined,
          sources,
          directoryUrls,
          targetCount: safeTargetCount,
          enrichMissingContacts,
          verifyEmailMxEnabled,
          skipWithoutContact,
          autoGenerateOutreach,
          autoExportExcel
        })
      });

      const data = (await response.json()) as {
        run?: ScrapeRunRecord;
        exportPath?: string | null;
        error?: string;
      };

      if (!response.ok || !data.run) {
        setStatusError(data.error ?? "تعذر تشغيل مهمة البحث.");
        return;
      }

      setLastRun(data.run);
      onJobFinished(data.run, data.exportPath ?? null);
    } catch {
      setStatusError("حدث خطأ أثناء الاتصال بالسيرفر.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[#e4e2da] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-950 text-emerald-100">
            <Radar className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-stone-900">
              بحث جديد واستهداف الأحياء والمدن
            </h2>
            <p className="text-[11px] text-stone-500">
              النتائج الجديدة كتظهر مباشرة لتحت بلا خلط مع الأرشيف القديم
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-medium text-emerald-900">
            <ShieldCheck className="h-3.5 w-3.5" />
            robots.txt + Rate Limit ({capabilities.rateLimitMs}ms)
          </span>
          <button
            type="button"
            onClick={() => setShowOptions((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 py-1 font-medium text-stone-700 hover:bg-stone-100"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>خيارات المصادر المتقدمة</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleLaunch} className="space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          {/* City */}
          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-semibold text-stone-700">المدينة</label>
            <select
              value={citySlug}
              onChange={(e) => {
                setCitySlug(e.target.value);
                setNeighborhood("");
              }}
              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm focus:border-emerald-800 focus:outline-none"
            >
              <option value="all">جميع المدن المغربية الرئيسية</option>
              {MOROCCAN_CITIES.map((city) => (
                <option key={city.slug} value={city.slug}>
                  {city.nameAr} — {city.nameFr}
                </option>
              ))}
            </select>
          </div>

          {/* Neighborhood */}
          <div className="md:col-span-2">
            <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-stone-700">
              <MapPin className="h-3.5 w-3.5 text-emerald-800" />
              <span>الحي / المنطقة</span>
            </label>
            <input
              list="morocco-neighborhoods-list"
              value={neighborhood}
              onChange={(e) => setNeighborhood(e.target.value)}
              disabled={citySlug === "all"}
              placeholder={citySlug === "all" ? "اختر مدينة أولاً" : "مثال: المعاريف، أنفا..."}
              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm focus:border-emerald-800 focus:outline-none disabled:bg-stone-100 disabled:text-stone-400"
            />
            <datalist id="morocco-neighborhoods-list">
              {cityNeighborhoods.map((n) => (
                <option key={n.slug} value={n.nameFr}>
                  {n.nameAr} ({n.nameFr})
                </option>
              ))}
            </datalist>
            {cityNeighborhoods.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {cityNeighborhoods.slice(0, 3).map((n) => (
                  <button
                    key={n.slug}
                    type="button"
                    onClick={() => setNeighborhood(n.nameFr)}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      neighborhood === n.nameFr
                        ? "bg-emerald-900 text-white"
                        : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                    }`}
                  >
                    {n.nameAr}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Category */}
          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-semibold text-stone-700">المجال</label>
            <select
              value={categorySlug}
              onChange={(e) => setCategorySlug(e.target.value)}
              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm focus:border-emerald-800 focus:outline-none"
            >
              <option value="all">جميع المجالات الأساسية</option>
              {BUSINESS_CATEGORIES.map((cat) => (
                <option key={cat.slug} value={cat.slug}>
                  {cat.nameAr}
                </option>
              ))}
            </select>
          </div>

          {/* Keyword + Count */}
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-stone-700">
              كلمة مخصصة (اختياري)
            </label>
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tacos, Vétérinaire..."
              className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm focus:border-emerald-800 focus:outline-none"
            />
          </div>

          {/* Target Count + Submit */}
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-stone-700">
              العدد المطلوب
            </label>
            <div className="flex gap-1.5">
              <input
                type="number"
                min={1}
                max={500}
                value={targetCount}
                onChange={(e) => setTargetCount(Number(e.target.value) || 1)}
                className="w-20 rounded-xl border border-stone-300 px-2.5 py-2.5 text-sm font-bold tabular-nums focus:border-emerald-800 focus:outline-none"
              />
              <button
                type="submit"
                disabled={running}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0f5132] px-3 py-2.5 text-sm font-semibold text-white transition active:scale-[0.98] hover:bg-[#0a3b24] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {running ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Globe className="h-4 w-4" />
                )}
                <span>{running ? "جاري..." : "ابحث"}</span>
              </button>
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              {COUNT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTargetCount(preset)}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                    targetCount === preset
                      ? "bg-emerald-900 text-white"
                      : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        </div>

        {showOptions && (
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-stone-200 bg-stone-50/80 p-4 md:grid-cols-12">
            <div className="space-y-2 text-xs text-stone-700 md:col-span-6">
              <div className="font-bold text-stone-900">المصادر والإثراء:</div>
              <div className="flex flex-wrap gap-3">
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={useDirectories}
                    onChange={(e) => setUseDirectories(e.target.checked)}
                    className="h-4 w-4 accent-emerald-800"
                  />
                  <span>دلائل المغرب (GoAfrica + Annuaire)</span>
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={useOsm}
                    onChange={(e) => setUseOsm(e.target.checked)}
                    className="h-4 w-4 accent-emerald-800"
                  />
                  <span>خرائط OSM + Nominatim</span>
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={enrichMissingContacts}
                    onChange={(e) => setEnrichMissingContacts(e.target.checked)}
                    className="h-4 w-4 accent-emerald-800"
                  />
                  <span>إثراء تلقائي للنواقص</span>
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={verifyEmailMxEnabled}
                    onChange={(e) => setVerifyEmailMxEnabled(e.target.checked)}
                    className="h-4 w-4 accent-emerald-800"
                  />
                  <span>فحص MX للإيميل</span>
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={skipWithoutContact}
                    onChange={(e) => setSkipWithoutContact(e.target.checked)}
                    className="h-4 w-4 accent-emerald-800"
                  />
                  <span>تجاهل اللي بلا وسيلة تواصل</span>
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={autoGenerateOutreach}
                    onChange={(e) => setAutoGenerateOutreach(e.target.checked)}
                    className="h-4 w-4 accent-emerald-800"
                  />
                  <span>رسالة بالدارجة تلقائياً</span>
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={autoExportExcel}
                    onChange={(e) => setAutoExportExcel(e.target.checked)}
                    className="h-4 w-4 accent-emerald-800"
                  />
                  <span>حفظ Excel تلقائياً</span>
                </label>
                {capabilities.googlePlacesConfigured && (
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={useGooglePlaces}
                      onChange={(e) => setUseGooglePlaces(e.target.checked)}
                      className="h-4 w-4 accent-emerald-800"
                    />
                    <span>Google Places API</span>
                  </label>
                )}
              </div>
            </div>

            <div className="md:col-span-6">
              <label className="mb-1 block text-xs font-semibold text-stone-700">
                روابط مخصصة لفحصها مباشرة (اختياري)
              </label>
              <textarea
                dir="ltr"
                rows={2}
                value={directoryUrlsText}
                onChange={(e) => setDirectoryUrlsText(e.target.value)}
                placeholder="https://example-business.ma"
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-mono text-xs focus:border-emerald-800 focus:outline-none"
              />
            </div>
          </div>
        )}

        {statusError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-900">
            {statusError}
          </div>
        )}

        {lastRun && (
          <div
            className={`rounded-xl border px-4 py-2.5 text-xs ${
              lastRun.discoveredCount === 0
                ? "border-amber-300 bg-amber-50/80 text-amber-950"
                : "border-emerald-200 bg-emerald-50/70 text-emerald-950"
            }`}
          >
            <span className="font-semibold tabular-nums">
              {lastRun.discoveredCount === 0
                ? `لم يتم العثور على نتائج (${lastRun.logMessages[0] ?? "تأكد من الاتصال أو جرب حي آخر"}).`
                : `تم جلب ${lastRun.discoveredCount} شركة (${lastRun.createdCount} جديدة • ${lastRun.deduplicatedCount} متكررة مدمجة • ${lastRun.analyzedCount} تم فحصها) — يتم عرض نتائج هذا البحث الآن.`}
            </span>
          </div>
        )}
      </form>
    </section>
  );
}
