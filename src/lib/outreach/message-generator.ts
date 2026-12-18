import "server-only";
import {
  formatCompetitorFomoSentence,
  humanizeAuditWeakness,
  summarizeExecutivePitchSolutions
} from "@/lib/analyzer/opportunity-detector";
import { getAppEnv } from "@/lib/config/env";
import { injectAntiBanVariation, polishOutreachMessage } from "@/lib/outreach/spintax";
import type { LeadRecord } from "@/lib/types/lead";

export type OutreachLanguage = "darija" | "french" | "arabic";
export type FollowUpStep = 1 | 2 | 3;

function buildSalutation(lead: LeadRecord, lang: OutreachLanguage): string {
  if (lead.ownerName) {
    return lead.ownerName;
  }
  const isMedical =
    lead.categorySlug === "dentists" ||
    lead.categorySlug === "clinics" ||
    lead.categorySlug === "veterinary";

  if (lang === "french") {
    return isMedical ? `Docteur (${lead.name})` : `l'équipe ${lead.name}`;
  }
  if (isMedical) {
    return `دكتور، فريق ${lead.name}`;
  }
  return `فريق ${lead.name}`;
}

function getDomainHighlight(
  lead: LeadRecord,
  lang: OutreachLanguage
): string | null {
  const di = lead.domainIntel;
  if (!di) return null;

  if (di.expiringSoon && di.daysUntilExpiry !== null) {
    if (lang === "french") {
      return di.daysUntilExpiry <= 0
        ? `Votre nom de domaine (${lead.domain ?? ""}) vient d'expirer et nécessite un renouvellement rapide.`
        : `Votre domaine (${lead.domain ?? ""}) arrive à expiration dans ${di.daysUntilExpiry} jours.`;
    }
    if (lang === "arabic") {
      return di.daysUntilExpiry <= 0
        ? `اسم النطاق (${lead.domain ?? ""}) قد انتهت صلاحيته ويحتاج إلى تجديد فوري.`
        : `اسم النطاق (${lead.domain ?? ""}) سينتهي خلال ${di.daysUntilExpiry} يوماً.`;
    }
    return di.daysUntilExpiry <= 0
      ? `لاحظنا أن الدومين (${lead.domain ?? ""}) وصل لتاريخ الانتهاء وكيحتاج تجديد عاجل.`
      : `ملاحظة مفيدة: الدومين (${lead.domain ?? ""}) بقات ليه ${di.daysUntilExpiry} يوم للتجديد.`;
  }

  if (di.isAbandonedSite && di.copyrightYear) {
    if (lang === "french") {
      return `Votre site (${lead.domain ?? ""}) semble ne pas avoir reçu de mise à jour majeure depuis ${di.copyrightYear}.`;
    }
    if (lang === "arabic") {
      return `يبدو أن واجهة الموقع (${lead.domain ?? ""}) لم تتلقَ تحديثاً تقنياً منذ ${di.copyrightYear}.`;
    }
    return `الموقع (${lead.domain ?? ""}) باقي بواجهة قديمة من ${di.copyrightYear} ومحتاج تجديد عصري للهاتف.`;
  }

  if (di.ageBucket === "veteran" && di.createdAt) {
    const startYear = new Date(di.createdAt).getFullYear();
    if (lang === "french") {
      return `Votre domaine actif depuis ${startYear} représente un vrai capital de confiance à valoriser.`;
    }
    if (lang === "arabic") {
      return `النطاق يعمل منذ سنة ${startYear}، وتحديث تجربة الموقع سيعزز الاستفادة من هذه الأقدمية.`;
    }
    return `اسم النطاق ديالكم مستقر من سنة ${startYear}، وتحديث واجهته غادي يضاعف التحويلات من زوار Google.`;
  }

  if (di.ageBucket === "new") {
    if (lang === "french") {
      return `Votre domaine étant récent, c'est le moment idéal pour structurer l'acquisition de clients.`;
    }
    if (lang === "arabic") {
      return `بما أن الموقع حديث الإطلاق، فهذه أنسب مرحلة لتعزيز حضوره وجلب الحجوزات.`;
    }
    return `بما أن الدومين مازال جديد، هادي أنسب مرحلة باش نقادو فيه مسار الحجز المباشر عبر الواتساب.`;
  }

  return null;
}

