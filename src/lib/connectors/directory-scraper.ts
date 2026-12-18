import "server-only";
import * as cheerio from "cheerio";
import { z } from "zod";
import { getAppEnv } from "@/lib/config/env";
import { extractContactsFromHtml } from "@/lib/extractors/contacts";
import { findBusinessCategory, findMoroccanCity } from "@/lib/morocco/catalog";
import { resilientFetch } from "@/lib/scraper/http-client";
import type { ConnectorResult } from "@/lib/connectors/overpass";
import type { CreateLeadInput } from "@/lib/types/lead";

const GooglePlacesResponseSchema = z.object({
  places: z
    .array(
      z.object({
        displayName: z.object({ text: z.string() }).optional(),
        formattedAddress: z.string().optional(),
        internationalPhoneNumber: z.string().optional(),
        nationalPhoneNumber: z.string().optional(),
        websiteUri: z.string().optional(),
        googleMapsUri: z.string().optional(),
        location: z
          .object({
            latitude: z.number(),
            longitude: z.number()
          })
          .optional()
      })
    )
    .optional()
});

export async function searchGooglePlacesMorocco(params: {
  citySlug: string;
  categorySlug: string;
  keyword?: string;
}): Promise<ConnectorResult> {
  const env = getAppEnv();
  if (!env.GOOGLE_PLACES_API_KEY) {
    return {
      leads: [],
      logs: ["Google Places API skipped (GOOGLE_PLACES_API_KEY not configured)."],
      errors: 0
    };
  }

  const city = params.citySlug === "all" ? null : findMoroccanCity(params.citySlug);
  const category = findBusinessCategory(params.categorySlug);
  const cityLabel = city?.nameFr ?? "Maroc";
  const categoryLabel = category?.nameFr ?? params.keyword ?? "Entreprise";
  const textQuery = `${params.keyword?.trim() || categoryLabel} ${cityLabel} Maroc`;

  const res = await resilientFetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": env.GOOGLE_PLACES_API_KEY,
      "X-Goog-FieldMask":
        "places.displayName,places.formattedAddress,places.internationalPhoneNumber,places.nationalPhoneNumber,places.websiteUri,places.googleMapsUri,places.location"
    },
    body: JSON.stringify({
      textQuery,
      regionCode: "MA",
      languageCode: "fr",
      maxResultCount: 20
    }),
    enforceRobots: false,
    acceptNonHtml: true,
    timeoutMs: 12000
  });

  if (!res.ok) {
    return {
      leads: [],
      logs: [`Google Places API failed: ${res.message}`],
      errors: 1
    };
  }

  try {
    const parsed = GooglePlacesResponseSchema.parse(JSON.parse(res.body) as unknown);
    const leads: CreateLeadInput[] = [];

    for (const place of parsed.places ?? []) {
      const name = place.displayName?.text?.trim();
      if (!name) continue;

      leads.push({
        name,
        citySlug: city?.slug ?? "morocco",
        cityName: city?.nameFr ?? "Maroc",
        categorySlug: category?.slug ?? params.categorySlug,
        categoryName: category?.nameFr ?? categoryLabel,
        address: place.formattedAddress ?? cityLabel,
        phoneRaw: place.internationalPhoneNumber ?? place.nationalPhoneNumber ?? null,
        websiteUrl: place.websiteUri ?? null,
        source: "google_places",
        sourceUrl: place.googleMapsUri ?? null,
        latitude: place.location?.latitude ?? null,
        longitude: place.location?.longitude ?? null
      });
    }

    return {
      leads,
      logs: [`Google Places: retrieved ${leads.length} businesses for "${textQuery}"`],
      errors: 0
    };
  } catch (err) {
    return {
      leads: [],
      logs: [
        `Google Places parse error: ${err instanceof Error ? err.message : String(err)}`
      ],
      errors: 1
    };
  }
}

/**
 * Respectful Moroccan Directory Scraper:
 * Checks robots.txt before fetching any directory page and extracts Schema.org LocalBusiness
 * blocks or structured listing cards (name, phone, website, social links).
 */
