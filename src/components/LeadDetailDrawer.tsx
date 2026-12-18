"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  X,
  MessageCircle,
  Mail,
  RefreshCw,
  Sparkles,
  ExternalLink,
  Instagram,
  Facebook,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Star,
  Ban,
  BadgeCheck,
  Calendar,
  Flame,
  ShieldAlert,
  FileDown,
  Copy,
  Camera,
  Users,
  UserCheck,
  Bot
} from "lucide-react";
import { renderMessageTemplate } from "@/lib/outreach/template-renderer";
import {
  OUTREACH_STATUSES,
  type LeadRecord,
  type MessageTemplateRecord,
  type OutreachLogRecord,
  type OutreachStatus
} from "@/lib/types/lead";

const OUTREACH_LABELS: Record<OutreachStatus, string> = {
  new: "جديد",
  ready: "جاهز للتواصل",
  contacted: "تم التواصل",
  replied: "جاوب",
  meeting: "موعد",
  won: "تم الاتفاق (عميل)",
  ignored: "مستبعد"
};

interface LeadDetailDrawerProps {
  readonly lead: LeadRecord | null;
  readonly templates: readonly MessageTemplateRecord[];
  readonly onClose: () => void;
  readonly onLeadUpdated: (lead: LeadRecord) => void;
}

