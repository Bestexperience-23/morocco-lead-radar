import * as cheerio from "cheerio";
import { normalizeMoroccanPhone, normalizeSocialUrl } from "@/lib/dedup/normalize";
import { isBusinessEmail } from "@/lib/extractors/contacts";
import { resilientFetch } from "@/lib/scraper/http-client";

const HIGH_SIGNAL_URL_REGEX =
  /(?:contact|contactez|equipe|team|medecin|docteur|tarif|prix|menu|carte|services|a-propos|about|rdv|rendez-vous|mentions)/i;

export interface StructuredSchemaData {
  readonly openingHours: string | null;
  readonly priceRange: string | null;
  readonly email: string | null;
  readonly phoneRaw: string | null;
  readonly instagramUrl: string | null;
  readonly facebookUrl: string | null;
  readonly ownerName: string | null;
}

function formatOpeningHours(raw: unknown): string | null {
  if (!raw) return null;
  if (typeof raw === "string") {
    const clean = raw.replace(/\s+/g, " ").trim();
    return clean ? clean.slice(0, 120) : null;
  }
  if (Array.isArray(raw)) {
    const parts: string[] = [];
    for (const item of raw) {
      if (typeof item === "string") {
        parts.push(item.trim());
      } else if (item && typeof item === "object") {
        const spec = item as Record<string, unknown>;
        const days = Array.isArray(spec.dayOfWeek)
          ? spec.dayOfWeek.map((d) => String(d).replace(/.*\//, "")).join(", ")
          : typeof spec.dayOfWeek === "string"
            ? spec.dayOfWeek.replace(/.*\//, "")
            : "";
        const opens = typeof spec.opens === "string" ? spec.opens : "";
        const closes = typeof spec.closes === "string" ? spec.closes : "";
        if (days || opens || closes) {
          parts.push(`${days} ${opens}-${closes}`.trim());
        }
      }
      if (parts.length >= 3) break;
    }
    const joined = parts.filter(Boolean).join(" | ");
    return joined ? joined.slice(0, 120) : null;
  }
  return null;
}

export function extractStructuredBusinessSchema(html: string): StructuredSchemaData {
  const $ = cheerio.load(html);
  let openingHours: string | null = null;
  let priceRange: string | null = null;
  let email: string | null = null;
  let phoneRaw: string | null = null;
  let instagramUrl: string | null = null;
  let facebookUrl: string | null = null;
  let ownerName: string | null = null;

  const scripts = $('script[type="application/ld+json"]')
    .map((_, el) => $(el).text())
    .get();

  for (const rawJson of scripts) {
    try {
      const parsed = JSON.parse(rawJson) as unknown;
      const queue: unknown[] = Array.isArray(parsed) ? [...parsed] : [parsed];

      while (queue.length > 0) {
        const node = queue.shift();
        if (!node || typeof node !== "object") continue;
        const obj = node as Record<string, unknown>;

        if (Array.isArray(obj["@graph"])) {
          queue.push(...(obj["@graph"] as unknown[]));
        }

        if (!openingHours) {
          openingHours =
            formatOpeningHours(obj.openingHours) ??
            formatOpeningHours(obj.openingHoursSpecification);
        }

        if (!priceRange && typeof obj.priceRange === "string") {
          const pr = obj.priceRange.replace(/\s+/g, " ").trim();
          if (pr && pr.length <= 40) priceRange = pr;
        }

        if (!email && typeof obj.email === "string") {
          const cleaned = obj.email.replace(/^mailto:/i, "").trim().toLowerCase();
          if (isBusinessEmail(cleaned)) email = cleaned;
        }

        if (!phoneRaw && typeof obj.telephone === "string") {
          const norm = normalizeMoroccanPhone(obj.telephone);
          if (norm) phoneRaw = norm.e164;
        }

        if (Array.isArray(obj.sameAs)) {
          for (const link of obj.sameAs) {
            if (typeof link !== "string") continue;
            if (!instagramUrl && link.toLowerCase().includes("instagram.com")) {
              instagramUrl = normalizeSocialUrl(link, "instagram")?.url ?? null;
            }
            if (!facebookUrl && (link.toLowerCase().includes("facebook.com") || link.toLowerCase().includes("fb.com"))) {
              facebookUrl = normalizeSocialUrl(link, "facebook")?.url ?? null;
            }
          }
        }

        const typeStr = String(obj["@type"] ?? "").toLowerCase();
        if (
          !ownerName &&
          (typeStr.includes("person") || typeStr.includes("physician")) &&
          typeof obj.name === "string"
        ) {
          const nameClean = obj.name.replace(/\s+/g, " ").trim();
          if (nameClean.length >= 4 && nameClean.length <= 48 && !/\d/.test(nameClean)) {
            ownerName = nameClean;
          }
        }

        for (const key of ["founder", "founders", "author", "employee", "member"]) {
          const child = obj[key];
          if (Array.isArray(child)) queue.push(...child);
          else if (child && typeof child === "object") queue.push(child);
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }

  return {
    openingHours,
    priceRange,
    email,
    phoneRaw,
    instagramUrl,
    facebookUrl,
    ownerName
  };
}

function extractLocUrls(xml: string, expectedHost: string): string[] {
  const urls: string[] = [];
  const matches = xml.matchAll(/<loc>\s*(https?:\/\/[^<\s]+)\s*<\/loc>/gi);
  for (const m of matches) {
    const loc = m[1]?.trim();
    if (!loc) continue;
    try {
      const host = new URL(loc).hostname.toLowerCase().replace(/^www\./, "");
      if (host === expectedHost) {
        urls.push(loc);
      }
    } catch {
      // Skip invalid URL
    }
    if (urls.length >= 120) break;
  }
  return urls;
}

export async function discoverHighSignalPagesFromSitemap(
  baseUrl: string
): Promise<readonly string[]> {
  let origin: string;
  let expectedHost: string;
  try {
    const parsed = new URL(baseUrl);
    origin = parsed.origin;
    expectedHost = parsed.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return [];
  }

  const sitemapUrl = `${origin}/sitemap.xml`;
  const res = await resilientFetch(sitemapUrl, {
    enforceRobots: true,
    acceptNonHtml: true,
    timeoutMs: 6500,
    minDelayMs: 350,
    maxRetries: 0
  });

  if (!res.ok || !res.body.includes("<loc>")) {
    return [];
  }

  let candidateUrls = extractLocUrls(res.body, expectedHost);

  // Follow at most 1 child page sitemap if sitemapindex
  if (res.body.includes("<sitemapindex")) {
    const childSitemap =
      candidateUrls.find((u) => /(?:page|local|info|post|sitemap)/i.test(u)) ??
      candidateUrls[0];
    if (childSitemap) {
      const childRes = await resilientFetch(childSitemap, {
        enforceRobots: true,
        acceptNonHtml: true,
        timeoutMs: 6000,
        minDelayMs: 350,
        maxRetries: 0
      });
      if (childRes.ok && childRes.body.includes("<loc>")) {
        candidateUrls = extractLocUrls(childRes.body, expectedHost);
      }
    }
  }

  const selected = new Set<string>();
  for (const url of candidateUrls) {
    if (HIGH_SIGNAL_URL_REGEX.test(url) && url !== baseUrl && !url.endsWith(".xml")) {
      selected.add(url);
    }
    if (selected.size >= 3) break;
  }

  return Array.from(selected);
}
