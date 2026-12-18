import type { SiteFeatureSignals } from "@/lib/analyzer/site-auditor";
import type {
  CompetitorBenchmark,
  ServiceOpportunity,
  TechMatch,
  WebsiteStatus
} from "@/lib/types/lead";

const QR_MENU_CATEGORIES = new Set([
  "restaurants",
  "cafes",
  "snacks",
  "hotels",
  "beauty",
  "gaming",
  "nutrition"
]);

const CONFIRMATION_CATEGORIES = new Set([
  "dentists",
  "clinics",
  "veterinary",
  "nutrition",
  "hotels",
  "beauty",
  "car_rental",
  "real_estate",
  "restaurants"
]);

const CLINIC_BOOKING_CATEGORIES = new Set(["dentists", "clinics", "veterinary", "beauty"]);

export function detectServiceOpportunities(input: {
  readonly categorySlug: string;
  readonly categoryName: string;
  readonly websiteStatus: WebsiteStatus;
  readonly techStack: readonly TechMatch[];
  readonly adPixels: readonly string[];
  readonly featureSignals?: SiteFeatureSignals;
}): readonly ServiceOpportunity[] {
  const opportunities: ServiceOpportunity[] = [];
  const signals: SiteFeatureSignals = input.featureSignals ?? {
    hasDigitalMenu: false,
    hasMenuPdfOnly: false,
    hasChatbotOrBooking: false,
    hasCheckoutOrOrders: false
  };

  if (input.websiteStatus === "none") {
    opportunities.push({
      code: "website_build",
      labelAr: "إنشاء موقع سريع للهاتف",
      reasonAr: `لا يتوفر أي موقع إلكتروني لنشاط ${input.categoryName}، مما يضيع طلبات البحث في Google.`,
      priority: "high"
    });
  } else if (input.websiteStatus === "weak" || input.websiteStatus === "unreachable") {
    opportunities.push({
      code: "website_redesign",
      labelAr: "إعادة تطوير وتحديث الموقع",
      reasonAr: "الموقع الحالي بطيء أو غير متوافق مع شاشات الهاتف.",
      priority: "high"
    });
  }

  if (QR_MENU_CATEGORIES.has(input.categorySlug) && !signals.hasDigitalMenu) {
    opportunities.push({
      code: "qr_digital_menu",
      labelAr: "Scan QR + Menu/Catalogue Digital",
      reasonAr: signals.hasMenuPdfOnly
        ? "يعتمد على ملف PDF ثقيل في الهاتف بدل قائمة رقمية تفاعلية بـ QR Code."
        : "غياب قائمة رقمية تفاعلية بـ Scan QR Code لتصفح الأسعار والخدمات بسهولة.",
      priority: "high"
    });
  }

  if (!signals.hasChatbotOrBooking || input.websiteStatus === "none") {
    const isMedicalOrBooking = CLINIC_BOOKING_CATEGORIES.has(input.categorySlug);
    opportunities.push({
      code: "ai_chatbot",
      labelAr: isMedicalOrBooking ? "AI Chatbot + حجز مواعيد 24/7" : "AI Chatbot للواتساب والموقع",
      reasonAr: isMedicalOrBooking
        ? "غياب وكيل ذكي للرد التلقائي وحجز المواعيد على الواتساب والموقع."
        : "غياب Chatbot ذكي يجيب الزبناء تلقائياً على الأسعار والطلبات على مدار الساعة.",
      priority: "high"
    });
  }

  const isEcommerceTech = input.techStack.some((t) => t.category === "ecommerce");
  if (
    CONFIRMATION_CATEGORIES.has(input.categorySlug) ||
    signals.hasCheckoutOrOrders ||
    isEcommerceTech
  ) {
    opportunities.push({
      code: "confirmation_agent",
      labelAr: "نظام Agent de Confirmation",
      reasonAr: isEcommerceTech || signals.hasCheckoutOrOrders
        ? "يحتاج نظام تأكيد طلبيات الدفع عند الاستلام (COD) آلياً وتقليص المرتجعات."
        : "يحتاج نظام تأكيد المواعيد والحجوزات بالواتساب لتقليص غياب الزبناء (No-show).",
      priority:
        CLINIC_BOOKING_CATEGORIES.has(input.categorySlug) || isEcommerceTech
          ? "high"
          : "medium"
    });
  }

  if (input.adPixels.length === 0) {
    opportunities.push({
      code: "paid_ads_tracking",
      labelAr: "إعلانات Meta/Google + تتبع التحويلات",
      reasonAr: "غياب بيكسل الإعلانات وإعادة الاستهداف (Meta/TikTok/Google) لجلب زبناء محليين.",
      priority: "medium"
    });
  }

  return opportunities;
}

