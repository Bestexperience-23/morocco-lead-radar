"use client";

import { useState, type FormEvent } from "react";
import { Plus, X, Loader2 } from "lucide-react";
import { BUSINESS_CATEGORIES, MOROCCAN_CITIES } from "@/lib/morocco/catalog";
import type { LeadRecord } from "@/lib/types/lead";

interface AddLeadModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onSaved: (lead: LeadRecord, deduplicated: boolean) => void;
}

export function AddLeadModal({ open, onClose, onSaved }: AddLeadModalProps) {
  const [name, setName] = useState("");
  const [citySlug, setCitySlug] = useState("casablanca");
  const [categorySlug, setCategorySlug] = useState("restaurants");
  const [phoneRaw, setPhoneRaw] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [email, setEmail] = useState("");
  const [instagramUrl, setInstagramUrl] = useState("");
  const [facebookUrl, setFacebookUrl] = useState("");
  const [analyzeNow, setAnalyzeNow] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          citySlug,
          categorySlug,
          phoneRaw: phoneRaw || undefined,
          websiteUrl: websiteUrl || undefined,
          email: email || undefined,
          instagramUrl: instagramUrl || undefined,
          facebookUrl: facebookUrl || undefined,
          analyzeNow
        })
      });

      const data = (await response.json()) as {
        lead?: LeadRecord;
        deduplicated?: boolean;
        error?: string;
      };

      if (!response.ok || !data.lead) {
        setError(data.error ?? "تعذر حفظ الشركة");
        return;
      }

      onSaved(data.lead, Boolean(data.deduplicated));
      setName("");
      setPhoneRaw("");
      setWebsiteUrl("");
      setEmail("");
      setInstagramUrl("");
      setFacebookUrl("");
      onClose();
    } catch {
      setError("حدث خطأ أثناء الاتصال بالسيرفر");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-stone-100 pb-3">
          <div>
            <h2 className="text-lg font-bold text-stone-900">إضافة وفحص شركة يدوياً</h2>
            <p className="text-xs text-stone-500">
              يتم التحقق تلقائياً من منع التكرار واستخراج الواتساب والتقنية المستعملة.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-500 transition hover:bg-stone-100 hover:text-stone-900"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700">
              اسم الشركة / المشروع *
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: Riad Al Amal أو Snack Atlas"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">المدينة</label>
              <select
                value={citySlug}
                onChange={(e) => setCitySlug(e.target.value)}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
              >
                {MOROCCAN_CITIES.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.nameAr} ({c.nameFr})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">المجال</label>
              <select
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
              >
                {BUSINESS_CATEGORIES.map((cat) => (
                  <option key={cat.slug} value={cat.slug}>
                    {cat.nameAr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">
                الهاتف / الواتساب
              </label>
              <input
                dir="ltr"
                value={phoneRaw}
                onChange={(e) => setPhoneRaw(e.target.value)}
                placeholder="06 61 23 45 67"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">
                الموقع الإلكتروني (اختياري)
              </label>
              <input
                dir="ltr"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://example.ma"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">
                البريد الإلكتروني
              </label>
              <input
                dir="ltr"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="contact@entreprise.ma"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">Instagram</label>
              <input
                dir="ltr"
                value={instagramUrl}
                onChange={(e) => setInstagramUrl(e.target.value)}
                placeholder="https://instagram.com/..."
                className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700">Facebook</label>
            <input
              dir="ltr"
              value={facebookUrl}
              onChange={(e) => setFacebookUrl(e.target.value)}
              placeholder="https://facebook.com/..."
              className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-700">
            <input
              type="checkbox"
              checked={analyzeNow}
              onChange={(e) => setAnalyzeNow(e.target.checked)}
              className="h-4 w-4 accent-emerald-800"
            />
            <span>فحص الموقع واستخراج التقنية وتصنيف القدرة المالية فوراً</span>
          </label>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-w-[130px] items-center justify-center gap-2 rounded-lg bg-[#0f5132] px-4 py-2 text-sm font-semibold text-white transition active:scale-[0.98] hover:bg-[#0a3b24] disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>جاري الفحص...</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>حفظ وتحليل</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
