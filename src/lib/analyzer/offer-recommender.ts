import type {
  FinancialTier,
  RecommendedOffer,
  ServiceOpportunity,
  WebsiteStatus
} from "@/lib/types/lead";

export function recommendOfferForLead(input: {
  readonly financialTier: FinancialTier;
  readonly websiteStatus: WebsiteStatus;
  readonly adPixels: readonly string[];
  readonly categoryName: string;
  readonly categorySlug?: string;
  readonly opportunities?: readonly ServiceOpportunity[];
}): RecommendedOffer {
  const hasAds = input.adPixels.length > 0;
  const oppCodes = new Set((input.opportunities ?? []).map((o) => o.code));
  const needsQrMenu = oppCodes.has("qr_digital_menu");
  const needsChatbot = oppCodes.has("ai_chatbot");
  const needsConfirmation = oppCodes.has("confirmation_agent");

  if (input.financialTier === "A") {
    const deliverables: string[] = [];
    if (input.websiteStatus === "none") {
      deliverables.push("موقع سريع ومتوافق مع الهاتف + Google Maps SEO");
    } else {
      deliverables.push(
        hasAds
          ? "إعادة تصميم الموقع + صفحات هبوط لحملات الإعلانات"
          : "تطوير سرعة الموقع وتفعيل التتبع والبيكسلات"
      );
    }

    if (needsQrMenu) {
      deliverables.push("نظام Scan QR Code + Menu/Catalogue Digital تفاعلي");
    }
    if (needsChatbot) {
      deliverables.push("وكيل AI Chatbot 24/7 على الواتساب والموقع");
    }
    if (needsConfirmation) {
      deliverables.push("نظام Agent de Confirmation لتأكيد الحجوزات/الطلبيات وتقليص الإلغاء");
    }
    if (!hasAds && !needsQrMenu) {
      deliverables.push("إطلاق حملة إعلانات Meta/Google مستهدفة للحي والمدينة");
    }

    const packageName = needsQrMenu
      ? "باقة QR Menu + AI Chatbot + Growth (VIP)"
      : needsConfirmation
        ? "باقة العيادات/الشركات: موقع + Chatbot + Agent de Confirmation"
        : "باقة النمو الاحترافية (Growth Pro)";

    return {
      budgetSegment: "high",
      packageName,
      priceRangeMad: "6,000 – 14,500 DH",
      deliverables: deliverables.slice(0, 4)
    };
  }

  if (input.financialTier === "B") {
    const deliverables: string[] = [];
    if (needsQrMenu) {
      deliverables.push("تصميم Menu Digital + Scan QR Code احترافي للطاولات/الاستقبال");
    } else if (input.websiteStatus === "none") {
      deliverables.push(`موقع تعريفي حديث لنشاط ${input.categoryName} مربوط بالواتساب`);
    } else {
      deliverables.push("تسريع الموقع وضبط شهادة HTTPS وتوافقه مع الهاتف");
    }

    if (needsChatbot) {
      deliverables.push("ربط AI Chatbot ذكي للرد السريع وحجز المواعيد");
    }
    if (needsConfirmation) {
      deliverables.push("أتمتة رسائل تأكيد الحجوزات / الطلبيات عبر الواتساب");
    }
    if (deliverables.length < 3) {
      deliverables.push("إعداد بيكسلات Meta/Google وحملات محلية مستهدفة");
    }

    const packageName = needsQrMenu
      ? "باقة QR Digital Menu + WhatsApp Bot"
      : "باقة التحول الرقمي والأتمتة (Business Bot)";

    return {
      budgetSegment: "medium",
      packageName,
      priceRangeMad: "3,000 – 5,800 DH",
      deliverables: deliverables.slice(0, 4)
    };
  }

  const starterDeliverables = [
    needsQrMenu
      ? "Menu/Catalogue Digital سريع مع QR Code جاهز للطباعة"
      : "صفحة هبوط سريعة (Landing Page) مخصصة للهاتف",
    needsChatbot
      ? "ربط ردود واتساب ذكية + أزرار حجز سريعة"
      : "ربط مباشر بالواتساب ومنيو/خدمات واضحة",
    "ضبط بطاقة النشاط في Google Maps وتحضير أول إعلان محلي"
  ];

  return {
    budgetSegment: "low",
    packageName: needsQrMenu
      ? "باقة QR Menu + WhatsApp Starter"
      : "الباقة الاقتصادية السريعة (Starter)",
    priceRangeMad: "1,400 – 2,600 DH",
    deliverables: starterDeliverables
  };
}
