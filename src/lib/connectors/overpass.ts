import "server-only";
import { z } from "zod";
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
import type { CreateLeadInput } from "@/lib/types/lead";

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter"
] as const;

const OverpassElementSchema = z.object({
  type: z.enum(["node", "way", "relation"]),
  id: z.number(),
  lat: z.number().optional(),
  lon: z.number().optional(),
  center: z
    .object({
      lat: z.number(),
      lon: z.number()
    })
    .optional(),
  tags: z.record(z.string()).optional()
});

const OverpassResponseSchema = z.object({
  elements: z.array(OverpassElementSchema)
});

const NominatimItemSchema = z.object({
  osm_type: z.string().optional(),
  osm_id: z.number().optional(),
  lat: z.string(),
  lon: z.string(),
  name: z.string().optional(),
  display_name: z.string(),
  address: z.record(z.string()).optional(),
  extratags: z.record(z.string()).optional()
});

const PhotonResponseSchema = z.object({
  features: z.array(
    z.object({
      geometry: z.object({
        coordinates: z.tuple([z.number(), z.number()])
      }),
      properties: z.object({
        osm_type: z.string().optional(),
        osm_id: z.number().optional(),
        name: z.string().optional(),
        street: z.string().optional(),
        district: z.string().optional(),
        city: z.string().optional(),
        countrycode: z.string().optional()
      })
    })
  )
});

export interface OverpassSearchParams {
  readonly citySlug: string;
  readonly neighborhood?: string;
  readonly categorySlug: string;
  readonly keyword?: string;
  readonly maxResultsPerCity?: number;
}

export interface ConnectorResult {
  readonly leads: readonly CreateLeadInput[];
  readonly logs: readonly string[];
  readonly errors: number;
}

function escapeOverpassRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\"]/g, "\\$&");
}

function isGenericCategoryKeyword(
  keyword: string | undefined,
  category: BusinessCategory | undefined
): boolean {
  if (!keyword || !keyword.trim()) return true;
  if (!category) return false;
  const kw = keyword.trim().toLowerCase();
  if (kw === category.slug || kw === category.directoryQueryFr.toLowerCase()) {
    return true;
  }
  return category.searchKeywords.some((k) => k.toLowerCase() === kw);
}

interface SearchGeoTarget {
  readonly lat: number;
  readonly lon: number;
  readonly radiusMeters: number;
  readonly neighborhoodLabel: string | null;
}

async function resolveGeoTarget(
  city: MoroccanCity,
  rawNeighborhood?: string
): Promise<SearchGeoTarget> {
  const clean = rawNeighborhood?.trim();
  if (!clean || clean === "all") {
    return {
      lat: city.lat,
      lon: city.lon,
      radiusMeters: city.radiusMeters,
      neighborhoodLabel: null
    };
  }

  const catalogMatch = findMoroccanNeighborhood(city.slug, clean);
  if (catalogMatch) {
    return {
      lat: catalogMatch.lat,
      lon: catalogMatch.lon,
      radiusMeters: catalogMatch.radiusMeters,
      neighborhoodLabel: catalogMatch.nameFr
    };
  }

  // Geocode custom neighborhood name via Nominatim
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(`${clean}, ${city.nameFr}, Maroc`)}&format=jsonv2&limit=1&countrycodes=ma`;
  const res = await resilientFetch(url, {
    timeoutMs: 6000,
    maxRetries: 0,
    enforceRobots: false,
    minDelayMs: 1000,
    acceptNonHtml: true
  });

  if (res.ok && res.body.trimStart().startsWith("[")) {
    try {
      const parsed = z
        .array(z.object({ lat: z.string(), lon: z.string() }))
        .safeParse(JSON.parse(res.body) as unknown);
      if (parsed.success && parsed.data[0]) {
        const lat = Number(parsed.data[0].lat);
        const lon = Number(parsed.data[0].lon);
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          return {
            lat,
            lon,
            radiusMeters: 2500,
            neighborhoodLabel: clean
          };
        }
      }
    } catch {
      // Fallback to city center
    }
  }

  return {
    lat: city.lat,
    lon: city.lon,
    radiusMeters: city.radiusMeters,
    neighborhoodLabel: clean
  };
}

function buildOverpassQuery(
  geo: SearchGeoTarget,
  category: BusinessCategory | undefined,
  keyword: string | undefined,
  limit: number
): string {
  const radius = geo.radiusMeters;
  const statements: string[] = [];
  const applyNameRegex =
    keyword && keyword.trim().length > 0 && !isGenericCategoryKeyword(keyword, category);

  if (category) {
    for (const filter of category.overpassFilters) {
      const joinedValues = filter.values.join("|");
      const keywordClause = applyNameRegex
        ? `["name"~"${escapeOverpassRegex(keyword!.trim())}",i]`
        : `["name"]`;
      statements.push(
        `nwr["${filter.key}"~"^(${joinedValues})$"]${keywordClause}(around:${radius},${geo.lat},${geo.lon});`
      );
    }
  } else if (keyword && keyword.trim().length > 0) {
    const escaped = escapeOverpassRegex(keyword.trim());
    statements.push(
      `nwr["name"~"${escaped}",i]["amenity"](around:${radius},${geo.lat},${geo.lon});`
    );
    statements.push(
      `nwr["name"~"${escaped}",i]["shop"](around:${radius},${geo.lat},${geo.lon});`
    );
    statements.push(
      `nwr["name"~"${escaped}",i]["tourism"](around:${radius},${geo.lat},${geo.lon});`
    );
  }

  return `[out:json][timeout:18];
