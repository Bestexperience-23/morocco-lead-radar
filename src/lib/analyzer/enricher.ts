import "server-only";
import * as cheerio from "cheerio";
import { z } from "zod";
import { searchDuckDuckGoPublicWeb } from "@/lib/connectors/morocco-platforms";
import {
  normalizeCompanyName,
  normalizeMoroccanPhone,
  normalizeSocialUrl,
  normalizeWebsiteUrl
} from "@/lib/dedup/normalize";
import { extractContactsFromHtml } from "@/lib/extractors/contacts";
import { extractDecisionMakerName } from "@/lib/extractors/owner-extractor";
import { resilientFetch } from "@/lib/scraper/http-client";

export interface EnrichmentResult {
  readonly ownerName: string | null;
  readonly websiteUrl: string | null;
  readonly whatsappRaw: string | null;
  readonly phoneRaw: string | null;
  readonly email: string | null;
  readonly instagramUrl: string | null;
  readonly facebookUrl: string | null;
}

const NominatimEnrichSchema = z.array(
  z.object({
    name: z.string().optional(),
    display_name: z.string(),
    extratags: z.record(z.string()).optional()
  })
);

function buildSlugQuery(name: string, citySlug: string): string {
  const clean = normalizeCompanyName(name)
    .replace(/[^a-z0-9\s]/g, " ")
    .trim()
    .replace(/\s+/g, "-");
  return `${clean}-${citySlug}`;
}