export function LeadDetailDrawer({
  lead,
  templates,
  onClose,
  onLeadUpdated
}: LeadDetailDrawerProps) {
  const [messageText, setMessageText] = useState(lead?.generatedMessage ?? "");
  const [notesText, setNotesText] = useState(lead?.notes ?? "");
  const [ownerText, setOwnerText] = useState(lead?.ownerName ?? "");
  const [followUpAt, setFollowUpAt] = useState(lead?.followUpAt ?? "");
  const [language, setLanguage] = useState<"darija" | "french" | "arabic">("darija");
  const [followUpStep, setFollowUpStep] = useState<1 | 2 | 3>(1);
  const [logs, setLogs] = useState<readonly OutreachLogRecord[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [capturingShot, setCapturingShot] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [sending, setSending] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!lead) return;

    let cancelled = false;
    fetch(`/api/leads/${lead.id}`)
      .then((res) => res.json())
      .then((data: { logs?: OutreachLogRecord[] }) => {
        if (!cancelled && data.logs) {
          setLogs(data.logs);
        }
      })
      .catch(() => {
        if (!cancelled) setLogs([]);
      });

    return () => {
      cancelled = true;
    };
  }, [lead]);

  if (!lead) return null;

  async function handleStatusChange(nextStatus: OutreachStatus) {
    if (!lead) return;
    const response = await fetch(`/api/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ outreachStatus: nextStatus })
    });
    const data = (await response.json()) as { lead?: LeadRecord };
    if (response.ok && data.lead) {
      onLeadUpdated(data.lead);
    }
  }

  async function handleToggleStar() {
    if (!lead) return;
    const response = await fetch(`/api/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isStarred: !lead.isStarred })
    });
    const data = (await response.json()) as { lead?: LeadRecord };
    if (response.ok && data.lead) {
      onLeadUpdated(data.lead);
    }
  }

  async function handleToggleBlacklist() {
    if (!lead) return;
    const response = await fetch(`/api/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isBlacklisted: !lead.isBlacklisted })
    });
    const data = (await response.json()) as { lead?: LeadRecord };
    if (response.ok && data.lead) {
      onLeadUpdated(data.lead);
      setFeedback(
        data.lead.isBlacklisted
          ? "تم نقل الشركة لقائمة الاستبعاد الدائمة ولن تظهر مستقبلاً."
          : "تمت استعادة الشركة من قائمة الاستبعاد."
      );
    }
  }

  async function handleSaveNotes() {
    if (!lead) return;
    setSavingNotes(true);
    try {
      const response = await fetch(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerName: ownerText.trim() || null,
          notes: notesText,
          generatedMessage: messageText,
          followUpAt: followUpAt || null
        })
      });
      const data = (await response.json()) as { lead?: LeadRecord };
      if (response.ok && data.lead) {
        onLeadUpdated(data.lead);
        setFeedback("تم حفظ الملاحظات، التذكير، والرسالة بنجاح.");
      }
    } finally {
      setSavingNotes(false);
    }
  }

  async function handleReanalyze() {
    if (!lead) return;
    setAnalyzing(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/leads/${lead.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "analyze" })
      });
      const data = (await response.json()) as { lead?: LeadRecord; error?: string };
      if (response.ok && data.lead) {
        onLeadUpdated(data.lead);
        setFeedback("تم تحديث التحليل التقني، فحص الإيميل (MX)، والباقة المقترحة.");
      } else {
        setFeedback(data.error ?? "تعذر إعادة التحليل.");
      }
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleCaptureScreenshot() {
    if (!lead) return;
    setCapturingShot(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/leads/${lead.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "capture_screenshot" })
      });
      const data = (await response.json()) as { lead?: LeadRecord; error?: string };
      if (response.ok && data.lead) {
        onLeadUpdated(data.lead);
        setFeedback("تم التقاط لقطة شاشة الهاتف وحفظها في التقرير.");
      } else {
        setFeedback(data.error ?? "تعذر التقاط لقطة الشاشة.");
      }
    } finally {
      setCapturingShot(false);
    }
  }

  async function handleGenerateMessage() {
    if (!lead) return;
    setGenerating(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/leads/${lead.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "generate_message", language, followUpStep })
      });
      const data = (await response.json()) as {
        lead?: LeadRecord;
        provider?: string;
        error?: string;
      };
      if (response.ok && data.lead) {
        setMessageText(data.lead.generatedMessage ?? "");
        onLeadUpdated(data.lead);
        setFeedback("تم توليد رسالة مخصصة بناءً على نقط ضعف الشركة.");
      } else {
        setFeedback(data.error ?? "تعذر توليد الرسالة.");
      }
    } finally {
      setGenerating(false);
    }
  }

  async function handleSend(channel: "whatsapp" | "email") {
    if (!lead) return;

    if (channel === "whatsapp" && !messageText.trim()) {
      setSending(true);
      try {
        const res = await fetch(`/api/leads/${lead.id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "quick_whatsapp", language })
        });
        const data = (await res.json()) as {
          lead?: LeadRecord;
          launchUrl?: string;
          message?: string;
          error?: string;
        };
        if (!res.ok || !data.launchUrl) {
          setFeedback(data.error ?? "تعذر تجهيز رابط الواتساب.");
          return;
        }
        if (data.message) setMessageText(data.message);
        if (data.lead) onLeadUpdated(data.lead);
        window.open(data.launchUrl, "_blank", "noopener,noreferrer");
        setFeedback("تم فتح واتساب بالرسالة الجاهزة.");
      } finally {
        setSending(false);
      }
      return;
    }

    if (!messageText.trim()) {
      setFeedback("اكتب أو ولّد رسالة أولاً قبل الإرسال.");
      return;
    }

    setSending(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/leads/${lead.id}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, message: messageText })
      });
      const data = (await response.json()) as {
        ok?: boolean;
        mode?: "direct_api" | "launch_url";
        launchUrl?: string | null;
        message?: string;
        lead?: LeadRecord;
        logs?: OutreachLogRecord[];
        error?: string;
      };

      if (!response.ok || !data.ok) {
        setFeedback(data.message ?? data.error ?? "تعذر إرسال الرسالة.");
        return;
      }

      if (data.lead) onLeadUpdated(data.lead);
      if (data.logs) setLogs(data.logs);
      setFeedback(data.message ?? "تم الإرسال.");

      if (data.launchUrl) {
        window.open(data.launchUrl, "_blank", "noopener,noreferrer");
      }
    } finally {
      setSending(false);
    }
  }

  const weaknesses =
    lead.aiAnalysis?.weaknesses ?? lead.auditReport?.detectedIssues ?? [];
  const opportunities = lead.aiAnalysis?.opportunities ?? [];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-2xl flex-col border-r border-stone-200 bg-[#faf9f6] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-stone-200 bg-white px-6 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleStar}
                className={`rounded-lg border p-1 transition ${
                  lead.isStarred
                    ? "border-amber-300 bg-amber-50 text-amber-500"
                    : "border-stone-200 text-stone-400 hover:text-amber-500"
                }`}
                title={lead.isStarred ? "إزالة من قائمة المهتم بهم" : "إضافة لقائمة المهتم بهم ★"}
              >
                <Star className={`h-4 w-4 ${lead.isStarred ? "fill-amber-400" : ""}`} />
              </button>
              <h2 className="text-lg font-bold text-stone-900">{lead.name}</h2>
              {lead.isHotLead && (
                <span className="inline-flex items-center gap-1 rounded-md bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-900">
                  <Flame className="h-3.5 w-3.5 text-orange-600" />
                  فرصة ساخنة
                </span>
              )}
              <span
                className={`rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${
                  lead.financialTier === "A"
                    ? "bg-emerald-100 text-emerald-900"
                    : lead.financialTier === "B"
                      ? "bg-amber-100 text-amber-900"
                      : "bg-stone-200 text-stone-700"
                }`}
              >
                Tier {lead.financialTier} ({lead.financialScore}/100)
              </span>
              {lead.duplicateHits > 0 && (
                <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-700 tabular-nums">
                  متكرر ×{lead.duplicateHits + 1}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-stone-500">
              {lead.cityName}
              {lead.neighborhood ? ` (${lead.neighborhood})` : ""} • {lead.categoryName} • المصدر:{" "}
              {lead.source}
              {lead.ownerName ? ` • المسؤول: ${lead.ownerName}` : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href={`/demo/${lead.id}`}
              target="_blank"
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
              title="فتح معاينة تفاعلية (QR Menu + Chatbot + Confirmation)"
            >
              <Bot className="h-3.5 w-3.5" />
              <span>معاينة ديمو</span>
            </Link>
            <Link
              href={`/report/${lead.id}`}
              target="_blank"
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
              title="فتح تقرير PDF للطباعة والإرسال"
            >
              <FileDown className="h-3.5 w-3.5 text-emerald-800" />
              <span>PDF</span>
            </Link>
            <button
              type="button"
              onClick={handleToggleBlacklist}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                lead.isBlacklisted
                  ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                  : "border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
              }`}
              title="استبعاد دائم من النتائج القادمة"
            >
              <Ban className="h-3.5 w-3.5" />
              <span>{lead.isBlacklisted ? "استرجاع" : "استبعاد"}</span>
            </button>
            <button
              type="button"
              onClick={handleReanalyze}
              disabled={analyzing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
            >
              {analyzing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>فحص وتحديث</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900"
              aria-label="إغلاق"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Contact & Social Card */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-stone-200 bg-white p-4 sm:grid-cols-2">
            <div>
              <div className="text-[11px] font-semibold text-stone-500">الواتساب والهاتف والإيميل</div>
              <div className="mt-1 space-y-1.5 text-sm">
                {lead.whatsappE164 ? (
                  <div className="flex items-center gap-2 font-mono text-emerald-800" dir="ltr">
                    <MessageCircle className="h-4 w-4 shrink-0" />
                    <span>{lead.whatsappE164}</span>
                  </div>
                ) : (
                  <span className="text-xs text-stone-400">لا يوجد رقم واتساب جوال</span>
                )}
                {lead.phoneE164 && lead.phoneE164 !== lead.whatsappE164 && (
                  <div className="font-mono text-xs text-stone-600" dir="ltr">
                    هاتف ثابت: {lead.phoneE164}
                  </div>
                )}
                {lead.email && (
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs text-stone-800" dir="ltr">
                    <span>{lead.email}</span>
                    {lead.emailMxValid === true && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                        <BadgeCheck className="h-3 w-3" /> MX
                      </span>
                    )}
                    {lead.emailProvider && (
                      <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-700">
                        {lead.emailProvider}
                      </span>
                    )}
                    {lead.emailMxValid === false && (
                      <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                        MX ✗
                      </span>
                    )}
                  </div>
                )}
                {(lead.openingHours || lead.priceRange) && (
                  <div className="pt-1 text-[11px] text-stone-500">
                    {lead.openingHours && <div>أوقات العمل: {lead.openingHours}</div>}
                    {lead.priceRange && <div>نطاق الأسعار: {lead.priceRange}</div>}
                  </div>
                )}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-semibold text-stone-500">الموقع والسوشيال ميديا</div>
              <div className="mt-1 flex flex-wrap gap-2 text-xs">
                {lead.websiteUrl ? (
                  <a
                    href={lead.websiteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-1 font-mono text-stone-800 hover:border-emerald-700"
                    dir="ltr"
                  >
                    <span>{lead.domain ?? lead.websiteUrl}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  <span className="rounded-md bg-rose-50 px-2 py-1 font-semibold text-rose-700">
                    بدون موقع إلكتروني
                  </span>
                )}

                {lead.instagramUrl && (
                  <a
                    href={lead.instagramUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-pink-200 bg-pink-50 px-2 py-1 text-pink-800 hover:bg-pink-100"
                  >
                    <Instagram className="h-3.5 w-3.5" />
                    <span>Instagram</span>
                  </a>
                )}

                {lead.facebookUrl && (
                  <a
                    href={lead.facebookUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-blue-800 hover:bg-blue-100"
                  >
                    <Facebook className="h-3.5 w-3.5" />
                    <span>Facebook</span>
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Domain Age, Expiry, Registrar & SSL Card */}
          {lead.domainIntel && (
            <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-stone-900">
                  استخبارات الدومين وSSL ({lead.domainIntel.rootDomain})
                </h3>
                <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                  {lead.domainIntel.ageBucket === "veteran" && (
                    <span className="rounded bg-emerald-100 px-2 py-0.5 text-emerald-900">
                      دومين قديم ({lead.domainIntel.ageYears ?? "+4"} سنة)
                    </span>
                  )}
                  {lead.domainIntel.ageBucket === "established" && (
                    <span className="rounded bg-stone-100 px-2 py-0.5 text-stone-800">
                      دومين متوسط ({lead.domainIntel.ageYears ?? "1-4"} سنة)
                    </span>
                  )}
                  {lead.domainIntel.ageBucket === "new" && (
                    <span className="rounded bg-sky-100 px-2 py-0.5 text-sky-900">
                      دومين جديد ({lead.domainIntel.ageYears ?? "<1"} سنة)
                    </span>
                  )}
                  {lead.domainIntel.expiringSoon && (
                    <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-2 py-0.5 text-rose-900">
                      <ShieldAlert className="h-3 w-3" />
                      {lead.domainIntel.daysUntilExpiry !== null &&
                      lead.domainIntel.daysUntilExpiry <= 0
                        ? "منتهي الصلاحية!"
                        : `ينتهي خلال ${lead.domainIntel.daysUntilExpiry} يوم`}
                    </span>
                  )}
                  {lead.domainIntel.isAbandonedSite && (
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-900">
                      موقع مهجور (© {lead.domainIntel.copyrightYear})
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs text-stone-700 sm:grid-cols-4">
                <div className="rounded-lg bg-stone-50 p-2">
                  <div className="text-[10px] text-stone-500">تاريخ البداية</div>
                  <div className="mt-0.5 font-mono font-semibold" dir="ltr">
                    {lead.domainIntel.createdAt ? lead.domainIntel.createdAt.slice(0, 10) : "—"}
                  </div>
                </div>
                <div className="rounded-lg bg-stone-50 p-2">
                  <div className="text-[10px] text-stone-500">تاريخ الانتهاء</div>
                  <div className="mt-0.5 font-mono font-semibold" dir="ltr">
                    {lead.domainIntel.expiresAt ? lead.domainIntel.expiresAt.slice(0, 10) : "—"}
                  </div>
                </div>
                <div className="rounded-lg bg-stone-50 p-2">
                  <div className="text-[10px] text-stone-500">مسجّل الدومين</div>
                  <div className="mt-0.5 truncate font-mono font-semibold" dir="ltr">
                    {lead.domainIntel.registrar ?? "—"}
                  </div>
                </div>
                <div className="rounded-lg bg-stone-50 p-2">
                  <div className="text-[10px] text-stone-500">شهادة SSL</div>
                  <div className="mt-0.5 font-mono font-semibold" dir="ltr">
                    {lead.domainIntel.sslDaysRemaining !== null
                      ? `${lead.domainIntel.sslDaysRemaining}d (${lead.domainIntel.sslValid ? "OK" : "ERR"})`
                      : lead.domainIntel.sslValid === false
                        ? "غير صالحة"
                        : "—"}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Recommended Offer & Budget */}
          {lead.recommendedOffer && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-emerald-950">
                  الباقة المقترحة: {lead.recommendedOffer.packageName}
                </div>
                <span className="rounded-md bg-emerald-900 px-2.5 py-1 font-mono text-xs font-bold text-white tabular-nums" dir="ltr">
                  {lead.recommendedOffer.priceRangeMad}
                </span>
              </div>
              <ul className="mt-2 space-y-1 text-xs text-emerald-900">
                {lead.recommendedOffer.deliverables.map((d, i) => (
                  <li key={i}>• {d}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Tech Stack, Ad Pixels & Performance Audit */}
          <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-stone-900">التحليل التقني ونقط الضعف</h3>
              {lead.auditReport && (
                <span className="font-mono text-xs font-semibold text-stone-600 tabular-nums">
                  الأداء: {lead.auditReport.performanceScore}/100
                  {lead.auditReport.ttfbMs !== null ? ` • TTFB ${lead.auditReport.ttfbMs}ms` : ""}
                </span>
              )}
            </div>

            {(lead.adPixels.length > 0 || lead.techStack.length > 0) && (
              <div className="flex flex-wrap gap-1.5">
                {lead.adPixels.map((px) => (
                  <span
                    key={px}
                    className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-900"
                  >
                    ADS: {px}
                  </span>
                ))}
                {lead.techStack.map((tech) => (
                  <span
                    key={tech.name}
                    className="rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 font-mono text-[11px] font-medium text-stone-700"
                  >
                    {tech.name}
                  </span>
                ))}
              </div>
            )}

            {lead.aiAnalysis && (
              <p className="rounded-lg bg-stone-50 p-3 text-xs leading-relaxed text-stone-700">
                {lead.aiAnalysis.summaryAr}
              </p>
            )}

            {weaknesses.length > 0 && (
              <ul className="space-y-1.5">
                {weaknesses.map((w, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs text-rose-800">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                    <span>{w}</span>
                  </li>
                ))}
              </ul>
            )}

            {opportunities.length > 0 && (
              <ul className="space-y-1.5 border-t border-stone-100 pt-2">
                {opportunities.map((op, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs text-emerald-900">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                    <span>{op}</span>
                  </li>
                ))}
              </ul>
            )}

            {lead.aiAnalysis?.financialReasoning && (
              <div className="border-t border-stone-100 pt-2 text-[11px] text-stone-500">
                <span className="font-semibold text-stone-700">تقييم القدرة المالية: </span>
                {lead.aiAnalysis.financialReasoning}
              </div>
            )}
          </div>

          {/* Service Opportunities & Competitor FOMO Benchmark */}
          {(lead.serviceOpportunities.length > 0 || lead.competitorBenchmark || lead.websiteUrl) && (
            <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-stone-900">
                  الخدمات المقترحة وإثبات الإقناع
                </h3>
                {lead.websiteUrl && (
                  <button
                    type="button"
                    onClick={handleCaptureScreenshot}
                    disabled={capturingShot}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1 text-xs font-semibold text-stone-800 hover:bg-stone-100 disabled:opacity-50"
                  >
                    {capturingShot ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Camera className="h-3.5 w-3.5 text-emerald-800" />
                    )}
                    <span>التقاط لقطة شاشة الهاتف</span>
                  </button>
                )}
              </div>

              {lead.serviceOpportunities.length > 0 && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {lead.serviceOpportunities.map((op) => (
                    <div
                      key={op.code}
                      className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-2.5 text-xs"
                    >
                      <div className="font-bold text-emerald-950">{op.labelAr}</div>
                      <div className="mt-0.5 text-[11px] text-emerald-900">{op.reasonAr}</div>
                    </div>
                  ))}
                </div>
              )}

              {lead.competitorBenchmark && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-xs text-amber-950">
                  <div className="flex items-center gap-1.5 font-bold">
                    <Users className="h-3.5 w-3.5 text-amber-700" />
                    <span>مقارنة المنافسين ({lead.competitorBenchmark.scopeLabel})</span>
                  </div>
                  <p className="mt-1 text-[11px]">
                    <strong className="tabular-nums">{lead.competitorBenchmark.withWebsitePct}%</strong>{" "}
                    من بين {lead.competitorBenchmark.totalPeers} منافس عندهم موقع إلكتروني، و{" "}
                    <strong className="tabular-nums">{lead.competitorBenchmark.runningAdsCount}</strong>{" "}
                    كيطلقو إعلانات ممولة.
                    {lead.competitorBenchmark.sampleCompetitors.length > 0 &&
                      ` (بحال: ${lead.competitorBenchmark.sampleCompetitors.join("، ")})`}
                  </p>
                </div>
              )}

              {lead.screenshotPath && (
                <div className="rounded-lg border border-stone-200 bg-stone-50 p-2">
                  <div className="mb-1.5 text-[11px] font-semibold text-stone-600">
                    صورة الموقع الحالية على شاشة الهاتف:
                  </div>
                  <div className="max-w-[200px] overflow-hidden rounded-xl border border-stone-300 bg-white">
                    <Image
                      unoptimized
                      src={lead.screenshotPath}
                      alt={`Mobile view of ${lead.name}`}
                      width={390}
                      height={844}
                      className="aspect-[390/844] h-auto w-full object-cover"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* CRM Status, Follow-up & Notes */}
          <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-stone-900">متابعة التواصل (CRM)</h3>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1 text-xs text-stone-600">
                  <Calendar className="h-3.5 w-3.5" />
                  <input
                    type="date"
                    value={followUpAt}
                    onChange={(e) => setFollowUpAt(e.target.value)}
                    className="rounded-lg border border-stone-300 px-2 py-1 text-xs"
                  />
                </label>
                <select
                  value={lead.outreachStatus}
                  onChange={(e) => handleStatusChange(e.target.value as OutreachStatus)}
                  className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800"
                >
                  {OUTREACH_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {OUTREACH_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-stone-600">
                  <UserCheck className="h-3.5 w-3.5" />
                  اسم المسؤول / الطبيب
                </label>
                <input
                  type="text"
                  value={ownerText}
                  onChange={(e) => setOwnerText(e.target.value)}
                  placeholder="مثال: Dr. Karim Tazi"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs focus:border-emerald-800 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-600">
                  ملاحظات المتابعة
                </label>
                <textarea
                  rows={2}
                  value={notesText}
                  onChange={(e) => setNotesText(e.target.value)}
                  placeholder="مثال: تكلمت مع المدير، طلب عرض ثمن يوم الخميس..."
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs focus:border-emerald-800 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* AI Outreach Message Generator & Quick WhatsApp Launch */}
          <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-stone-900">رسالة جاهزة للواتساب والإيميل</h3>
              <div className="flex flex-wrap items-center gap-2">
                {templates.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const tpl = templates.find((t) => String(t.id) === e.target.value);
                      if (tpl && lead) {
                        setMessageText(renderMessageTemplate(tpl.body, lead));
                      }
                    }}
                    className="rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-700"
                  >
                    <option value="" disabled>
                      اختر قالب جاهز...
                    </option>
                    {templates.map((tpl) => (
                      <option key={tpl.id} value={String(tpl.id)}>
                        {tpl.title}
                      </option>
                    ))}
                  </select>
                )}
                <select
                  value={followUpStep}
                  onChange={(e) => setFollowUpStep(Number(e.target.value) as 1 | 2 | 3)}
                  className="rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs font-medium"
                >
                  <option value={1}>رسالة #1 (أولى)</option>
                  <option value={2}>رسالة #2 (متابعة)</option>
                  <option value={3}>رسالة #3 (أخيرة)</option>
                </select>
                <select
                  value={language}
                  onChange={(e) =>
                    setLanguage(e.target.value as "darija" | "french" | "arabic")
                  }
                  className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs"
                >
                  <option value="darija">الدارجة المغربية</option>
                  <option value="french">Français</option>
                  <option value="arabic">العربية الفصحى</option>
                </select>
                <button
                  type="button"
                  onClick={handleGenerateMessage}
                  disabled={generating}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-60"
                >
                  {generating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <span>توليد ذكي</span>
                </button>
              </div>
            </div>

            <textarea
              rows={6}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="اختر قالباً جاهزاً أو اضغط على 'توليد ذكي'..."
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs leading-relaxed focus:border-emerald-800 focus:outline-none"
            />

            {feedback && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                {feedback}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveNotes}
                  disabled={savingNotes}
                  className="rounded-lg border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  {savingNotes ? "جاري الحفظ..." : "حفظ المسودة"}
                </button>
                <button
                  type="button"
                  disabled={!messageText.trim()}
                  onClick={() => {
                    navigator.clipboard.writeText(messageText);
                    setFeedback("تم نسخ نص الرسالة.");
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>نسخ</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={sending || !lead.email}
                  onClick={() => handleSend("email")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>فتح/إرسال إيميل</span>
                </button>

                <button
                  type="button"
                  disabled={sending || !lead.whatsappUrl}
                  onClick={() => handleSend("whatsapp")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f5132] px-4 py-2 text-xs font-semibold text-white transition active:scale-[0.98] hover:bg-[#0a3b24] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>فتح في واتساب بالرسالة الجاهزة</span>
                </button>
              </div>
            </div>
          </div>

          {logs.length > 0 && (
            <div className="rounded-xl border border-stone-200 bg-white p-4">
              <h4 className="mb-2 text-xs font-bold text-stone-700">سجل التواصل</h4>
              <div className="space-y-2">
                {logs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-lg border border-stone-100 bg-stone-50 px-3 py-2 text-[11px] text-stone-600"
                  >
                    <div className="flex items-center justify-between font-semibold text-stone-800">
                      <span>
                        {log.channel.toUpperCase()} — {log.recipient ?? "—"} ({log.status})
                      </span>
                      <span className="font-mono text-[10px] text-stone-400">
                        {log.createdAt.slice(0, 16).replace("T", " ")}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-stone-600">{log.messagePreview}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