(
  ${statements.join("\n  ")}
);
out center tags ${limit};`;
}

function mapOverpassElementToLead(
  element: z.infer<typeof OverpassElementSchema>,
  city: MoroccanCity,
  neighborhoodLabel: string | null,
  categoryLabel: { slug: string; name: string }
): CreateLeadInput | null {
  const tags = element.tags ?? {};
  const name = tags.name?.trim() || tags["name:fr"]?.trim() || tags["name:ar"]?.trim();
  if (!name || name.length < 2) {
    return null;
  }

  const phoneRaw =
    tags["contact:phone"] ?? tags.phone ?? tags["contact:mobile"] ?? tags.mobile ?? null;
  const whatsappRaw = tags["contact:whatsapp"] ?? tags.whatsapp ?? null;
  const websiteUrl =
    tags["contact:website"] ?? tags.website ?? tags.url ?? tags["contact:url"] ?? null;
  const email = tags["contact:email"] ?? tags.email ?? null;
  const instagramUrl = tags["contact:instagram"] ?? tags.instagram ?? null;
  const facebookUrl = tags["contact:facebook"] ?? tags.facebook ?? null;

  const streetParts = [
    tags["addr:housenumber"],
    tags["addr:street"],
    tags["addr:neighbourhood"] ?? tags["addr:suburb"],
    tags["addr:city"] ?? city.nameFr
  ].filter((part): part is string => Boolean(part && part.trim()));

  const lat = element.lat ?? element.center?.lat ?? null;
  const lon = element.lon ?? element.center?.lon ?? null;

  return {
    name,
    citySlug: city.slug,
    cityName: city.nameFr,
    neighborhood:
      tags["addr:neighbourhood"] ?? tags["addr:suburb"] ?? neighborhoodLabel ?? null,
    categorySlug: categoryLabel.slug,
    categoryName: categoryLabel.name,
    address: streetParts.length > 0 ? streetParts.join(", ") : city.nameFr,
    phoneRaw,
    whatsappRaw,
    email,
    websiteUrl,
    instagramUrl,
    facebookUrl,
    source: "openstreetmap",
    sourceUrl: `https://www.openstreetmap.org/${element.type}/${element.id}`,
    latitude: lat,
    longitude: lon
  };
}