export async function enrichMissingLeadContacts(input: {
  readonly name: string;
  readonly ownerName?: string | null;
  readonly citySlug: string;
  readonly cityName: string;
  readonly websiteUrl: string | null;
  readonly whatsappE164: string | null;
  readonly email: string | null;
}): Promise<EnrichmentResult> {
  let ownerName: string | null = input.ownerName ?? null;
  let websiteUrl = input.websiteUrl;
  let whatsappRaw: string | null = input.whatsappE164;
  let phoneRaw: string | null = null;
  let email = input.email;
  let instagramUrl: string | null = null;
  let facebookUrl: string | null = null;

  // 1. Cross-check Nominatim extratags by company name + city if missing website or phone
  if (!websiteUrl || !whatsappRaw) {
    const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(`${input.name} ${input.cityName} Maroc`)}&format=jsonv2&extratags=1&limit=3&countrycodes=ma`;
    const nomRes = await resilientFetch(nomUrl, {
      timeoutMs: 8000,
      maxRetries: 0,
      enforceRobots: false,
      minDelayMs: 1050,
      acceptNonHtml: true
    });

    if (nomRes.ok && nomRes.body.trimStart().startsWith("[")) {
      try {
        const parsed = NominatimEnrichSchema.safeParse(JSON.parse(nomRes.body) as unknown);
        if (parsed.success && parsed.data[0]?.extratags) {
          const tags = parsed.data[0].extratags;
          const candidateSite =
            tags["contact:website"] ?? tags.website ?? tags.url ?? null;
          if (!websiteUrl && candidateSite) {
            websiteUrl = normalizeWebsiteUrl(candidateSite)?.url ?? null;
          }
          if (!whatsappRaw) {
            whatsappRaw = tags["contact:whatsapp"] ?? tags.whatsapp ?? null;
          }
          phoneRaw = tags["contact:phone"] ?? tags.phone ?? null;
          if (!email) {
            email = tags["contact:email"] ?? tags.email ?? null;
          }
          instagramUrl = tags["contact:instagram"] ?? tags.instagram ?? null;
          facebookUrl = tags["contact:facebook"] ?? tags.facebook ?? null;
        }
      } catch {
        // Ignore parse error
      }
    }
  }

  // 2. Cross-check Annuaire-Gratuit.ma listing by company name + city if still missing phone/email
  if (!whatsappRaw && !email) {
    const slug = buildSlugQuery(input.name, input.citySlug);
    if (slug.length > 4) {
      const agUrl = `https://www.annuaire-gratuit.ma/recherche/${encodeURIComponent(slug)}.html`;
      const agRes = await resilientFetch(agUrl, {
        timeoutMs: 8000,
        maxRetries: 0,
        enforceRobots: true,
        minDelayMs: 800
      });

      if (agRes.ok) {
        const $ = cheerio.load(agRes.body);
        const firstMatch = $("a[href]")
          .map((_, a) => $(a).attr("href")?.trim() ?? "")
          .get()
          .find((h) => /-s\d+\.html$/.test(h));

        if (firstMatch) {
          const detailUrl = firstMatch.startsWith("http")
            ? firstMatch
            : `https://www.annuaire-gratuit.ma${firstMatch.startsWith("/") ? "" : "/"}${firstMatch}`;
          const detailRes = await resilientFetch(detailUrl, {
            timeoutMs: 8000,
            maxRetries: 0,
            enforceRobots: true,
            minDelayMs: 650
          });
          if (detailRes.ok) {
            const contacts = extractContactsFromHtml(detailRes.body);
            ownerName = ownerName ?? extractDecisionMakerName(detailRes.body, input.name);
            whatsappRaw = whatsappRaw ?? contacts.bestWhatsapp?.e164 ?? null;
            phoneRaw = phoneRaw ?? contacts.phones[0]?.e164 ?? null;
            email = email ?? contacts.emails[0] ?? null;
            instagramUrl = instagramUrl ?? contacts.instagramUrl;
            facebookUrl = facebookUrl ?? contacts.facebookUrl;
            if (!websiteUrl) {
              const $detail = cheerio.load(detailRes.body);
              $detail('a[rel*="nofollow"], a[target="_blank"]').each((__, a) => {
                if (websiteUrl) return;
                const href = $detail(a).attr("href")?.trim();
                if (
                  href &&
                  /^https?:\/\//i.test(href) &&
                  !href.includes("annuaire-gratuit.ma") &&
                  !href.includes("instagram.com") &&
                  !href.includes("facebook.com")
                ) {
                  websiteUrl = normalizeWebsiteUrl(href)?.url ?? null;
                }
              });
            }
          }
        }
      }
    }
  }

  // 3. Multi-hop public search hunter for missing WhatsApp, social bios, website, or owner name
  if (!whatsappRaw || !websiteUrl || !email) {
    const query = `"${input.name}" "${input.cityName}" whatsapp OR "+212" OR instagram OR facebook`;
    const webHits = await searchDuckDuckGoPublicWeb(query);
    if (!webHits.blocked && webHits.results.length > 0) {
      for (const hit of webHits.results) {
        const lowerUrl = hit.url.toLowerCase();
        if (!instagramUrl && lowerUrl.includes("instagram.com")) {
          instagramUrl = normalizeSocialUrl(hit.url, "instagram")?.url ?? null;
        }
        if (!facebookUrl && (lowerUrl.includes("facebook.com") || lowerUrl.includes("fb.com"))) {
          facebookUrl = normalizeSocialUrl(hit.url, "facebook")?.url ?? null;
        }
        if (
          !websiteUrl &&
          !lowerUrl.includes("instagram.com") &&
          !lowerUrl.includes("facebook.com") &&
          !lowerUrl.includes("linkedin.com") &&
          !lowerUrl.includes("goafricaonline.com") &&
          !lowerUrl.includes("telecontact.ma") &&
          !lowerUrl.includes("annuaire-gratuit.ma") &&
          !lowerUrl.includes("charika.ma") &&
          !lowerUrl.includes("dabadoc.com")
        ) {
          websiteUrl = normalizeWebsiteUrl(hit.url)?.url ?? null;
        }

        const combinedText = `${hit.title} ${hit.snippet}`;
        ownerName = ownerName ?? extractDecisionMakerName(combinedText, input.name);

        if (!whatsappRaw) {
          const phoneMatches = combinedText.match(
            /(?:(?:\+|00)\s?212|0)\s?[567](?:[\s.-]?\d{2}){4}\b|\b0[567]\d{8}\b/g
          );
          if (phoneMatches) {
            for (const candidatePhone of phoneMatches) {
              const norm = normalizeMoroccanPhone(candidatePhone);
              if (norm?.isWhatsappLikely) {
                whatsappRaw = norm.e164;
                break;
              }
              if (norm && !phoneRaw) {
                phoneRaw = norm.e164;
              }
            }
          }
        }

        if (!email) {
          const emailMatch = combinedText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
          if (emailMatch?.[0] && !emailMatch[0].includes("example")) {
            email = emailMatch[0].toLowerCase();
          }
        }
      }
    }
  }

  return {
    ownerName,
    websiteUrl,
    whatsappRaw,
    phoneRaw,
    email,
    instagramUrl,
    facebookUrl
  };
}
