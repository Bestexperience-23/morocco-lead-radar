import * as cheerio from "cheerio";
import {
  normalizeMoroccanPhone,
  normalizeSocialUrl,
  type NormalizedMoroccanPhone
} from "@/lib/dedup/normalize";

export interface ExtractedContacts {
  readonly explicitWhatsapp: NormalizedMoroccanPhone | null;
  readonly bestWhatsapp: NormalizedMoroccanPhone | null;
  readonly phones: readonly NormalizedMoroccanPhone[];
  readonly emails: readonly string[];
  readonly instagramUrl: string | null;
  readonly facebookUrl: string | null;
  readonly hasWhatsappWidget: boolean;
}

const WHATSAPP_URL_REGEX =
  /https?:\/\/(?:wa\.me|api\.whatsapp\.com\/send|web\.whatsapp\.com)\/?[^\s"'<>)]+/gi;
const MOROCCAN_PHONE_TEXT_REGEX =
  /(?:(?:\+|00)\s?212|0)\s?[567](?:[\s-]?\d{2}){4}\b|\b0[567]\d{8}\b/g;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

const IGNORED_EMAIL_DOMAINS = new Set([
  "example.com",
  "exemple.ma",
  "exemple.com",
  "sentry.io",
  "wixpress.com",
  "wix.com",
  "schema.org",
  "w3.org",
  "yourdomain.com",
  "domain.com",
  "google.com",
  "google.ma",
  "google.fr",
  "apple.com",
  "microsoft.com",
  "facebook.com",
  "instagram.com",
  "whatsapp.com",
  "dabadoc.com",
  "booking.com",
  "tripadvisor.com",
  "glovoapp.com",
  "avito.ma",
  "jumia.ma",
  "edicom.ma",
  "telecontact.ma",
  "charika.ma",
  "goafricaonline.com",
  "annuaire-gratuit.ma",
  "pagesjaunes.ma"
]);

const IGNORED_EMAIL_LOCALS = new Set([
  "nom",
  "yourname",
  "youremail",
  "test",
  "user",
  "noreply",
  "no-reply",
  "donnees.personnelles"
]);

function extractPhoneFromWhatsappHref(href: string): NormalizedMoroccanPhone | null {
  try {
    if (href.startsWith("whatsapp://")) {
      const fakeUrl = new URL(href.replace("whatsapp://", "https://wa.local/"));
      return normalizeMoroccanPhone(fakeUrl.searchParams.get("phone"));
    }
    const parsed = new URL(href);
    const phoneParam = parsed.searchParams.get("phone");
    if (phoneParam) {
      return normalizeMoroccanPhone(phoneParam);
    }
    const pathDigits = parsed.pathname.replace(/\D/g, "");
    if (pathDigits.length >= 9) {
      return normalizeMoroccanPhone(pathDigits);
    }
    return null;
  } catch {
    return null;
  }
}

export function isBusinessEmail(email: string): boolean {
  const clean = email.trim().toLowerCase();
  const parts = clean.split("@");
  if (parts.length !== 2) return false;
  const local = parts[0] ?? "";
  const domain = parts[1] ?? "";
  if (!local || !domain || !domain.includes(".")) return false;
  if (IGNORED_EMAIL_DOMAINS.has(domain)) return false;
  if (IGNORED_EMAIL_LOCALS.has(local)) return false;
  if (/\.(png|jpg|jpeg|gif|webp|svg|css|js|woff|woff2)$/i.test(clean)) return false;
  if (/^\d+x\d+/.test(local)) return false;
  return true;
}

export function extractContactsFromHtml(html: string): ExtractedContacts {
  const $ = cheerio.load(html);

  let explicitWhatsapp: NormalizedMoroccanPhone | null = null;
  const phoneMap = new Map<string, NormalizedMoroccanPhone>();
  const emailSet = new Set<string>();
  let instagramUrl: string | null = null;
  let facebookUrl: string | null = null;
  let hasWhatsappWidget = false;

  const addPhone = (raw: string | null | undefined) => {
    const norm = normalizeMoroccanPhone(raw);
    if (norm && !phoneMap.has(norm.e164)) {
      phoneMap.set(norm.e164, norm);
    }
  };

  $("a[href]").each((_, el) => {
    const href = $(el).attr("href")?.trim() ?? "";
    if (!href) return;

    const lower = href.toLowerCase();

    if (
      lower.includes("wa.me/") ||
      lower.includes("api.whatsapp.com") ||
      lower.startsWith("whatsapp://")
    ) {
      hasWhatsappWidget = true;
      const parsedWa = extractPhoneFromWhatsappHref(href);
      if (parsedWa) {
        if (!explicitWhatsapp) {
          explicitWhatsapp = parsedWa;
        }
        if (!phoneMap.has(parsedWa.e164)) {
          phoneMap.set(parsedWa.e164, parsedWa);
        }
      }
      return;
    }

    if (lower.startsWith("tel:")) {
      addPhone(href.slice(4));
      return;
    }

    if (lower.startsWith("mailto:")) {
      const email = href.slice(7).split("?")[0]?.trim().toLowerCase();
      if (email && isBusinessEmail(email)) {
        emailSet.add(email);
      }
      return;
    }

    if (!instagramUrl && (lower.includes("instagram.com") || lower.includes("instagr.am"))) {
      const normIg = normalizeSocialUrl(href, "instagram");
      if (normIg) {
        instagramUrl = normIg.url;
      }
    }

    if (!facebookUrl && (lower.includes("facebook.com") || lower.includes("fb.com"))) {
      const normFb = normalizeSocialUrl(href, "facebook");
      if (normFb) {
        facebookUrl = normFb.url;
      }
    }
  });

  // Check JSON-LD sameAs / telephone / email
  $('script[type="application/ld+json"]').each((_, el) => {
    const rawJson = $(el).text();
    if (!rawJson) return;
    try {
      const parsed = JSON.parse(rawJson) as unknown;
      collectFromJsonLd(parsed, {
        onPhone: addPhone,
        onEmail: (email) => {
          const clean = email.trim().toLowerCase();
          if (isBusinessEmail(clean)) emailSet.add(clean);
        },
        onSocial: (url) => {
          if (!instagramUrl) {
            const ig = normalizeSocialUrl(url, "instagram");
            if (ig) instagramUrl = ig.url;
          }
          if (!facebookUrl) {
            const fb = normalizeSocialUrl(url, "facebook");
            if (fb) facebookUrl = fb.url;
          }
        }
      });
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  });

  // Scan raw HTML for inline wa.me links
  const waMatches = html.match(WHATSAPP_URL_REGEX) ?? [];
  for (const waUrl of waMatches) {
    hasWhatsappWidget = true;
    const parsedWa = extractPhoneFromWhatsappHref(waUrl);
    if (parsedWa) {
      if (!explicitWhatsapp) {
        explicitWhatsapp = parsedWa;
      }
      if (!phoneMap.has(parsedWa.e164)) {
        phoneMap.set(parsedWa.e164, parsedWa);
      }
    }
  }

  // Strip non-visible / vector / script nodes before scanning text so SVG coordinates
  // or CSS values never pollute Moroccan phone/email extraction.
  const $textView = cheerio.load(html);
  $textView("script, style, svg, noscript, iframe, template").remove();
  const visibleText = $textView("body").text().replace(/\s+/g, " ");

  const phoneMatches = visibleText.match(MOROCCAN_PHONE_TEXT_REGEX) ?? [];
  for (const rawMatch of phoneMatches) {
    addPhone(rawMatch);
  }

  const emailMatches = visibleText.match(EMAIL_REGEX) ?? [];
  for (const rawEmail of emailMatches) {
    const clean = rawEmail.trim().toLowerCase();
    if (isBusinessEmail(clean)) {
      emailSet.add(clean);
    }
  }

  const phones = Array.from(phoneMap.values());
  const firstMobile = phones.find((p) => p.isWhatsappLikely) ?? null;
  const bestWhatsapp = explicitWhatsapp ?? firstMobile;

  return {
    explicitWhatsapp,
    bestWhatsapp,
    phones,
    emails: Array.from(emailSet),
    instagramUrl,
    facebookUrl,
    hasWhatsappWidget
  };
}

function collectFromJsonLd(
  node: unknown,
  callbacks: {
    onPhone: (phone: string) => void;
    onEmail: (email: string) => void;
    onSocial: (url: string) => void;
  }
): void {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) {
      collectFromJsonLd(item, callbacks);
    }
    return;
  }

  const record = node as Record<string, unknown>;
  if (typeof record.telephone === "string") {
    callbacks.onPhone(record.telephone);
  }
  if (typeof record.email === "string") {
    callbacks.onEmail(record.email);
  }
  if (Array.isArray(record.sameAs)) {
    for (const link of record.sameAs) {
      if (typeof link === "string") callbacks.onSocial(link);
    }
  } else if (typeof record.sameAs === "string") {
    callbacks.onSocial(record.sameAs);
  }

  for (const val of Object.values(record)) {
    if (val && typeof val === "object") {
      collectFromJsonLd(val, callbacks);
    }
  }
}
