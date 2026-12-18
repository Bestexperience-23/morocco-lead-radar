import "server-only";
import * as cheerio from "cheerio";
import { extractContactsFromHtml } from "@/lib/extractors/contacts";
import { extractDecisionMakerName } from "@/lib/extractors/owner-extractor";
import {
  findMoroccanNeighborhood,
  type BusinessCategory,
  type MoroccanCity
} from "@/lib/morocco/catalog";
import { resilientFetch } from "@/lib/scraper/http-client";
import type { CreateLeadInput } from "@/lib/types/lead";

function buildSearchTerm(
  category: BusinessCategory | undefined,
  keyword: string | undefined
): string {
  const kw = keyword?.trim();
  if (kw && kw.length > 0) return kw;
  return category?.directoryQueryFr ?? "restaurant";
}

function isTelecontactCompanyWebsite(rawHref: string | undefined): string | null {
  if (!rawHref) return null;
  const trimmed = rawHref.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    const hostname = new URL(trimmed).hostname.toLowerCase().replace(/^www\./, "");
    if (
      hostname.includes("telecontact.ma") ||
      hostname.includes("edicom.ma") ||
      hostname.includes("instagram.com") ||
      hostname.includes("facebook.com") ||
      hostname.includes("wa.me") ||
      hostname.includes("whatsapp.com") ||
      hostname.includes("google.")
    ) {
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
}

export async function scrapeTelecontactMorocco(
  city: MoroccanCity,
  neighborhood: string | undefined,
  category: BusinessCategory | undefined,
  keyword: string | undefined,
  targetCount: number
): Promise<{ leads: CreateLeadInput[]; logs: string[]; errors: number }> {
  const logs: string[] = [];
  const leads: CreateLeadInput[] = [];
  let errors = 0;

  const queryTerm = buildSearchTerm(category, keyword);
  const catalogNeighborhood = neighborhood
    ? findMoroccanNeighborhood(city.slug, neighborhood)
    : undefined;
  const whereTerm = catalogNeighborhood?.nameFr ?? neighborhood?.trim() ?? city.nameFr;
  const searchUrl = `https://www.telecontact.ma/trouver/index.php?nxo=moteurs&nxs=process&what=${encodeURIComponent(queryTerm)}&where=${encodeURIComponent(whereTerm)}`;

  const res = await resilientFetch(searchUrl, {
    enforceRobots: true,
    timeoutMs: 10000,
    minDelayMs: 900,
    maxRetries: 0
  });

  if (!res.ok) {
    logs.push(`Telecontact.ma (${city.nameFr}/${queryTerm}) skipped: ${res.message}`);
    return {
      leads,
      logs,
      errors: res.reason === "robots_disallowed" ? 0 : 1
    };
  }

  const lowerBody = res.body.toLowerCase();
  if (lowerBody.includes("captcha") || lowerBody.includes("cf-turnstile")) {
    logs.push(`Telecontact.ma (${city.nameFr}) gated by anti-bot challenge; skipped safely.`);
    return { leads, logs, errors: 0 };
  }

  const $ = cheerio.load(res.body);
  const seenNames = new Set<string>();

  $('article, .results-item, .company-item, div[id^="article-"]').each((_, card) => {
    if (leads.length >= targetCount) return;

    const $card = $(card);
    const titleEl = $card.find("h2 a, h3 a, a.company-name, .raison-sociale a").first();
    const name = titleEl.text().replace(/\s+/g, " ").trim();
    if (!name || name.length < 2) return;

    const nameKey = name.toLowerCase();
    if (seenNames.has(nameKey)) return;
    seenNames.add(nameKey);

    const cardHtml = $card.html() ?? "";
    const contacts = extractContactsFromHtml(cardHtml);
    const ownerName = extractDecisionMakerName($card.text(), name);
    const address =
      $card.find(".address, .adresse, [itemprop='streetAddress']").first().text().replace(/\s+/g, " ").trim() ||
      whereTerm;

    const href = titleEl.attr("href")?.trim();
    const sourceUrl = href
      ? href.startsWith("http")
        ? href
        : `https://www.telecontact.ma${href.startsWith("/") ? "" : "/"}${href}`
      : searchUrl;

    let websiteUrl: string | null = null;
    $card.find("a[href^='http']").each((__, a) => {
      if (websiteUrl) return;
      websiteUrl = isTelecontactCompanyWebsite($(a).attr("href"));
    });

    leads.push({
      name,
      ownerName,
      citySlug: city.slug,
      cityName: city.nameFr,
      neighborhood: catalogNeighborhood?.nameFr ?? neighborhood?.trim() ?? null,
      categorySlug: category?.slug ?? "custom",
      categoryName: category?.nameFr ?? queryTerm,
      address,
      phoneRaw: contacts.phones[0]?.e164 ?? null,
      whatsappRaw: contacts.explicitWhatsapp?.e164 ?? contacts.bestWhatsapp?.e164 ?? null,
      email: contacts.emails[0] ?? null,
      websiteUrl,
      instagramUrl: contacts.instagramUrl,
      facebookUrl: contacts.facebookUrl,
      source: "telecontact",
      sourceUrl
    });
  });

  if (leads.length === 0) {
    errors = 0;
  }

  logs.push(`Telecontact.ma (${whereTerm}/${queryTerm}): extracted ${leads.length} businesses`);
  return { leads, logs, errors };
}

export async function searchDuckDuckGoPublicWeb(query: string): Promise<{
  readonly blocked: boolean;
  readonly results: readonly {
    readonly title: string;
    readonly url: string;
    readonly snippet: string;
  }[];
}> {
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  const res = await resilientFetch(url, {
    enforceRobots: false,
    timeoutMs: 9000,
    minDelayMs: 1400,
    maxRetries: 0
  });

  if (!res.ok) {
    return { blocked: true, results: [] };
  }

  const lower = res.body.toLowerCase();
  if (
    lower.includes("anomaly.js") ||
    lower.includes("captcha") ||
    lower.includes("verify you are human")
  ) {
    return { blocked: true, results: [] };
  }

  const $ = cheerio.load(res.body);
  const results: Array<{ title: string; url: string; snippet: string }> = [];

  $(".result").each((_, el) => {
    const $el = $(el);
    const link = $el.find("a.result__a").first();
    const title = link.text().replace(/\s+/g, " ").trim();
    const rawHref = link.attr("href")?.trim() ?? "";
    const snippet = $el.find(".result__snippet").text().replace(/\s+/g, " ").trim();
    if (!title || !rawHref) return;

    let resolvedUrl = rawHref;
    try {
      if (rawHref.includes("uddg=")) {
        const u = new URL(
          rawHref.startsWith("http") ? rawHref : `https://html.duckduckgo.com${rawHref}`
        );
        const target = u.searchParams.get("uddg");
        if (target) resolvedUrl = target;
      }
    } catch {
      // Keep original URL
    }

    if (/^https?:\/\//i.test(resolvedUrl)) {
      results.push({ title, url: resolvedUrl, snippet });
    }
  });

  return { blocked: false, results: results.slice(0, 6) };
}