export function summarizeMissingToolsAr(opportunities: readonly ServiceOpportunity[]): string {
  if (opportunities.length === 0) {
    return "واجهة رقمية حديثة مربوطة بالحجز والواتساب";
  }
  const top = opportunities.slice(0, 3).map((op) => op.labelAr);
  if (top.length === 1) return top[0] ?? "واجهة رقمية حديثة";
  if (top.length === 2) return `${top[0]} و ${top[1]}`;
  return `${top[0]}، ${top[1]}، و${top[2]}`;
}

export function summarizeExecutivePitchSolutions(input: {
  readonly categorySlug: string;
  readonly websiteStatus: WebsiteStatus;
  readonly opportunities: readonly ServiceOpportunity[];
  readonly lang: "darija" | "french" | "arabic";
}): string {
  const codes = new Set(input.opportunities.map((o) => o.code));

  if (input.lang === "french") {
    if (codes.has("qr_digital_menu")) {
      return "un menu digital via Scan QR Code, un assistant IA WhatsApp et la confirmation automatique des commandes";
    }
    if (CLINIC_BOOKING_CATEGORIES.has(input.categorySlug) || codes.has("confirmation_agent")) {
      return input.websiteStatus === "none"
        ? "un site web professionnel adapté au mobile, un chatbot IA de prise de rendez-vous et un système de confirmation automatique sur WhatsApp"
        : "la modernisation de votre site mobile avec un chatbot IA de rendez-vous et un agent de confirmation WhatsApp";
    }
    return "un site web moderne, un chatbot IA WhatsApp et le suivi automatisé des demandes et publicités";
  }

  if (input.lang === "arabic") {
    if (codes.has("qr_digital_menu")) {
      return "قائمة رقمية عبر Scan QR Code مع مساعد ذكي (Chatbot) وتأكيد تلقائي للطلبيات عبر الواتساب";
    }
    if (CLINIC_BOOKING_CATEGORIES.has(input.categorySlug) || codes.has("confirmation_agent")) {
      return input.websiteStatus === "none"
        ? "موقع احترافي متوافق مع الهاتف مع مساعد ذكي لحجز المواعيد ونظام تأكيد تلقائي عبر الواتساب"
        : "تطوير واجهة الموقع للهاتف وربطه بمساعد ذكي لحجز المواعيد ونظام تأكيد تلقائي عبر الواتساب";
    }
    return "موقع احترافي سريع مع مساعد ذكي على الواتساب ونظام تأكيد ومتابعة الإعلانات";
  }

  // Natural executive Darija
  if (codes.has("qr_digital_menu")) {
    return "قائمة رقمية عبر Scan QR Code مع مساعد ذكي (Chatbot) وتأكيد تلقائي للطلبيات فالواتساب";
  }
  if (CLINIC_BOOKING_CATEGORIES.has(input.categorySlug) || codes.has("confirmation_agent")) {
    return input.websiteStatus === "none"
      ? "موقع احترافي للهاتف مربوط بـ Chatbot ذكي لحجز المواعيد ونظام أوتوماتيكي لتأكيدها على الواتساب"
      : "تحديث الموقع للهاتف وإضافة Chatbot ذكي لحجز المواعيد مع نظام تأكيد تلقائي على الواتساب";
  }
  return "موقع عصري متوافق مع الهاتف مع Chatbot ذكي للواتساب ونظام تأكيد ومتابعة الإعلانات";
}