function buildFallbackOutreachMessage(
  lead: LeadRecord,
  lang: OutreachLanguage,
  followUpStep: FollowUpStep
): string {
  const salutation = buildSalutation(lead, lang);
  const weaknesses =
    lead.aiAnalysis?.weaknesses ?? lead.auditReport?.detectedIssues ?? [];
  const cleanIssue = humanizeAuditWeakness(weaknesses[0], lang);
  const domainHook = getDomainHighlight(lead, lang);
  const fomoHook = formatCompetitorFomoSentence(lead.competitorBenchmark, lang);
  const executiveBundle = summarizeExecutivePitchSolutions({
    categorySlug: lead.categorySlug,
    websiteStatus: lead.websiteStatus,
    opportunities: lead.serviceOpportunities,
    lang
  });
  const cityLabel = lead.neighborhood ? `${lead.neighborhood} - ${lead.cityName}` : lead.cityName;

  if (followUpStep === 2) {
    if (lang === "french") {
      return `Bonjour ${salutation},\n\nJe me permets une brève relance concernant ${lead.name} à ${cityLabel}. J'ai préparé une maquette interactive gratuite intégrant ${executiveBundle}.\n\nSouhaitez-vous que je vous envoie le lien de prévisualisation ?`;
    }
    if (lang === "arabic") {
      return `السلام عليكم ${salutation}،\n\nمتابعة موجزة بخصوص ${lead.name} في ${cityLabel}. جهزنا لكم نموذجاً تفاعلياً أولياً يضم ${executiveBundle}.\n\nهل يناسبكم إرسال رابط المعاينة؟`;
    }
    return `{السلام عليكم|تحية طيبة} ${salutation}،\n\nمتابعة خفيفة بخصوص ${lead.name} فـ ${cityLabel}. كنا حضرنا ليكم ديمو تفاعلي سريع فيه ${executiveBundle}.\n\nواش نقدر نصيفط ليكم الرابط تشوفوه فـ أقل من دقيقة؟`;
  }

  if (followUpStep === 3) {
    if (lang === "french") {
      return `Bonjour ${salutation},\n\nDernier message de suivi de ma part pour ne pas vous importuner. Si vous souhaitez prochainement mettre en place ${executiveBundle} pour ${lead.name}, je reste à votre entière disposition.\n\nExcellente continuation.`;
    }
    if (lang === "arabic") {
      return `السلام عليكم ${salutation}،\n\nرسالة أخيرة لعدم الإزعاج. إذا قررتم مستقبلاً تطوير ${lead.name} عبر ${executiveBundle}، يسعدني دائماً مشاركة التقرير والنموذج معكم في أي وقت.`;
    }
    return `{السلام عليكم|تحية طيبة} ${salutation}،\n\nآخر تذكير خفيف باش ما نزعجكمش. إلا بغيتو مستقبلاً تطورو ${lead.name} عبر ${executiveBundle}، راه النموذج التفاعلي ديالكم واجد عندنا فأي وقت.`;
  }

  if (lang === "french") {
    if (lead.websiteStatus === "none") {
      return `Bonjour ${salutation},\n\nEn analysant votre secteur à ${cityLabel}, nous avons noté que ${fomoHook}. Pour ${lead.name}, nous pouvons déployer ${executiveBundle}.\n\nSouhaitez-vous découvrir gratuitement le prototype personnalisé que nous avons préparé pour vous ?`;
    }
    return `Bonjour ${salutation},\n\nLors d'un audit rapide de ${lead.domain ?? lead.name} à ${cityLabel}, nous avons relevé que ${cleanIssue}.${domainHook ? ` ${domainHook}` : ""}\n\nNous pouvons vous aider avec ${executiveBundle}. Puis-je vous partager le rapport complet et un aperçu interactif ?`;
  }

  if (lang === "arabic") {
    if (lead.websiteStatus === "none") {
      return `السلام عليكم ${salutation}،\n\nخلال رصدنا للقطاع في ${cityLabel}، تبيّن أن ${fomoHook}، في حين لم نجد موقعاً مخصصاً لـ ${lead.name}. نساعدكم في توفير ${executiveBundle}.\n\nهل يناسبكم الاطلاع على النموذج التفاعلي والتقرير المختصر مجاناً؟`;
    }
    return `السلام عليكم ${salutation}،\n\nأثناء المراجعة التقنية لموقع ${lead.domain ?? lead.name} في ${cityLabel}، لاحظنا أن ${cleanIssue}.${domainHook ? ` ${domainHook}` : ""}\n\nيمكننا تطوير هذا الجانب عبر ${executiveBundle}. هل ترغبون في استلام التقرير المختصر ورابط المعاينة؟`;
  }

  // Polished, concise Moroccan Darija B2B copy (zero repetition, zero dev jargon)
  if (lead.websiteStatus === "none") {
    return `{السلام عليكم|تحية طيبة} ${salutation}.\n\nلاحظت فالمجال ديالكم بـ ${cityLabel} أن ${fomoHook}، وبما أن ${lead.name} مازال ما عندوش واجهة رقمية خاصة، نقدروا نجهزو ليكم ${executiveBundle}.\n\nصاوبت ليكم نموذج تفاعلي مبدئي باسم المشروع تشوفوه فالهاتف، واش نصيفطو ليكم؟`;
  }

  return `{السلام عليكم|تحية طيبة} ${salutation}.\n\nفالفحص التقني السريع لموقع ${lead.domain ?? lead.name} بـ ${cityLabel}، بان ليا أن ${cleanIssue}.${domainHook ? ` ${domainHook}` : ""}\n\nنقدرو نحلو هاد النقطة عبر ${executiveBundle}. واش نشارك معاكم التقرير المختصر ونموذج تفاعلي تشوفوه مجاناً؟`;
}

