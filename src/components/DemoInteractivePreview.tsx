"use client";

import { useState } from "react";
import {
  Bot,
  CalendarCheck,
  CheckCircle2,
  MapPin,
  MessageCircle,
  QrCode,
  Send,
  Smartphone,
  Sparkles,
  Star
} from "lucide-react";

interface DemoItem {
  readonly title: string;
  readonly priceMad: string;
  readonly desc: string;
  readonly tag: string;
}

interface ChatMessage {
  readonly role: "bot" | "user";
  readonly text: string;
}

interface DemoInteractivePreviewProps {
  readonly businessName: string;
  readonly ownerName: string | null;
  readonly cityName: string;
  readonly neighborhood: string | null;
  readonly categorySlug: string;
  readonly categoryName: string;
  readonly phoneDisplay: string | null;
  readonly whatsappUrl: string | null;
}

function getDemoCatalogForCategory(categorySlug: string): {
  readonly badge: string;
  readonly items: readonly DemoItem[];
  readonly quickPrompts: readonly string[];
} {
  if (categorySlug === "restaurants" || categorySlug === "cafes" || categorySlug === "snacks") {
    return {
      badge: "Scan QR & Menu Digital التفاعلي",
      items: [
        {
          title: "طبق الشيف الخاص + مشروب طازج",
          priceMad: "75 DH",
          desc: "طلب فوري من الطاولة أو التوصيل مع تعديل الإضافات",
          tag: "الأكثر طلباً"
        },
        {
          title: "قائمة الفطور / الغداء السريع",
          priceMad: "55 DH",
          desc: "متوفر يومياً مع تأكيد أوتوماتيكي عبر الواتساب",
          tag: "عرض اليوم"
        },
        {
          title: "توصيل سريع داخل الحي (COD)",
          priceMad: "مجاني",
          desc: "تأكيد الطلبية في 10 ثواني عبر Agent de Confirmation",
          tag: "سريع"
        }
      ],
      quickPrompts: ["شحال التوصيل فـ الحي؟", "بغيت نحجز طاولة لـ 4 أشخاص", "أرسل المنيو فالواتساب"]
    };
  }

  if (categorySlug === "dentists" || categorySlug === "clinics" || categorySlug === "veterinary") {
    return {
      badge: "حجز المواعيد + Agent de Confirmation 24/7",
      items: [
        {
          title: "استشارة وفحص شامل (Consultation)",
          priceMad: "250 - 350 DH",
          desc: "حجز الموعد أونلاين مع تذكير تلقائي قبل 24 ساعة عبر الواتساب",
          tag: "حجز فوري"
        },
        {
          title: "العلاجات المتخصصة والمتابعة",
          priceMad: "حسب التشخيص",
          desc: "إجابة فورية عبر AI Chatbot على الأسئلة المتكررة والموقع",
          tag: "متوفر"
        },
        {
          title: "حالة مستعجلة / تواصل سريع",
          priceMad: "رد فوري",
          desc: "تأكيد التوفر والموعد خلال دقيقة مع تحويل مباشر للواتساب",
          tag: "أولوية"
        }
      ],
      quickPrompts: ["واش كاين موعد غدا الصباح؟", "شحال ثمن الاستشارة؟", "فين جا العنوان بالضبط؟"]
    };
  }

  return {
    badge: "Catalogue Digital + AI Chatbot & Confirmation",
    items: [
      {
        title: "الخدمة الأساسية المميزة",
        priceMad: "باقة مخصصة",
        desc: "عرض تفاصيل الخدمة مع طلب سريع وتأكيد أوتوماتيكي",
        tag: "مميز"
      },
      {
        title: "حجز موعد / طلب عرض ثمن (Devis)",
        priceMad: "مجاني",
        desc: "تأكيد الطلب عبر وكيل التأكيد الذكي بدون انتظار",
        tag: "فوري"
      },
      {
        title: "استفسار مباشر عبر AI Assistant",
        priceMad: "24/7",
        desc: "إجابة بالدارجة والفرنسية مع تحويل مباشر للواتساب",
        tag: "تفاعلي"
      }
    ],
    quickPrompts: ["بغيت نعرف الأثمنة", "بغيت نحجز موعد هاد السيمانة", "أكد ليا الطلب ديالي"]
  };
}