export async function scrapePublicDirectoryUrls(params: {
  urls: readonly string[];
  citySlug: string;
  categorySlug: string;
}): Promise<ConnectorResult> {
  const logs: string[] = [];
  const leads: CreateLeadInput[] = [];
  let errors = 0;

  const city = findMoroccanCity(params.citySlug);
  const category = findBusinessCategory(params.categorySlug);

  for (const rawUrl of params.urls) {
    const trimmed = rawUrl.trim();
    if (!trimmed) continue;

    const normalizedUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const res = await resilientFetch(normalizedUrl, {
      enforceRobots: true,
      timeoutMs: 12000
    });

    if (!res.ok) {
      logs.push(`Directory URL skipped (${normalizedUrl}): ${res.message}`);
      if (res.reason !== "robots_disallowed") {
        errors += 1;
      }
      continue;
    }

    const $ = cheerio.load(res.body);
    let extractedOnPage = 0;

    // Strategy 1: JSON-LD LocalBusiness / Organization arrays
    $('script[type="application/ld+json"]').each((_, el) => {
      try {
        const parsed = JSON.parse($(el).text()) as unknown;
        const items = Array.isArray(parsed) ? parsed : [parsed];
        for (const item of items) {
          if (!item || typeof item !== "object") continue;
          const record = item as Record<string, unknown>;
          const rawName = typeof record.name === "string" ? record.name.trim() : "";
          if (!rawName) continue;

          const addr =
            record.address && typeof record.address === "object"
              ? (record.address as Record<string, unknown>)
              : null;
          const locality =
            addr && typeof addr.addressLocality === "string"
              ? addr.addressLocality
              : city?.nameFr ?? "Maroc";
          const matchedCity = findMoroccanCity(locality) ?? city;

          leads.push({
            name: rawName,
            citySlug: matchedCity?.slug ?? params.citySlug,
            cityName: matchedCity?.nameFr ?? locality,
            categorySlug: category?.slug ?? params.categorySlug,
            categoryName: category?.nameFr ?? params.categorySlug,
            address:
              addr && typeof addr.streetAddress === "string" ? addr.streetAddress : locality,
            phoneRaw: typeof record.telephone === "string" ? record.telephone : null,
            email: typeof record.email === "string" ? record.email : null,
            websiteUrl: typeof record.url === "string" ? record.url : null,
            source: "directory",
            sourceUrl: normalizedUrl
          });
          extractedOnPage += 1;
        }
      } catch {
        // Ignore invalid JSON-LD block
      }
    });

    // Strategy 2: Microdata / Directory listing cards
    $('[itemtype*="LocalBusiness"], [itemtype*="Organization"], .company-card, .listing-item, article').each(
      (_, el) => {
        const card = $(el);
        const title =
          card.find('[itemprop="name"], h2, h3').first().text().trim() || "";
        if (!title || title.length < 2 || title.length > 100) return;

        const cardHtml = card.html() ?? "";
        const contacts = extractContactsFromHtml(cardHtml);
        const externalWebsite =
          card
            .find('a[itemprop="url"], a[rel*="nofollow"], a.website')
            .first()
            .attr("href") ?? null;

        if (!contacts.bestWhatsapp && contacts.phones.length === 0 && !externalWebsite) {
          return;
        }

        leads.push({
          name: title,
          citySlug: city?.slug ?? params.citySlug,
          cityName: city?.nameFr ?? "Maroc",
          categorySlug: category?.slug ?? params.categorySlug,
          categoryName: category?.nameFr ?? params.categorySlug,
          phoneRaw: contacts.phones[0]?.e164 ?? null,
          whatsappRaw: contacts.explicitWhatsapp?.e164 ?? null,
          email: contacts.emails[0] ?? null,
          websiteUrl: externalWebsite,
          instagramUrl: contacts.instagramUrl,
          facebookUrl: contacts.facebookUrl,
          source: "directory",
          sourceUrl: normalizedUrl
        });
        extractedOnPage += 1;
      }
    );

    // Strategy 3: Treat the URL itself as a single business website if no directory cards matched
    if (extractedOnPage === 0) {
      const contacts = extractContactsFromHtml(res.body);
      const pageTitle =
        $('meta[property="og:site_name"]').attr("content")?.trim() ||
        $("title").text().split(/[-|—]/)[0]?.trim() ||
        new URL(res.finalUrl).hostname.replace(/^www\./, "");

      leads.push({
        name: pageTitle,
        citySlug: city?.slug ?? params.citySlug,
        cityName: city?.nameFr ?? "Maroc",
        categorySlug: category?.slug ?? params.categorySlug,
        categoryName: category?.nameFr ?? params.categorySlug,
        phoneRaw: contacts.phones[0]?.e164 ?? null,
        whatsappRaw: contacts.explicitWhatsapp?.e164 ?? null,
        email: contacts.emails[0] ?? null,
        websiteUrl: res.finalUrl,
        instagramUrl: contacts.instagramUrl,
        facebookUrl: contacts.facebookUrl,
        source: "direct_url",
        sourceUrl: res.finalUrl
      });
      extractedOnPage = 1;
    }

    logs.push(`Directory/URL (${normalizedUrl}): extracted ${extractedOnPage} lead(s)`);
  }

  return {
    leads,
    logs,
    errors
  };
}
