import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Globe,
  ShieldCheck,
  Sparkles,
  Users,
  Smartphone
} from "lucide-react";
import { PrintReportButton } from "@/components/PrintReportButton";
import { getLeadById } from "@/lib/db/repository";

export const dynamic = "force-dynamic";

export default async function LeadReportPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    notFound();
  }

  const lead = getLeadById(numericId);
  if (!lead) {
    notFound();
  }

  const weaknesses =
    lead.aiAnalysis?.weaknesses ?? lead.auditReport?.detectedIssues ?? [];
  const opportunities = lead.aiAnalysis?.opportunities ?? [];
  const score = lead.auditReport?.performanceScore ?? 0;

  return (
    <div className="min-h-screen bg-[#f6f5f1] py-8 px-4 print:bg-white print:p-0">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between print:hidden">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            <ArrowRight className="h-4 w-4" />
            <span>العودة للوحة التحكم</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href={`/demo/${lead.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
            >
              <Sparkles className="h-4 w-4" />
              <span>معاينة الديمو التفاعلي</span>
            </Link>
            <PrintReportButton />
          </div>
        </div>

        <article className="rounded-2xl border border-stone-200 bg-white p-8 shadow-sm print:border-none print:shadow-none print:p-4 space-y-6">
          {/* Header */}
          <header className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-5">
            <div>
              <div className="text-xs font-semibold tracking-wide text-emerald-900">
                تقرير تشخيص الحضور الرقمي • DIGITAL AUDIT REPORT
              </div>
              <h1 className="mt-1 text-2xl font-bold text-stone-950">{lead.name}</h1>
              <p className="mt-1 text-sm text-stone-600">
                {lead.cityName}
                {lead.neighborhood ? ` — ${lead.neighborhood}` : ""} • {lead.categoryName}
                {lead.ownerName ? ` • المسؤول: ${lead.ownerName}` : ""}
              </p>
            </div>

            <div className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-center">
              <div className="text-[11px] font-medium text-stone-500">مؤشر الأداء التقني</div>
              <div className="mt-1 text-2xl font-bold text-stone-950 tabular-nums">
                {score} / 100
              </div>
            </div>
          </header>

          {/* Key Presence Metrics */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded-xl border border-stone-200 p-3">
              <div className="text-stone-500">الموقع الإلكتروني</div>
              <div className="mt-1 font-mono font-semibold text-stone-900 truncate" dir="ltr">
                {lead.domain ?? "بدون موقع"}
              </div>
            </div>
            <div className="rounded-xl border border-stone-200 p-3">
              <div className="text-stone-500">الأمان (HTTPS / SSL)</div>
              <div className="mt-1 font-semibold text-stone-900">
                {lead.auditReport?.isHttps ? "مفعل ✓" : "غير مفعل ✗"}
              </div>
            </div>
            <div className="rounded-xl border border-stone-200 p-3">
              <div className="text-stone-500">التوافق مع الهاتف</div>
              <div className="mt-1 font-semibold text-stone-900">
                {lead.auditReport?.hasViewportMeta ? "متوافق ✓" : "غير متوافق ✗"}
              </div>
            </div>
            <div className="rounded-xl border border-stone-200 p-3">
              <div className="text-stone-500">السرعة (TTFB)</div>
              <div className="mt-1 font-mono font-semibold text-stone-900 tabular-nums" dir="ltr">
                {lead.auditReport?.ttfbMs ? `${lead.auditReport.ttfbMs} ms` : "—"}
              </div>
            </div>
          </section>

          {/* Domain & Tech */}
          {(lead.domainIntel || lead.techStack.length > 0) && (
            <section className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-stone-900">
                <Globe className="h-4 w-4 text-emerald-800" />
                <span>تفاصيل الدومين والتقنيات المستعملة</span>
              </div>
              {lead.domainIntel && (
                <div className="flex flex-wrap gap-4 text-stone-700">
                  <span>
                    بداية الدومين:{" "}
                    <strong className="font-mono" dir="ltr">
                      {lead.domainIntel.createdAt?.slice(0, 10) ?? "—"}
                    </strong>
                  </span>
                  <span>
                    انتهاء الدومين:{" "}
                    <strong className="font-mono" dir="ltr">
                      {lead.domainIntel.expiresAt?.slice(0, 10) ?? "—"}
                    </strong>
                  </span>
                  <span>
                    المسجّل: <strong>{lead.domainIntel.registrar ?? "—"}</strong>
                  </span>
                </div>
              )}
              {lead.techStack.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {lead.techStack.map((t) => (
                    <span
                      key={t.name}
                      className="rounded-md border border-stone-200 bg-white px-2 py-0.5 font-mono text-[11px] text-stone-800"
                    >
                      {t.name}
                    </span>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Weaknesses */}
          <section className="space-y-3">
            <h2 className="text-sm font-bold text-stone-900">
              النقط التي تؤثر على ظهوركم وتحويل الزبناء
            </h2>
            {lead.aiAnalysis?.summaryAr && (
              <p className="rounded-xl bg-stone-50 p-3.5 text-xs leading-relaxed text-stone-700">
                {lead.aiAnalysis.summaryAr}
              </p>
            )}
            <ul className="space-y-2">
              {weaknesses.map((w, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 rounded-lg border border-rose-100 bg-rose-50/50 px-3 py-2 text-xs text-rose-900"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{w}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Opportunities & Agency Digital Solutions */}
          {(opportunities.length > 0 || lead.serviceOpportunities.length > 0) && (
            <section className="space-y-2.5">
              <h2 className="text-sm font-bold text-stone-900">
                الحلول والأدوات المقترحة لرفع المبيعات والحجوزات
              </h2>
              {lead.serviceOpportunities.length > 0 && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {lead.serviceOpportunities.map((op) => (
                    <div
                      key={op.code}
                      className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 text-xs"
                    >
                      <div className="font-bold text-emerald-950">{op.labelAr}</div>
                      <p className="mt-1 text-[11px] text-emerald-900">{op.reasonAr}</p>
                    </div>
                  ))}
                </div>
              )}
              {opportunities.length > 0 && (
                <ul className="space-y-2">
                  {opportunities.map((op, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 rounded-lg border border-emerald-100 bg-emerald-50/50 px-3 py-2 text-xs text-emerald-950"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                      <span>{op}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* Competitor FOMO Benchmark */}
          {lead.competitorBenchmark && (
            <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-1.5 text-xs">
              <div className="flex items-center gap-2 font-bold text-amber-950">
                <Users className="h-4 w-4 text-amber-700" />
                <span>مقارنة مع المنافسين ({lead.competitorBenchmark.scopeLabel})</span>
              </div>
              <p className="text-amber-900">
                تم رصد <strong className="tabular-nums">{lead.competitorBenchmark.totalPeers}</strong> منافس في نفس النشاط والمنطقة؛{" "}
                <strong className="tabular-nums">{lead.competitorBenchmark.withWebsitePct}%</strong> منهم يتوفرون على موقع إلكتروني، و{" "}
                <strong className="tabular-nums">{lead.competitorBenchmark.runningAdsCount}</strong> يشغلون إعلانات مدفوعة.
                {lead.competitorBenchmark.sampleCompetitors.length > 0 &&
                  ` (أمثلة: ${lead.competitorBenchmark.sampleCompetitors.join("، ")})`}
              </p>
            </section>
          )}

          {/* Real Mobile Screenshot Proof */}
          {lead.screenshotPath && (
            <section className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-stone-900">
                <Smartphone className="h-4 w-4 text-emerald-800" />
                <span>لقطة حقيقية لمظهر الموقع الحالي على الهاتف (Mobile Proof)</span>
              </div>
              <div className="mx-auto max-w-[260px] overflow-hidden rounded-2xl border border-stone-300 bg-white shadow-sm">
                <Image
                  unoptimized
                  src={lead.screenshotPath}
                  alt={`Mobile screenshot of ${lead.name}`}
                  width={390}
                  height={844}
                  className="aspect-[390/844] h-auto w-full object-cover"
                />
              </div>
            </section>
          )}

          {/* Recommended Package */}
          {lead.recommendedOffer && (
            <section className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-emerald-950">
                  <ShieldCheck className="h-4 w-4 text-emerald-800" />
                  <span>{lead.recommendedOffer.packageName}</span>
                </div>
                <span className="rounded-lg bg-emerald-900 px-3 py-1 font-mono text-xs font-bold text-white" dir="ltr">
                  {lead.recommendedOffer.priceRangeMad}
                </span>
              </div>
              <ul className="space-y-1 text-xs text-emerald-900">
                {lead.recommendedOffer.deliverables.map((d, idx) => (
                  <li key={idx}>• {d}</li>
                ))}
              </ul>
            </section>
          )}

          <footer className="border-t border-stone-200 pt-4 text-center text-[11px] text-stone-400">
            تم إعداد هذا التشخيص الرقمي بناءً على الفحص التقني العلني للموقع بتاريخ{" "}
            {new Date().toLocaleDateString("fr-MA")}
          </footer>
        </article>
      </div>
    </div>
  );
}
