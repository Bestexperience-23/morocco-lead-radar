export function applyWhatsappSpintax(text: string, seedInput: number | string = 1): string {
  let hash = 0;
  const seedStr = String(seedInput);
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }

  let step = 0;
  return text.replace(/\{([^{}]+?\|[^{}]+?)\}/g, (_, inner: string) => {
    const options = inner
      .split("|")
      .map((s) => s.trim())
      .filter(Boolean);
    if (options.length === 0) return "";
    step += 1;
    const idx = (hash + step * 7) % options.length;
    return options[idx] ?? options[0] ?? "";
  });
}

const DARIJA_GREETINGS = ["السلام عليكم", "تحية طيبة", "أهلاً بكم"] as const;
const FRENCH_GREETINGS = ["Bonjour", "Bonjour et excellents vœux", "Salutations professionnelles"] as const;
const ARABIC_GREETINGS = ["السلام عليكم", "تحية طيبة", "أهلاً وسهلاً"] as const;

export function polishOutreachMessage(raw: string): string {
  let cleaned = raw
    .replace(/\(\s*\(/g, "(")
    .replace(/\)\s*\)/g, ")")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // Never allow duplicate "تبارك الله" or duplicate opening expressions in one message
  let seenTbark = false;
  cleaned = cleaned.replace(/تبارك الله(?:\s+عليكم)?[،,.!]?\s*/g, (match) => {
    if (!seenTbark) {
      seenTbark = true;
      return match;
    }
    return "";
  });

  // Deduplicate adjacent identical phrases separated by comma/period/space
  cleaned = cleaned.replace(
    /([\u0600-\u06FFa-zA-Z]{4,}(?:\s+[\u0600-\u06FFa-zA-Z]{3,}){1,3})\s*[،,.]\s*\1/g,
    "$1"
  );

  return cleaned.replace(/\n[ \t]+/g, "\n").replace(/[ \t]{2,}/g, " ").trim();
}

export function injectAntiBanVariation(
  message: string,
  leadId: number,
  language: "darija" | "french" | "arabic",
  salt = 0
): string {
  const seed = leadId + salt;
  const spun = applyWhatsappSpintax(message, seed);

  // If the message didn't contain explicit spintax, softly rotate the opening salutation
  const hadSpintax = spun !== message;
  const pick = <T,>(arr: readonly T[]): T => arr[Math.abs(seed) % arr.length] ?? arr[0]!;

  let varied = spun;
  if (!hadSpintax) {
    if (language === "french" && spun.startsWith("Bonjour ")) {
      varied = `${pick(FRENCH_GREETINGS)} ${spun.slice("Bonjour ".length)}`;
    } else if (language === "arabic" && spun.startsWith("السلام عليكم ")) {
      varied = `${pick(ARABIC_GREETINGS)} ${spun.slice("السلام عليكم ".length)}`;
    } else if (language === "darija" && spun.startsWith("السلام عليكم ")) {
      varied = `${pick(DARIJA_GREETINGS)} ${spun.slice("السلام عليكم ".length)}`;
    }
  }

  return polishOutreachMessage(varied);
}
