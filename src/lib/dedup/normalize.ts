import { parsePhoneNumberFromString } from "libphonenumber-js";

export type PhoneType = "mobile" | "landline" | "unknown";

export interface NormalizedMoroccanPhone {
  readonly e164: string;
  readonly digits: string;
  readonly phoneType: PhoneType;
  readonly isWhatsappLikely: boolean;
  readonly whatsappUrl: string | null;
}

const MOROCCAN_LEGAL_SUFFIX_REGEX =
  /\b(s\.?a\.?r\.?l\.?(?:\s*a\.?u\.?)?|s\.?a\.?|s\.?n\.?c\.?|s\.?t\.?[eé]\.?|ste|ets|etablissement|societe|société|entreprise|group|groupe|sarl)\b/gi;

export function normalizeCompanyName(rawName: string): string {
  const stripped = rawName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(MOROCCAN_LEGAL_SUFFIX_REGEX, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

  return stripped;
}

export function normalizeCitySlug(rawCity: string): string {
  return rawCity
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function normalizeMoroccanPhone(rawPhone: string | null | undefined): NormalizedMoroccanPhone | null {
  if (!rawPhone) {
    return null;
  }

  const cleaned = rawPhone
    .trim()
    .replace(/[^\d+]/g, "")
    .replace(/^00212/, "+212")
    .replace(/^212(?=[567]\d{8}$)/, "+212");

  if (!cleaned) {
    return null;
  }

  const parsed = parsePhoneNumberFromString(cleaned, "MA");
  if (parsed && parsed.isValid() && parsed.country === "MA") {
    const e164 = parsed.number;
    const digits = e164.replace(/^\+/, "");
    const national = parsed.nationalNumber;
    const firstDigit = national.charAt(0);
    const phoneType: PhoneType =
      firstDigit === "6" || firstDigit === "7"
        ? "mobile"
        : firstDigit === "5"
          ? "landline"
          : "unknown";
    const isWhatsappLikely = phoneType === "mobile";

    return {
      e164,
      digits,
      phoneType,
      isWhatsappLikely,
      whatsappUrl: isWhatsappLikely ? `https://wa.me/${digits}` : null
    };
  }

  const fallbackDigits = cleaned.replace(/\D/g, "");
  const match = fallbackDigits.match(/^(?:212|0)?([567]\d{8})$/);
  if (!match || !match[1]) {
    return null;
  }

  const national = match[1];
  const e164 = `+212${national}`;
  const digits = `212${national}`;
  const firstDigit = national.charAt(0);
  const phoneType: PhoneType =
    firstDigit === "6" || firstDigit === "7" ? "mobile" : "landline";
  const isWhatsappLikely = phoneType === "mobile";

  return {
    e164,
    digits,
    phoneType,
    isWhatsappLikely,
    whatsappUrl: isWhatsappLikely ? `https://wa.me/${digits}` : null
  };
}

export function normalizeWebsiteUrl(rawUrl: string | null | undefined): {
  url: string;
  domain: string;
} | null {
  if (!rawUrl) {
    return null;
  }

  const trimmed = rawUrl.trim();
  if (!trimmed || /^(mailto:|tel:|javascript:|#)/i.test(trimmed)) {
    return null;
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }

    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (!hostname || !hostname.includes(".")) {
      return null;
    }

    // Social networks, map aggregators, directories, and app stores are not standalone company websites
    const nonCompanyHosts = [
      "instagram.com",
      "facebook.com",
      "fb.com",
      "m.facebook.com",
      "tiktok.com",
      "twitter.com",
      "x.com",
      "pinterest.com",
      "snapchat.com",
      "wa.me",
      "api.whatsapp.com",
      "linkedin.com",
      "youtube.com",
      "youtu.be",
      "play.google.com",
      "apps.apple.com",
      "google.com",
      "google.ma",
      "google.fr",
      "maps.google.com",
      "goo.gl",
      "maps.app.goo.gl",
      "g.page",
      "sites.google.com",
      "docs.google.com",
      "linktr.ee",
      "bit.ly",
      "tinyurl.com",
      "t.me",
      "goafricaonline.com",
      "annuaire-gratuit.ma",
      "telecontact.ma",
      "edicom.ma",
      "charika.ma",
      "pagesjaunes.ma",
      "kerix.net",
      "dabadoc.com",
      "nabady.ma",
      "booking.com",
      "airbnb.com",
      "tripadvisor.com",
      "tripadvisor.fr",
      "glovoapp.com",
      "jumia.ma",
      "avito.ma"
    ];
    if (nonCompanyHosts.some((host) => hostname === host || hostname.endsWith(`.${host}`))) {
      return null;
    }

    return {
      url: `${parsed.protocol}//${parsed.hostname.toLowerCase()}${parsed.pathname === "/" ? "" : parsed.pathname}`,
      domain: hostname
    };
  } catch {
    return null;
  }
}

export function normalizeSocialUrl(
  rawUrl: string | null | undefined,
  platform: "instagram" | "facebook"
): { url: string; handle: string } | null {
  if (!rawUrl) {
    return null;
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : trimmed.startsWith("@")
      ? `https://${platform}.com/${trimmed.slice(1)}`
      : trimmed.includes(`${platform}.com`)
        ? `https://${trimmed}`
        : `https://${platform}.com/${trimmed}`;

  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase().replace(/^www\.|^m\./, "");

    const expectedHosts =
      platform === "instagram"
        ? ["instagram.com", "instagr.am"]
        : ["facebook.com", "fb.com"];

    if (!expectedHosts.some((h) => host === h || host.endsWith(`.${h}`))) {
      return null;
    }

    const segments = parsed.pathname
      .split("/")
      .map((s) => s.trim())
      .filter(Boolean);

    if (segments.length === 0) {
      return null;
    }

    const first = segments[0]?.toLowerCase() ?? "";
    const ignoredFirst = new Set([
      "p",
      "reel",
      "reels",
      "stories",
      "explore",
      "sharer.php",
      "share.php",
      "share",
      "dialog",
      "tr",
      "watch",
      "groups",
      "events"
    ]);

    if (!first || ignoredFirst.has(first)) {
      return null;
    }

    const handle =
      first === "profile.php"
        ? parsed.searchParams.get("id") ?? ""
        : first.replace(/^@/, "");

    if (!handle) {
      return null;
    }

    const cleanUrl =
      first === "profile.php"
        ? `https://www.facebook.com/profile.php?id=${encodeURIComponent(handle)}`
        : `https://www.${platform}.com/${handle}`;

    return {
      url: cleanUrl,
      handle: handle.toLowerCase()
    };
  } catch {
    return null;
  }
}

export interface DedupeIdentity {
  readonly type: "phone" | "whatsapp" | "domain" | "instagram" | "facebook" | "name_city";
  readonly value: string;
}

export function extractDedupeIdentities(input: {
  name: string;
  citySlug: string;
  phone?: string | null;
  whatsapp?: string | null;
  websiteUrl?: string | null;
  instagramUrl?: string | null;
  facebookUrl?: string | null;
}): {
  primaryKey: string;
  identities: readonly DedupeIdentity[];
  normalizedPhone: NormalizedMoroccanPhone | null;
  normalizedWhatsapp: NormalizedMoroccanPhone | null;
  normalizedWebsite: { url: string; domain: string } | null;
  normalizedInstagram: { url: string; handle: string } | null;
  normalizedFacebook: { url: string; handle: string } | null;
} {
  const normalizedPhone = normalizeMoroccanPhone(input.phone);
  const explicitWhatsapp = normalizeMoroccanPhone(input.whatsapp);
  const normalizedWhatsapp =
    explicitWhatsapp ?? (normalizedPhone?.isWhatsappLikely ? normalizedPhone : null);
  const normalizedWebsite = normalizeWebsiteUrl(input.websiteUrl);
  const normalizedInstagram = normalizeSocialUrl(input.instagramUrl, "instagram");
  const normalizedFacebook = normalizeSocialUrl(input.facebookUrl, "facebook");
  const cleanName = normalizeCompanyName(input.name);
  const cleanCity = normalizeCitySlug(input.citySlug);

  const identities: DedupeIdentity[] = [];

  if (normalizedWhatsapp) {
    identities.push({ type: "whatsapp", value: normalizedWhatsapp.e164 });
  }
  if (normalizedPhone) {
    identities.push({ type: "phone", value: normalizedPhone.e164 });
  }
  if (normalizedWebsite) {
    identities.push({ type: "domain", value: normalizedWebsite.domain });
  }
  if (normalizedInstagram) {
    identities.push({ type: "instagram", value: normalizedInstagram.handle });
  }
  if (normalizedFacebook) {
    identities.push({ type: "facebook", value: normalizedFacebook.handle });
  }
  if (cleanName && cleanCity) {
    identities.push({ type: "name_city", value: `${cleanCity}::${cleanName}` });
  }

  const primaryKey =
    identities[0] ? `${identities[0].type}:${identities[0].value}` : `raw:${cleanCity}::${cleanName}`;

  return {
    primaryKey,
    identities,
    normalizedPhone,
    normalizedWhatsapp,
    normalizedWebsite,
    normalizedInstagram,
    normalizedFacebook
  };
}
