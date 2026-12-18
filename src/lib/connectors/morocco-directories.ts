import "server-only";
import * as cheerio from "cheerio";
import { scrapeTelecontactMorocco } from "@/lib/connectors/morocco-platforms";
import { extractContactsFromHtml } from "@/lib/extractors/contacts";
import { extractDecisionMakerName } from "@/lib/extractors/owner-extractor";
import {
  BUSINESS_CATEGORIES,
  MOROCCAN_CITIES,
  findBusinessCategory,
  findMoroccanCity,
  findMoroccanNeighborhood,
  type BusinessCategory,
  type MoroccanCity
} from "@/lib/morocco/catalog";
import { resilientFetch } from "@/lib/scraper/http-client";
import type { ConnectorResult } from "@/lib/connectors/overpass";
import type { CreateLeadInput } from "@/lib/types/lead";

const DIRECTORY_HOST_IGNORE = [
  "telecontact.ma",
  "edicom.ma",
  "site-contact.ma",
  "e-rdv.ma",
  "medicalis.ma",
  "kompass.com",
  "goafricaonline.com",
  "annuaire-gratuit.ma",
  "charika.ma",
  "google.com",
  "maps.google.com",
  "play.google.com",
  "apps.apple.com",
  "linkedin.com",
  "youtube.com",
  "youtu.be",
  "twitter.com",
  "x.com",
  "pinterest.com",
  "snapchat.com",
  "pagesjaunes.ma"
];

function isExternalCompanyWebsite(rawHref: string | undefined): string | null {
  if (!rawHref) return null;
  const trimmed = rawHref.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    const hostname = new URL(trimmed).hostname.toLowerCase().replace(/^www\./, "");
    if (!hostname || !hostname.includes(".")) return null;
    if (
      DIRECTORY_HOST_IGNORE.some((h) => hostname === h || hostname.endsWith(`.${h}`)) ||
      hostname.includes("instagram.com") ||
      hostname.includes("facebook.com") ||
      hostname.includes("fb.com") ||
      hostname.includes("wa.me") ||
      hostname.includes("whatsapp.com")
    ) {
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
}

function buildSearchTerm(
  category: BusinessCategory | undefined,
  keyword: string | undefined
): string {
  const kw = keyword?.trim();
  if (!kw) {
    return category?.directoryQueryFr ?? "restaurant";
  }
  const lower = kw.toLowerCase();
  if (lower === "dentist") return "dentiste";
  if (lower === "doctor") return "medecin";
  if (lower === "clinic") return "clinique";
  if (lower === "beauty salon") return "salon coiffure";
  if (lower === "real estate") return "agence immobiliere";
  if (lower === "car rental") return "location voiture";
  if (lower === "vet" || lower === "veterinary") return "veterinaire";
  if (lower === "nutrition") return "parapharmacie";
  return kw;
}

function extractRatingFromHtml(html: string): {
  ratingValue: number | null;
  ratingCount: number | null;
} {
  let ratingValue: number | null = null;
  let ratingCount: number | null = null;

  const $ = cheerio.load(html);
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const parsed = JSON.parse($(el).text()) as unknown;
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        if (!item || typeof item !== "object") continue;
        const agg = (item as Record<string, unknown>).aggregateRating;
        if (agg && typeof agg === "object") {
          const rec = agg as Record<string, unknown>;
          const val = Number(rec.ratingValue);
          const cnt = Number(rec.reviewCount ?? rec.ratingCount);
          if (Number.isFinite(val) && val > 0 && val <= 5) {
            ratingValue = Math.round(val * 10) / 10;
          }
          if (Number.isFinite(cnt) && cnt > 0) {
            ratingCount = Math.round(cnt);
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD
    }
  });

  if (ratingValue === null) {
    const textMatch = $("body")
      .text()
      .match(/\b([1-5][.,]\d)\s*(?:\/\s*5)?\s*[•·\-]?\s*(\d{1,4})\s*(?:avis|reviews?|notes?)/i);
    if (textMatch && textMatch[1] && textMatch[2]) {
      const v = Number(textMatch[1].replace(",", "."));
      const c = Number(textMatch[2]);
      if (Number.isFinite(v) && v >= 1 && v <= 5) ratingValue = v;
      if (Number.isFinite(c) && c > 0) ratingCount = c;
    }
  }

  return { ratingValue, ratingCount };
}