export function DemoInteractivePreview({
  businessName,
  ownerName,
  cityName,
  neighborhood,
  categorySlug,
  categoryName,
  phoneDisplay,
  whatsappUrl
}: DemoInteractivePreviewProps) {
  const catalog = getDemoCatalogForCategory(categorySlug);
  const [selectedItemTitle, setSelectedItemTitle] = useState<string>(catalog.items[0]?.title ?? "");
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [confirmedState, setConfirmedState] = useState<string | null>(null);
  const [chatHistory, setChatHistory] = useState<readonly ChatMessage[]>([
    {
      role: "bot",
      text: `مرحبا بكم عند ${businessName}! أنا المساعد الذكي ديالكم 24/7. باش نقدر نعاونكم اليوم؟`
    }
  ]);

  const handleQuickPrompt = (promptText: string) => {
    const locationLine = neighborhood ? `في حي ${neighborhood} - ${cityName}` : `في ${cityName}`;
    const botReply = promptText.includes("ثمن") || promptText.includes("الأثمنة") || promptText.includes("شحال")
      ? `الأثمنة عندنا شفافة ومحددة فـ القائمة الرقمية الفوق. نقدر نسجل ليكم طلب ولا موعد دابا فـ 10 ثواني!`
      : promptText.includes("موعد") || promptText.includes("حجز")
        ? `نعم متوفر! تقدر تختار الوقت المناسب فـ استمارة التأكيد لتحت وغادي يوصلك ميساج تأكيد فوري فالواتساب.`
        : `حنا موجودين ${locationLine}. وكيل التأكيد الذكي جاهز يثبت طلبكم الآن!`;

    setChatHistory((prev) => [
      ...prev,
      { role: "user", text: promptText },
      { role: "bot", text: botReply }
    ]);
  };

  const handleConfirmBooking = (e: React.FormEvent) => {
    e.preventDefault();
    const who = clientName.trim() || "الزبون الكريم";
    setConfirmedState(
      `تم تأكيد طلب (${selectedItemTitle}) باسم ${who} عبر نظام Agent de Confirmation + إرسال تذكير واتساب أوتوماتيكي!`
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Hero Card Inside Mockup */}
      <section className="overflow-hidden rounded-3xl border border-[#e4e2da] bg-white shadow-sm">
        <div className="bg-[#0f5132] px-6 py-7 text-white sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5" />
              {catalog.badge}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-bold tabular-nums">
              <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
              4.9 · خدمة موثوقة
            </span>
          </div>

          <h1 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">{businessName}</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-emerald-100 sm:text-sm">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-4 w-4" />
              {cityName}
              {neighborhood ? ` — ${neighborhood}` : ""}
            </span>
            <span>· {categoryName}</span>
            {ownerName && <span>· بإشراف {ownerName}</span>}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            {whatsappUrl ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#0f5132] shadow-sm hover:bg-emerald-50"
              >
                <MessageCircle className="h-4 w-4" />
                تواصل مباشر بالواتساب {phoneDisplay ? `(${phoneDisplay})` : ""}
              </a>
            ) : (
              <span className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#0f5132]">
                <Smartphone className="h-4 w-4" />
                حجز وتواصل سريع 24/7
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 px-3.5 py-2 text-xs font-semibold text-white">
              <QrCode className="h-4 w-4" />
              جاهز لـ Scan QR Code على الهاتف
            </span>
          </div>
        </div>

        {/* Interactive Split: Digital Menu/Services + AI Chatbot & Confirmation */}
        <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-12">
          {/* Left: Digital Menu / Services Catalogue */}
          <div className="space-y-3 lg:col-span-6">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold text-[#161816]">
                <QrCode className="h-4 w-4 text-[#0f5132]" />
                القائمة الرقمية السريعة (Scan QR Preview)
              </h2>
              <span className="text-[11px] font-medium text-[#585b56]">اضغط للاختيار</span>
            </div>

            <div className="space-y-2.5">
              {catalog.items.map((item) => {
                const active = selectedItemTitle === item.title;
                return (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => setSelectedItemTitle(item.title)}
                    className={`w-full rounded-2xl border p-3.5 text-right transition-all ${
                      active
                        ? "border-[#0f5132] bg-emerald-50/70 ring-1 ring-[#0f5132]"
                        : "border-[#e4e2da] bg-[#f6f5f1]/60 hover:bg-[#f6f5f1]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#161816]">{item.title}</span>
                      <span className="rounded-lg bg-[#0f5132] px-2 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums" dir="ltr">
                        {item.priceMad}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#585b56]">{item.desc}</p>
                  </button>
                );
              })}
            </div>

            {/* Instant Confirmation Agent Form */}
            <form
              onSubmit={handleConfirmBooking}
              className="mt-4 space-y-2.5 rounded-2xl border border-[#e4e2da] bg-[#f6f5f1]/70 p-4"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[#161816]">
                <CalendarCheck className="h-4 w-4 text-[#0f5132]" />
                تجربة نظام Agent de Confirmation الآلي
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="الاسم الكامل للزبون"
                  className="h-9 rounded-xl border border-[#e4e2da] bg-white px-3 text-xs text-[#161816]"
                />
                <input
                  type="tel"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="رقم الواتساب (06...)"
                  className="h-9 rounded-xl border border-[#e4e2da] bg-white px-3 text-xs text-[#161816]"
                />
              </div>
              <button
                type="submit"
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[#0f5132] text-xs font-bold text-white hover:bg-[#0a3b24]"
              >
                <CheckCircle2 className="h-4 w-4" />
                تثبيت وتأكيد الطلب / الموعد أوتوماتيكياً
              </button>
              {confirmedState && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-[11px] font-semibold text-emerald-950">
                  ✓ {confirmedState}
                </div>
              )}
            </form>
          </div>

          {/* Right: Live AI Chatbot Demo */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#e4e2da] bg-[#f6f5f1]/60 p-4 lg:col-span-6">
            <div>
              <div className="flex items-center justify-between border-b border-[#e4e2da] pb-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0f5132] text-white">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#161816]">
                      AI Agent Chatbot ({businessName})
                    </div>
                    <div className="text-[10px] text-emerald-700 font-semibold">
                      ● متصل 24/7 بالدارجة والفرنسية
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-3 max-h-[260px] space-y-2.5 overflow-y-auto pl-1">
                {chatHistory.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                        msg.role === "user"
                          ? "bg-[#0f5132] text-white"
                          : "border border-[#e4e2da] bg-white text-[#161816]"
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 space-y-2 border-t border-[#e4e2da] pt-3">
              <div className="text-[11px] font-semibold text-[#585b56]">
                جرب تسوّل البوت الذكي بنقرة واحدة:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {catalog.quickPrompts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleQuickPrompt(q)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#e4e2da] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#161816] hover:border-[#0f5132] hover:bg-emerald-50"
                  >
                    <Send className="h-3 w-3 text-[#0f5132]" />
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