async function queryNominatimFallback(
  city: MoroccanCity,
  geo: SearchGeoTarget,
  queryWord: string,
  categoryInfo: { slug: string; name: string }
): Promise<{ leads: CreateLeadInput[]; log: string; ok: boolean }> {
  const q = geo.neighborhoodLabel
    ? `${queryWord} ${geo.neighborhoodLabel} ${city.nameFr} Maroc`
    : `${queryWord} ${city.nameFr} Maroc`;
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&extratags=1&addressdetails=1&limit=40&countrycodes=ma`;

  const res = await resilientFetch(url, {
    timeoutMs: 12000,
    maxRetries: 0,
    enforceRobots: false,
    minDelayMs: 1100,
    acceptNonHtml: true
  });

  if (!res.ok || !res.body.trimStart().startsWith("[")) {
    return {
      leads: [],
      log: `Nominatim fallback unavailable for ${city.nameFr}: ${res.ok ? "Non-JSON" : res.message}`,
      ok: false
    };
  }

  try {
    const parsed = z.array(NominatimItemSchema).safeParse(JSON.parse(res.body) as unknown);
    if (!parsed.success) {
      return { leads: [], log: `Nominatim invalid JSON for ${city.nameFr}`, ok: false };
    }

    const leads: CreateLeadInput[] = [];
    for (const item of parsed.data) {
      const name = item.name?.trim() || item.display_name.split(",")[0]?.trim() || "";
      if (!name || name.length < 2) continue;

      const tags = item.extratags ?? {};
      const addr = item.address ?? {};
      const addressParts = [addr.road, addr.quarter, addr.suburb, city.nameFr].filter(
        (v): v is string => Boolean(v && v.trim())
      );

      leads.push({
        name,
        citySlug: city.slug,
        cityName: city.nameFr,
        neighborhood:
          addr.quarter ?? addr.suburb ?? geo.neighborhoodLabel ?? null,
        categorySlug: categoryInfo.slug,
        categoryName: categoryInfo.name,
        address: addressParts.length > 0 ? addressParts.join(", ") : city.nameFr,
        phoneRaw: tags["contact:phone"] ?? tags.phone ?? tags["contact:mobile"] ?? null,
        whatsappRaw: tags["contact:whatsapp"] ?? tags.whatsapp ?? null,
        email: tags["contact:email"] ?? tags.email ?? null,
        websiteUrl: tags["contact:website"] ?? tags.website ?? tags.url ?? null,
        instagramUrl: tags["contact:instagram"] ?? tags.instagram ?? null,
        facebookUrl: tags["contact:facebook"] ?? tags.facebook ?? null,
        source: "osm_nominatim",
        sourceUrl:
          item.osm_type && item.osm_id
            ? `https://www.openstreetmap.org/${item.osm_type}/${item.osm_id}`
            : null,
        latitude: Number(item.lat) || null,
        longitude: Number(item.lon) || null
      });
    }

    return {
      leads,
      log: `OSM Nominatim: extracted ${leads.length} businesses in ${city.nameFr} (${queryWord})`,
      ok: true
    };
  } catch (err) {
    return {
      leads: [],
      log: `Nominatim parse error: ${err instanceof Error ? err.message : String(err)}`,
      ok: false
    };
  }
}