async function scrapeGoAfricaMorocco(
  city: MoroccanCity | null,
  neighborhood: string | undefined,
  category: BusinessCategory | undefined,
  keyword: string | undefined,
  targetCount: number
): Promise<{ leads: CreateLeadInput[]; logs: string[]; errors: number }> {
  const logs: string[] = [];
  const leads: CreateLeadInput[] = [];
  let errors = 0;

  const slug = category?.goAfricaSlug ?? "restaurants";
  const maxPages = Math.min(Math.max(Math.ceil(targetCount / 12), 1), 8);

  const cityNeedle = city ? city.nameFr.toLowerCase() : null;
  const catalogNeighborhood =
    city && neighborhood ? findMoroccanNeighborhood(city.slug, neighborhood) : undefined;
  const neighborhoodNeedles = catalogNeighborhood
    ? catalogNeighborhood.aliases.map((a) => a.toLowerCase())
    : neighborhood && neighborhood.trim().length > 1
      ? [neighborhood.trim().toLowerCase()]
      : [];

  const kwNeedle =
    keyword &&
    keyword.trim().length > 2 &&
    !category?.searchKeywords.some(
      (k) => k.toLowerCase() === keyword.trim().toLowerCase()
    )
      ? keyword.trim().toLowerCase()
      : null;

  const seenDetailUrls = new Set<string>();
  const candidates: Array<{
    name: string;
    detailUrl: string;
    cityMatch: boolean;
    neighborhoodMatch: boolean;
    phoneFromCard: string | null;
    address: string | null;
  }> = [];

  for (let page = 1; page <= maxPages; page++) {
    const pageUrl =
      page === 1
        ? `https://www.goafricaonline.com/ma/annuaire/${slug}`
        : `https://www.goafricaonline.com/ma/annuaire/${slug}?page=${page}`;

    const listRes = await resilientFetch(pageUrl, {
      enforceRobots: true,
      timeoutMs: 12000,
      minDelayMs: 700
    });

    if (!listRes.ok) {
      if (page === 1) {
        logs.push(`GoAfricaOnline (${slug}) skipped: ${listRes.message}`);
        return {
          leads,
          logs,
          errors: listRes.reason === "robots_disallowed" ? 0 : 1
        };
      }
      break;
    }

    const $ = cheerio.load(listRes.body);
    let pageArticles = 0;

    $("article").each((_, el) => {
      pageArticles += 1;
      const card = $(el);
      const name = card.find("h2, h3").first().text().replace(/\s+/g, " ").trim();
      if (!name || name.length < 2 || name.includes("GO AFRICA ONLINE")) return;

      const href = card.find('a[href*="/ma/"]').first().attr("href");
      if (!href) return;
      const detailUrl = href.startsWith("http")
        ? href
        : `https://www.goafricaonline.com${href}`;
      if (seenDetailUrls.has(detailUrl)) return;
      seenDetailUrls.add(detailUrl);

      const fullText = card.text().replace(/\s+/g, " ").trim();
      const fullLower = fullText.toLowerCase();
      const cityMatch = cityNeedle
        ? fullLower.includes(cityNeedle) ||
          (city?.aliases.some((a) => fullLower.includes(a.toLowerCase())) ?? false)
        : true;
      const neighborhoodMatch =
        neighborhoodNeedles.length > 0
          ? neighborhoodNeedles.some((needle) => fullLower.includes(needle))
          : true;

      if (kwNeedle && !fullLower.includes(kwNeedle)) {
        return;
      }

      const phoneFromCard = card.find('a[href^="tel:"]').first().attr("href")?.slice(4) ?? null;
      const address =
        card.find("address").text().replace(/\s+/g, " ").trim() ||
        city?.nameFr ||
        "Maroc";

      candidates.push({
        name,
        detailUrl,
        cityMatch,
        neighborhoodMatch,
        phoneFromCard,
        address
      });
    });

    if (pageArticles === 0) break;
    const matchedCount = candidates.filter(
      (c) => (!cityNeedle || c.cityMatch) && (neighborhoodNeedles.length === 0 || c.neighborhoodMatch)
    ).length;
    if (matchedCount >= targetCount) break;
  }

  const cityAndNeighborhoodMatches = candidates.filter(
    (c) => (!cityNeedle || c.cityMatch) && (neighborhoodNeedles.length === 0 || c.neighborhoodMatch)
  );
  const cityOnlyMatches = cityNeedle ? candidates.filter((c) => c.cityMatch) : candidates;
  const selected = (
    cityAndNeighborhoodMatches.length > 0
      ? cityAndNeighborhoodMatches
      : cityOnlyMatches.length > 0
        ? cityOnlyMatches
        : candidates
  ).slice(0, targetCount);

  for (const item of selected) {
    const detailRes = await resilientFetch(item.detailUrl, {
      enforceRobots: true,
      timeoutMs: 9000,
      minDelayMs: 550,
      maxRetries: 0
    });

    let websiteUrl: string | null = null;
    let instagramUrl: string | null = null;
    let facebookUrl: string | null = null;
    let email: string | null = null;
    let phoneRaw: string | null = item.phoneFromCard;
    let whatsappRaw: string | null = null;
    let ratingValue: number | null = null;
    let ratingCount: number | null = null;
    let ownerName: string | null = null;

    if (detailRes.ok) {
      const contacts = extractContactsFromHtml(detailRes.body);
      const rating = extractRatingFromHtml(detailRes.body);
      ratingValue = rating.ratingValue;
      ratingCount = rating.ratingCount;
      ownerName = extractDecisionMakerName(detailRes.body, item.name);
      phoneRaw = phoneRaw ?? contacts.phones[0]?.e164 ?? null;
      whatsappRaw = contacts.explicitWhatsapp?.e164 ?? contacts.bestWhatsapp?.e164 ?? null;
      email = contacts.emails[0] ?? null;
      instagramUrl = contacts.instagramUrl;
      facebookUrl = contacts.facebookUrl;

      const $d = cheerio.load(detailRes.body);
      $d('a[target="_blank"], a[rel*="nofollow"], a[href^="http"]').each((_, a) => {
        if (websiteUrl) return;
        const candidateSite = isExternalCompanyWebsite($d(a).attr("href"));
        if (candidateSite) {
          websiteUrl = candidateSite;
        }
      });
    } else if (detailRes.reason !== "robots_disallowed") {
      errors += 1;
    }

    const detectedCity =
      city ??
      MOROCCAN_CITIES.find((c) =>
        (item.address ?? "").toLowerCase().includes(c.nameFr.toLowerCase())
      ) ??
      MOROCCAN_CITIES[0]!;

    leads.push({
      name: item.name,
      ownerName,
      citySlug: detectedCity.slug,
      cityName: detectedCity.nameFr,
      neighborhood: catalogNeighborhood?.nameFr ?? neighborhood ?? null,
      categorySlug: category?.slug ?? "custom",
      categoryName: category?.nameFr ?? keyword ?? "Entreprise",
      address: item.address,
      ratingValue,
      ratingCount,
      phoneRaw,
      whatsappRaw,
      email,
      websiteUrl,
      instagramUrl,
      facebookUrl,
      source: "goafricaonline",
      sourceUrl: item.detailUrl
    });
  }

  logs.push(
    `GoAfricaOnline (${slug}): extracted ${leads.length} Moroccan businesses`
  );
  return { leads, logs, errors };
}