export async function generatePersonalizedOutreachMessage(
  lead: LeadRecord,
  language: OutreachLanguage = "darija",
  options?: { readonly followUpStep?: FollowUpStep; readonly variationSeed?: number }
): Promise<{ message: string; provider: "gemini" | "openai" | "rule_based" }> {
  const env = getAppEnv();
  const step = options?.followUpStep ?? 1;
  const fallbackRaw = buildFallbackOutreachMessage(lead, language, step);
  const salt = options?.variationSeed ?? Math.floor(Date.now() / 60000);
  const fallback = injectAntiBanVariation(fallbackRaw, lead.id, language, salt);

  if (env.activeAiProvider === "rule_based") {
    return { message: fallback, provider: "rule_based" };
  }

  const langLabel =
    language === "darija"
      ? "Polished executive Moroccan Darija in Arabic script (calm, respectful, no slang overload)"
      : language === "french"
        ? "Executive Moroccan B2B French (vouvoiement)"
        : "Polished Modern Standard Arabic";

  const weaknesses = (
    lead.aiAnalysis?.weaknesses ??
    lead.auditReport?.detectedIssues ??
    []
  ).slice(0, 2);
  const cleanIssue = humanizeAuditWeakness(weaknesses[0], language);
  const executiveBundle = summarizeExecutivePitchSolutions({
    categorySlug: lead.categorySlug,
    websiteStatus: lead.websiteStatus,
    opportunities: lead.serviceOpportunities,
    lang: language
  });
  const fomoFact = formatCompetitorFomoSentence(lead.competitorBenchmark, language);

  const di = lead.domainIntel;
  const domainContext = di
    ? `Domain age: ${di.ageYears ?? "unknown"} years (${di.ageBucket}), createdAt: ${di.createdAt?.slice(0, 10) ?? "unknown"}, daysUntilExpiry: ${di.daysUntilExpiry ?? "unknown"}, isAbandonedSite: ${di.isAbandonedSite}`
    : "No domain intelligence";

  const stepInstruction =
    step === 1
      ? "Initial warm executive outreach offering a free personalized interactive demo or 1-page audit."
      : step === 2
        ? "Polite 3-day follow-up reminding them that their custom interactive demo is ready."
        : "Courteous final closing note without pressure.";

  const prompt = `Write a concise, executive-grade B2B outreach message (strictly 55 to 85 words, 3 short paragraphs) in ${langLabel}.
Outreach Step: #${step} (${stepInstruction})
Target business:
- Business Name: ${lead.name}
- Decision Maker: ${lead.ownerName ?? "unknown"}
- Location: ${lead.neighborhood ? `${lead.neighborhood}, ` : ""}${lead.cityName}, Morocco
- Category: ${lead.categoryName}
- Website: ${lead.websiteStatus} (${lead.domain ?? "no standalone website"})
- ${domainContext}
- Competitor Context: ${fomoFact}
- Tailored Agency Solution: ${executiveBundle}
- Business Pain Point: ${lead.websiteStatus === "none" ? "No dedicated web booking/automation presence yet" : cleanIssue}

Strict Quality Rules:
- NEVER repeat any phrase, greeting, or word like "تبارك الله" twice. Write calmly and professionally.
- NEVER use developer jargon (no "viewport", "TTFB", "HTML", "meta", "H1", "MX").
- NEVER stack plus signs (+) or nested parentheses ((...)).
- Only mention factual info above; output ONLY the ready-to-send message text.`;

  try {
    if (env.activeAiProvider === "gemini" && env.GEMINI_API_KEY) {
      const { GoogleGenAI } = await import("@google/genai");
      const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model: env.GEMINI_MODEL,
        contents: prompt,
        config: { temperature: 0.45 }
      });
      const text = response.text?.trim();
      if (text && text.length > 20) {
        return {
          message: polishOutreachMessage(
            injectAntiBanVariation(text, lead.id, language, salt)
          ),
          provider: "gemini"
        };
      }
    }

    if (env.activeAiProvider === "openai" && (env.OPENAI_API_KEY || env.OPENAI_BASE_URL)) {
      const { default: OpenAI } = await import("openai");
      const client = new OpenAI({
        apiKey: env.OPENAI_API_KEY || "ollama",
        baseURL: env.OPENAI_BASE_URL || undefined
      });
      const completion = await client.chat.completions.create({
        model: env.OPENAI_MODEL,
        temperature: 0.45,
        messages: [{ role: "user", content: prompt }]
      });
      const text = completion.choices[0]?.message?.content?.trim();
      if (text && text.length > 20) {
        return {
          message: polishOutreachMessage(
            injectAntiBanVariation(text, lead.id, language, salt)
          ),
          provider: "openai"
        };
      }
    }
  } catch {
    return { message: fallback, provider: "rule_based" };
  }

  return { message: fallback, provider: "rule_based" };
}