async function queryPhotonFallback(
  city: MoroccanCity,
  geo: SearchGeoTarget,
  queryWord: string,
  categoryInfo: { slug: string; name: string }
): Promise<{ leads: CreateLeadInput[]; log: string }> {
  const q = geo.neighborhoodLabel
    ? `${queryWord} ${geo.neighborhoodLabel} ${city.nameFr}`
    : `${queryWord} ${city.nameFr}`;
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=${geo.lat}&lon=${geo.lon}&limit=35`;

  const res = await resilientFetch(url, {
    timeoutMs: 10000,
    maxRetries: 0,
    enforceRobots: false,
    minDelayMs: 600,
    acceptNonHtml: true
  });

  if (!res.ok || !res.body.trimStart().startsWith("{")) {
    return {
      leads: [],
      log: `Photon fallback unavailable for ${city.nameFr}`
    };
  }

  try {
    const parsed = PhotonResponseSchema.safeParse(JSON.parse(res.body) as unknown);
    if (!parsed.success) {
      return { leads: [], log: `Photon invalid structure for ${city.nameFr}` };
    }

    const leads: CreateLeadInput[] = [];
    for (const f of parsed.data.features) {
      const p = f.properties;
      if (p.countrycode && p.countrycode.toUpperCase() !== "MA") continue;
      const name = p.name?.trim();
      if (!name || name.length < 2) continue;

      const addr = [p.street, p.district, p.city ?? city.nameFr].filter(Boolean).join(", ");
      leads.push({
        name,
        citySlug: city.slug,
        cityName: city.nameFr,
        neighborhood: p.district ?? geo.neighborhoodLabel ?? null,
        categorySlug: categoryInfo.slug,
        categoryName: categoryInfo.name,
        address: addr || city.nameFr,
        source: "osm_photon",
        latitude: f.geometry.coordinates[1],
        longitude: f.geometry.coordinates[0]
      });
    }

    return {
      leads,
      log: `OSM Photon: extracted ${leads.length} businesses in ${city.nameFr} (${queryWord})`
    };
  } catch {
    return { leads: [], log: `Photon parse failed for ${city.nameFr}` };
  }
}

export async function searchOpenStreetMapMorocco(
  params: OverpassSearchParams
): Promise<ConnectorResult> {
  const logs: string[] = [];
  const collected: CreateLeadInput[] = [];
  let errors = 0;

  const targetCities: readonly MoroccanCity[] =
    params.citySlug === "all"
      ? MOROCCAN_CITIES.slice(0, 8)
      : (() => {
          const found = findMoroccanCity(params.citySlug);
          return found ? [found] : [];
        })();

  if (targetCities.length === 0) {
    return {
      leads: [],
      logs: [`Unknown Moroccan city slug: ${params.citySlug}`],
      errors: 1
    };
  }

  const category =
    params.categorySlug === "all" ? undefined : findBusinessCategory(params.categorySlug);
  const effectiveCategories =
    params.categorySlug === "all"
      ? BUSINESS_CATEGORIES.slice(0, 4)
      : category
        ? [category]
        : [undefined];

  const limitPerCity = Math.min(Math.max(params.maxResultsPerCity ?? 60, 10), 200);

  for (const city of targetCities) {
    const geo = await resolveGeoTarget(city, params.neighborhood);
    for (const cat of effectiveCategories) {
      const query = buildOverpassQuery(geo, cat, params.keyword, limitPerCity);
      const categoryInfo = cat
        ? { slug: cat.slug, name: cat.nameFr }
        : {
            slug: params.categorySlug || "custom",
            name: params.keyword?.trim() || "Custom Search"
          };

      let overpassOk = false;
      for (const endpoint of OVERPASS_ENDPOINTS) {
        const res = await resilientFetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            Accept: "application/json"
          },
          body: `data=${encodeURIComponent(query)}`,
          timeoutMs: 8500,
          maxRetries: 0,
          enforceRobots: false,
          minDelayMs: 600,
          acceptNonHtml: true,
          maxBytes: 4 * 1024 * 1024
        });

        const host = new URL(endpoint).hostname;
        if (!res.ok) {
          logs.push(`Overpass (${host}) skipped for ${city.nameFr}: ${res.message}`);
          continue;
        }

        if (!res.body.trimStart().startsWith("{")) {
          logs.push(`Overpass (${host}) returned non-JSON (server busy) for ${city.nameFr}`);
          continue;
        }

        try {
          const json = JSON.parse(res.body) as unknown;
          const parsed = OverpassResponseSchema.safeParse(json);
          if (!parsed.success) {
            logs.push(`Overpass (${host}) invalid JSON schema for ${city.nameFr}`);
            continue;
          }

          let mappedCount = 0;
          for (const el of parsed.data.elements) {
            const lead = mapOverpassElementToLead(el, city, geo.neighborhoodLabel, categoryInfo);
            if (lead) {
              collected.push(lead);
              mappedCount += 1;
            }
          }

          logs.push(
            `OpenStreetMap (${host}): found ${mappedCount} businesses in ${city.nameFr}${geo.neighborhoodLabel ? ` (${geo.neighborhoodLabel})` : ""} (${categoryInfo.name})`
          );
          overpassOk = true;
          break;
        } catch (err) {
          logs.push(
            `Overpass (${host}) parse failed: ${err instanceof Error ? err.message : String(err)}`
          );
        }
      }

      // Automatic OSM fallback via Nominatim + Photon if Overpass mirrors are down
      if (!overpassOk) {
        const queryWord =
          !isGenericCategoryKeyword(params.keyword, cat) && params.keyword?.trim()
            ? params.keyword.trim()
            : cat?.directoryQueryFr ?? params.keyword?.trim() ?? "entreprise";

        const nomResult = await queryNominatimFallback(city, geo, queryWord, categoryInfo);
        logs.push(nomResult.log);
        collected.push(...nomResult.leads);

        const photonResult = await queryPhotonFallback(city, geo, queryWord, categoryInfo);
        logs.push(photonResult.log);
        collected.push(...photonResult.leads);

        if (!nomResult.ok && photonResult.leads.length === 0) {
          errors += 1;
        }
      }
    }
  }

  return {
    leads: collected,
    logs,
    errors
  };
}