async function scrapeAnnuaireGratuitMorocco(
  city: MoroccanCity,
  category: BusinessCategory | undefined,
  keyword: string | undefined,
  targetCount: number
): Promise<{ leads: CreateLeadInput[]; logs: string[]; errors: number }> {
  const logs: string[] = [];
  const leads: CreateLeadInput[] = [];
  let errors = 0;

  const querySlug = buildSearchTerm(category, keyword)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");

  const maxPages = Math.min(Math.max(Math.ceil(targetCount / 15), 1), 6);
  const seenPaths = new Set<string>();
  const detailPaths: string[] = [];

  for (let page = 1; page <= maxPages; page++) {
    const searchUrl =
      page === 1
        ? `https://www.annuaire-gratuit.ma/recherche/${querySlug}-${city.slug}.html`
        : `https://www.annuaire-gratuit.ma/recherche/${querySlug}-${city.slug}.html?page=${page}`;

    const res = await resilientFetch(searchUrl, {
      enforceRobots: true,
      timeoutMs: 11000,
      minDelayMs: 750
    });

    if (!res.ok) {
      if (page === 1) {
        logs.push(`Annuaire-Gratuit (${city.nameFr}/${querySlug}) skipped: ${res.message}`);
        return {
          leads,
          logs,
          errors: res.reason === "robots_disallowed" ? 0 : 1
        };
      }
      break;
    }

    const $ = cheerio.load(res.body);
    let addedOnPage = 0;
    $("a[href]").each((_, el) => {
      const h = $(el).attr("href")?.trim() ?? "";
      if (/-s\d+\.html$/.test(h) && !seenPaths.has(h)) {
        seenPaths.add(h);
        detailPaths.push(h);
        addedOnPage += 1;
      }
    });

    if (addedOnPage === 0 || detailPaths.length >= targetCount) break;
  }

  for (const rawPath of detailPaths.slice(0, targetCount)) {
    const detailUrl = rawPath.startsWith("http")
      ? rawPath
      : `https://www.annuaire-gratuit.ma${rawPath.startsWith("/") ? "" : "/"}${rawPath}`;

    const detailRes = await resilientFetch(detailUrl, {
      enforceRobots: true,
      timeoutMs: 8500,
      minDelayMs: 550,
      maxRetries: 0
    });

    if (!detailRes.ok) {
      if (detailRes.reason !== "robots_disallowed") errors += 1;
      continue;
    }

    const $d = cheerio.load(detailRes.body);
    const name = $d("h1").first().text().replace(/\s+/g, " ").trim();
    if (!name || name.length < 2) continue;

    const ownerName = extractDecisionMakerName(detailRes.body, name);
    const contacts = extractContactsFromHtml(detailRes.body);
    let websiteUrl: string | null = null;
    $d('a[rel*="nofollow"], a[target="_blank"]').each((_, a) => {
      if (websiteUrl) return;
      const candidateSite = isExternalCompanyWebsite($d(a).attr("href"));
      if (candidateSite) {
        websiteUrl = candidateSite;
      }
    });

    leads.push({
      name,
      ownerName,
      citySlug: city.slug,
      cityName: city.nameFr,
      categorySlug: category?.slug ?? "custom",
      categoryName: category?.nameFr ?? querySlug,
      address: city.nameFr,
      phoneRaw: contacts.phones[0]?.e164 ?? null,
      whatsappRaw: contacts.explicitWhatsapp?.e164 ?? contacts.bestWhatsapp?.e164 ?? null,
      email: contacts.emails[0] ?? null,
      websiteUrl,
      instagramUrl: contacts.instagramUrl,
      facebookUrl: contacts.facebookUrl,
      source: "annuaire_gratuit",
      sourceUrl: detailUrl
    });
  }

  logs.push(
    `Annuaire-Gratuit.ma (${city.nameFr}/${querySlug}): extracted ${leads.length} businesses`
  );
  return { leads, logs, errors };
}

