import * as cheerio from "cheerio";

const NOISE_WORDS = new Set([
  "maroc",
  "morocco",
  "casablanca",
  "rabat",
  "marrakech",
  "tanger",
  "agadir",
  "fes",
  "meknes",
  "oujda",
  "kenitra",
  "cabinet",
  "clinique",
  "centre",
  "center",
  "restaurant",
  "hotel",
  "riad",
  "salon",
  "societe",
  "entreprise",
  "sarl",
  "accueil",
  "contact",
  "horaires",
  "menu",
  "services",
  "apropos",
  "propos",
  "rendez",
  "vous",
  "dentaire",
  "medical",
  "veterinaire",
  "vet",
  "beaute",
  "coiffure"
]);

function cleanCandidateName(raw: string): string | null {
  const cleaned = raw
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[|•·–—:,;()[\]{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length < 4 || cleaned.length > 48) return null;
  if (/\d/.test(cleaned)) return null;

  const words = cleaned.split(" ").filter(Boolean);
  if (words.length < 2 || words.length > 4) return null;

  const lowerWords = words.map((w) =>
    w
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
  );

  if (lowerWords.every((w) => NOISE_WORDS.has(w))) return null;
  if (lowerWords.some((w) => w === "http" || w === "www" || w.endsWith(".ma") || w.endsWith(".com"))) {
    return null;
  }

  return cleaned;
}

export function extractDecisionMakerName(
  htmlOrText: string,
  businessName?: string
): string | null {
  if (!htmlOrText || htmlOrText.trim().length === 0) return null;

  const normalizedBusiness = businessName?.trim().toLowerCase() ?? "";

  if (htmlOrText.includes("<")) {
    const $ = cheerio.load(htmlOrText);

    // 1. Check Schema.org JSON-LD Person / founder / physician / employee
    const jsonLdScripts = $('script[type="application/ld+json"]')
      .map((_, el) => $(el).text())
      .get();

    for (const rawJson of jsonLdScripts) {
      try {
        const parsed = JSON.parse(rawJson) as unknown;
        const queue: unknown[] = Array.isArray(parsed) ? [...parsed] : [parsed];
        while (queue.length > 0) {
          const item = queue.shift();
          if (!item || typeof item !== "object") continue;
          const obj = item as Record<string, unknown>;
          const typeVal = String(obj["@type"] ?? "").toLowerCase();
          if (
            (typeVal.includes("person") || typeVal.includes("physician")) &&
            typeof obj.name === "string"
          ) {
            const candidate = cleanCandidateName(obj.name);
            if (candidate && candidate.toLowerCase() !== normalizedBusiness) {
              return candidate;
            }
          }
          for (const key of ["founder", "founders", "author", "employee", "member", "@graph"]) {
            const nested = obj[key];
            if (Array.isArray(nested)) {
              queue.push(...nested);
            } else if (nested && typeof nested === "object") {
              queue.push(nested);
            }
          }
        }
      } catch {
        // Ignore invalid JSON-LD
      }
    }
  }

  const plainText = htmlOrText.includes("<")
    ? cheerio.load(htmlOrText).text().replace(/\s+/g, " ")
    : htmlOrText.replace(/\s+/g, " ");

  // 2. French doctor/professor patterns (Dr. / Docteur / Pr.)
  const drMatch = plainText.match(
    /\b(?:Dr\.?|Docteur|Pr\.?|Professeur)\s+([A-ZÀ-Ÿ][a-zà-ÿ'-]{2,}(?:\s+[A-ZÀ-Ÿ][a-zà-ÿ'-]{2,}){1,2})/
  );
  if (drMatch?.[1]) {
    const candidate = cleanCandidateName(drMatch[1]);
    if (candidate) {
      const prefix = drMatch[0].startsWith("Pr") ? "Pr." : "Dr.";
      return `${prefix} ${candidate}`;
    }
  }

  // 3. Explicit Manager / Founder / CEO label
  const managerMatch = plainText.match(
    /\b(?:Gérant|Gerant|Directeur|Fondateur|Responsable)\s*(?::|-)\s*([A-ZÀ-Ÿ][a-zà-ÿ'-]{2,}(?:\s+[A-ZÀ-Ÿ][a-zà-ÿ'-]{2,}){1,2})/
  );
  if (managerMatch?.[1]) {
    const candidate = cleanCandidateName(managerMatch[1]);
    if (candidate && candidate.toLowerCase() !== normalizedBusiness) {
      return candidate;
    }
  }

  // 4. Arabic honorific patterns
  const arMatch = plainText.match(
    /(?:الدكتور|الدكتورة|دكتور|دكتورة|الأستاذ|الأستاذة|المدير|المسير)\s+([\u0600-\u06FF]{2,}(?:\s+[\u0600-\u06FF]{2,}){1,2})/
  );
  if (arMatch?.[0] && arMatch[1]) {
    const candidate = cleanCandidateName(arMatch[1]);
    if (candidate) {
      const fullTitle = arMatch[0].trim();
      return fullTitle.length <= 48 ? fullTitle : candidate;
    }
  }

  return null;
}