export function humanizeAuditWeakness(
  rawIssue: string | undefined,
  lang: "darija" | "french" | "arabic" = "darija"
): string {
  if (!rawIssue || rawIssue.trim().length === 0) {
    if (lang === "french") return "l'expérience mobile et la prise de rendez-vous directe";
    if (lang === "arabic") return "تجربة التصفح على الهاتف وسرعة التواصل";
    return "تجربة الزائر فالهاتف وسهولة الحجز عبر الواتساب";
  }

  const lower = rawIssue.toLowerCase();

  if (lower.includes("viewport") || lower.includes("شاشات الهاتف") || lower.includes("overflow")) {
    if (lang === "french") return "l'affichage sur mobile manque de fluidité pour les visiteurs";
    if (lang === "arabic") return "تصفح الموقع على شاشات الهاتف يحتاج إلى تحسين";
    return "تصفح الموقع فالهاتف ما مريّحش للزوار";
  }
  if (lower.includes("بطء") || lower.includes("سرعة") || lower.includes("ttfb") || lower.includes("حجم")) {
    if (lang === "french") return "le temps de chargement sur mobile est un peu lent";
    if (lang === "arabic") return "بطء فتح صفحات الموقع على الهاتف";
    return "فتح الموقع تقيل شوية فالهاتف";
  }
  if (lower.includes("https") || lower.includes("ssl") || lower.includes("الأمان")) {
    if (lang === "french") return "le certificat de sécurité HTTPS nécessite une mise à jour";
    if (lang === "arabic") return "شهادة الأمان HTTPS تحتاج إلى تفعيل أو تجديد";
    return "شهادة الأمان HTTPS محتاجة تحديث باش ما يطلعش تحذير فالمتصفح";
  }
  if (lower.includes("واتساب") || lower.includes("whatsapp")) {
    if (lang === "french") return "absence d'un bouton WhatsApp direct pour réserver ou poser une question";
    if (lang === "arabic") return "غياب زر تواصل أو حجز مباشر عبر الواتساب";
    return "الزائر ما كيلقاش زر مباشر للحجز أو الواتساب";
  }
  if (lower.includes("استمارة") || lower.includes("حجز")) {
    if (lang === "french") return "absence d'un formulaire de prise de rendez-vous rapide";
    if (lang === "arabic") return "غياب استمارة سريعة لحجز المواعيد";
    return "غياب طريقة سريعة لحجز المواعيد أونلاين";
  }

  // Strip nested parenthetical developer jargon safely
  return rawIssue
    .replace(/\([^()]*\)/g, "")
    .replace(/\s+/g, " ")
    .replace(/\.\s*$/, "")
    .trim();
}

export function formatCompetitorFomoSentence(
  benchmark: CompetitorBenchmark | null,
  lang: "darija" | "french" | "arabic" = "darija"
): string {
  if (!benchmark || benchmark.totalPeers < 2) {
    if (lang === "french") {
      return "plusieurs acteurs de votre secteur misent déjà sur l'automatisation digitale";
    }
    if (lang === "arabic") {
      return "العديد من المنافسين في نفس القطاع يستثمرون حالياً في الحضور الرقمي";
    }
    return "عدداً مهماً من المنافسين فنفس المجال والمدينة بداو كيعتمدو على الحضور الرقمي والأتمتة";
  }

  const peersSample =
    benchmark.sampleCompetitors.length > 0
      ? ` مثل ${benchmark.sampleCompetitors.join(" و")}`
      : "";

  if (lang === "french") {
    const sampleFr =
      benchmark.sampleCompetitors.length > 0
        ? ` dont ${benchmark.sampleCompetitors.join(" et ")}`
        : "";
    return `sur ${benchmark.totalPeers} établissements observés dans votre zone, ${benchmark.withWebsitePct}% disposent déjà d'un site web${sampleFr}`;
  }

  if (lang === "arabic") {
    return `${benchmark.withWebsitePct}% من أصل ${benchmark.totalPeers} منافساً في ${benchmark.scopeLabel} يتوفرون بالفعل على موقع إلكتروني`;
  }

  return `${benchmark.withWebsitePct}% من أصل ${benchmark.totalPeers} منافس فـ ${benchmark.scopeLabel} ديجا عندهم موقع إلكتروني${peersSample}`;
}