export async function searchMoroccanDirectories(params: {
  citySlug: string;
  neighborhood?: string;
  categorySlug: string;
  keyword?: string;
  targetCount?: number;
}): Promise<ConnectorResult> {
  const logs: string[] = [];
  const leads: CreateLeadInput[] = [];
  let errors = 0;

  const totalDesired = Math.min(Math.max(params.targetCount ?? 30, 5), 500);
  const targetCities: readonly MoroccanCity[] =
    params.citySlug === "all"
      ? MOROCCAN_CITIES.slice(0, 5)
      : (() => {
          const found = findMoroccanCity(params.citySlug);
          return found ? [found] : [MOROCCAN_CITIES[0]!];
        })();

  const category =
    params.categorySlug === "all" ? undefined : findBusinessCategory(params.categorySlug);
  const effectiveCategories =
    params.categorySlug === "all" ? BUSINESS_CATEGORIES.slice(0, 3) : [category];

  const slices = targetCities.length * effectiveCategories.length;
  const perSlice = Math.max(5, Math.ceil(totalDesired / Math.max(slices, 1)));
  const goAfricaTarget = Math.min(Math.ceil(perSlice * 0.65), 120);
  const agTarget = Math.min(Math.ceil(perSlice * 0.5), 90);
  const tcTarget = Math.min(Math.ceil(perSlice * 0.45), 60);

  for (const city of targetCities) {
    for (const cat of effectiveCategories) {
      const [gaResult, agResult, tcResult] = await Promise.all([
        scrapeGoAfricaMorocco(city, params.neighborhood, cat, params.keyword, goAfricaTarget),
        scrapeAnnuaireGratuitMorocco(city, cat, params.keyword, agTarget),
        scrapeTelecontactMorocco(city, params.neighborhood, cat, params.keyword, tcTarget)
      ]);

      leads.push(...gaResult.leads, ...agResult.leads, ...tcResult.leads);
      logs.push(...gaResult.logs, ...agResult.logs, ...tcResult.logs);
      errors += gaResult.errors + agResult.errors + tcResult.errors;

      if (leads.length >= totalDesired) {
        return {
          leads: leads.slice(0, totalDesired),
          logs,
          errors
        };
      }
    }
  }

  return {
    leads: leads.slice(0, totalDesired),
    logs,
    errors
  };
}
