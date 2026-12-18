import "server-only";
import net from "node:net";
import tls from "node:tls";
import type { DomainIntel } from "@/lib/types/lead";

const domainIntelCache = new Map<string, DomainIntel>();

const SHARED_PLATFORM_ROOT_DOMAINS = new Set([
  "google.com",
  "google.ma",
  "google.fr",
  "goo.gl",
  "wixsite.com",
  "wordpress.com",
  "blogspot.com",
  "linktr.ee",
  "canva.site",
  "facebook.com",
  "instagram.com",
  "dabadoc.com",
  "goafricaonline.com",
  "telecontact.ma",
  "annuaire-gratuit.ma"
]);

function getRootDomain(hostname: string): string {
  const clean = hostname.toLowerCase().replace(/^www\./, "").trim();
  const parts = clean.split(".").filter(Boolean);
  if (parts.length <= 2) {
    return clean;
  }
  // Keep common Moroccan two-label ccTLD suffixes like .co.ma, .net.ma, .org.ma, .ac.ma, .gov.ma
  const last = parts[parts.length - 1] ?? "";
  const secondLast = parts[parts.length - 2] ?? "";
  if (
    last === "ma" &&
    ["co", "net", "org", "ac", "gov", "press"].includes(secondLast) &&
    parts.length >= 3
  ) {
    return parts.slice(-3).join(".");
  }
  return parts.slice(-2).join(".");
}

function queryWhoisTcp(host: string, query: string, timeoutMs = 5500): Promise<string> {
  return new Promise((resolve) => {
    let settled = false;
    let output = "";

    const finish = (text: string) => {
      if (!settled) {
        settled = true;
        resolve(text);
      }
    };

    const socket = net.createConnection({ host, port: 43 });
    socket.setTimeout(timeoutMs);

    socket.on("connect", () => {
      socket.write(`${query}\r\n`);
    });

    socket.on("data", (chunk: Buffer) => {
      output += chunk.toString("utf8");
      if (output.length > 64 * 1024) {
        socket.destroy();
        finish(output);
      }
    });

    socket.on("end", () => finish(output));
    socket.on("timeout", () => {
      socket.destroy();
      finish(output);
    });
    socket.on("error", () => finish(""));
  });
}

function parseIsoDateSafe(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/\s*\(.*?\)\s*$/, "");
  const ms = Date.parse(cleaned);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

function extractWhoisField(text: string, labels: readonly string[]): string | null {
  for (const label of labels) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = text.match(new RegExp(`^\\s*${escaped}\\s*:\\s*(.+)$`, "im"));
    if (match && match[1]) {
      const value = match[1].trim();
      if (value) return value;
    }
  }
  return null;
}

async function queryRdapDomain(
  domain: string
): Promise<{
  createdAt: string | null;
  expiresAt: string | null;
  registrar: string | null;
} | null> {
  const tld = domain.split(".").pop()?.toLowerCase() ?? "";
  let rdapUrl: string | null = null;

  if (tld === "com") {
    rdapUrl = `https://rdap.verisign.com/com/v1/domain/${encodeURIComponent(domain)}`;
  } else if (tld === "net") {
    rdapUrl = `https://rdap.verisign.com/net/v1/domain/${encodeURIComponent(domain)}`;
  } else if (tld === "org") {
    rdapUrl = `https://rdap.publicinterestregistry.org/rdap/domain/${encodeURIComponent(domain)}`;
  } else if (tld === "fr") {
    rdapUrl = `https://rdap.nic.fr/domain/${encodeURIComponent(domain)}`;
  }

  if (!rdapUrl) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const res = await fetch(rdapUrl, {
      headers: {
        "User-Agent": "MoroccoLeadRadar/1.0",
        Accept: "application/rdap+json, application/json"
      },
      signal: controller.signal
    });
    if (!res.ok) return null;

    const json = (await res.json()) as {
      events?: Array<{ eventAction?: string; eventDate?: string }>;
      entities?: Array<{
        roles?: string[];
        vcardArray?: [string, Array<[string, Record<string, unknown>, string, unknown]>];
      }>;
    };

    let createdAt: string | null = null;
    let expiresAt: string | null = null;
    for (const ev of json.events ?? []) {
      if (ev.eventAction === "registration") {
        createdAt = parseIsoDateSafe(ev.eventDate);
      } else if (ev.eventAction === "expiration") {
        expiresAt = parseIsoDateSafe(ev.eventDate);
      }
    }

    let registrar: string | null = null;
    const regEntity = (json.entities ?? []).find((e) =>
      (e.roles ?? []).includes("registrar")
    );
    if (regEntity?.vcardArray?.[1]) {
      const fnRow = regEntity.vcardArray[1].find((row) => row[0] === "fn");
      if (fnRow && typeof fnRow[3] === "string") {
        registrar = fnRow[3].trim();
      }
    }

    return { createdAt, expiresAt, registrar };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function queryWhoisRegistration(domain: string): Promise<{
  createdAt: string | null;
  expiresAt: string | null;
  registrar: string | null;
}> {
  const tld = domain.split(".").pop()?.toLowerCase() ?? "";

  if (tld === "ma") {
    const raw = await queryWhoisTcp("whois.registre.ma", domain);
    return {
      createdAt: parseIsoDateSafe(
        extractWhoisField(raw, ["Creation Date", "Created On"])
      ),
      expiresAt: parseIsoDateSafe(
        extractWhoisField(raw, [
          "Registry Expiry Date",
          "Registrar Registration Expiration Date",
          "Expiration Date"
        ])
      ),
      registrar: extractWhoisField(raw, ["Registrar"])
    };
  }

  // Try authoritative RDAP first for .com/.net/.org/.fr
  const rdap = await queryRdapDomain(domain);
  if (rdap && (rdap.createdAt || rdap.expiresAt || rdap.registrar)) {
    return rdap;
  }

  // Fallback to WHOIS TCP port 43
  let whoisServer = "whois.iana.org";
  if (tld === "com" || tld === "net") whoisServer = "whois.verisign-grs.com";
  else if (tld === "org") whoisServer = "whois.pir.org";
  else if (tld === "info") whoisServer = "whois.afilias.net";
  else if (tld === "io") whoisServer = "whois.nic.io";

  let raw = await queryWhoisTcp(whoisServer, domain);
  if (whoisServer === "whois.iana.org") {
    const refer = extractWhoisField(raw, ["refer"]);
    if (refer) {
      raw = await queryWhoisTcp(refer, domain);
    }
  }

  return {
    createdAt: parseIsoDateSafe(
      extractWhoisField(raw, ["Creation Date", "Created On", "Registration Time"])
    ),
    expiresAt: parseIsoDateSafe(
      extractWhoisField(raw, [
        "Registry Expiry Date",
        "Registrar Registration Expiration Date",
        "Expiration Date",
        "Expiry Date"
      ])
    ),
    registrar: extractWhoisField(raw, ["Registrar", "Sponsoring Registrar"])
  };
}

function inspectSslCertificate(
  hostname: string,
  timeoutMs = 4500
): Promise<{
  sslExpiresAt: string | null;
  sslDaysRemaining: number | null;
  sslValid: boolean | null;
  sslIssuer: string | null;
}> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (res: {
      sslExpiresAt: string | null;
      sslDaysRemaining: number | null;
      sslValid: boolean | null;
      sslIssuer: string | null;
    }) => {
      if (!settled) {
        settled = true;
        resolve(res);
      }
    };

    const socket = tls.connect(
      {
        host: hostname,
        port: 443,
        servername: hostname,
        rejectUnauthorized: false,
        timeout: timeoutMs
      },
      () => {
        try {
          const cert = socket.getPeerCertificate();
          const valid = socket.authorized;
          const sslExpiresAt = cert.valid_to ? parseIsoDateSafe(cert.valid_to) : null;
          const sslDaysRemaining = sslExpiresAt
            ? Math.ceil((Date.parse(sslExpiresAt) - Date.now()) / (1000 * 60 * 60 * 24))
            : null;
          const issuerOrg =
            cert.issuer && typeof cert.issuer.O === "string"
              ? cert.issuer.O
              : cert.issuer && typeof cert.issuer.CN === "string"
                ? cert.issuer.CN
                : null;

          socket.destroy();
          finish({
            sslExpiresAt,
            sslDaysRemaining,
            sslValid: valid && (sslDaysRemaining === null || sslDaysRemaining > 0),
            sslIssuer: issuerOrg
          });
        } catch {
          socket.destroy();
          finish({
            sslExpiresAt: null,
            sslDaysRemaining: null,
            sslValid: false,
            sslIssuer: null
          });
        }
      }
    );

    socket.on("timeout", () => {
      socket.destroy();
      finish({
        sslExpiresAt: null,
        sslDaysRemaining: null,
        sslValid: null,
        sslIssuer: null
      });
    });

    socket.on("error", () => {
      finish({
        sslExpiresAt: null,
        sslDaysRemaining: null,
        sslValid: false,
        sslIssuer: null
      });
    });
  });
}

export async function inspectDomainIntelligence(
  domainOrUrl: string | null | undefined,
  copyrightYear: number | null,
  isWebsiteWeakOrBroken: boolean
): Promise<DomainIntel | null> {
  if (!domainOrUrl) return null;

  let hostname: string;
  try {
    hostname = domainOrUrl.includes("://")
      ? new URL(domainOrUrl).hostname.toLowerCase()
      : domainOrUrl.toLowerCase().trim();
  } catch {
    return null;
  }

  if (!hostname || !hostname.includes(".")) return null;
  const rootDomain = getRootDomain(hostname);
  if (SHARED_PLATFORM_ROOT_DOMAINS.has(rootDomain)) {
    return null;
  }

  const cached = domainIntelCache.get(rootDomain);
  const currentYear = new Date().getFullYear();

  if (cached) {
    const computedAbandoned = computeAbandonedFlag(
      cached.ageBucket,
      copyrightYear,
      isWebsiteWeakOrBroken,
      currentYear
    );
    return {
      ...cached,
      copyrightYear: copyrightYear ?? cached.copyrightYear,
      isAbandonedSite: computedAbandoned
    };
  }

  const [regInfo, sslInfo] = await Promise.all([
    queryWhoisRegistration(rootDomain),
    inspectSslCertificate(hostname.replace(/^www\./, ""))
  ]);

  let ageYears: number | null = null;
  let ageBucket: DomainIntel["ageBucket"] = "unknown";
  if (regInfo.createdAt) {
    const diffYears =
      (Date.now() - Date.parse(regInfo.createdAt)) / (1000 * 60 * 60 * 24 * 365.25);
    if (Number.isFinite(diffYears) && diffYears >= 0) {
      ageYears = Math.round(diffYears * 10) / 10;
      ageBucket = ageYears < 1 ? "new" : ageYears < 4 ? "established" : "veteran";
    }
  }

  let daysUntilExpiry: number | null = null;
  if (regInfo.expiresAt) {
    const days = Math.ceil(
      (Date.parse(regInfo.expiresAt) - Date.now()) / (1000 * 60 * 60 * 24)
    );
    if (Number.isFinite(days)) {
      daysUntilExpiry = days;
    }
  }

  const expiringSoon = daysUntilExpiry !== null && daysUntilExpiry <= 60;
  const sslExpiringSoon =
    sslInfo.sslDaysRemaining !== null && sslInfo.sslDaysRemaining <= 30;
  const isAbandonedSite = computeAbandonedFlag(
    ageBucket,
    copyrightYear,
    isWebsiteWeakOrBroken,
    currentYear
  );

  const intel: DomainIntel = {
    checkedAt: new Date().toISOString(),
    rootDomain,
    createdAt: regInfo.createdAt,
    expiresAt: regInfo.expiresAt,
    ageYears,
    ageBucket,
    daysUntilExpiry,
    expiringSoon,
    registrar: regInfo.registrar,
    sslExpiresAt: sslInfo.sslExpiresAt,
    sslDaysRemaining: sslInfo.sslDaysRemaining,
    sslValid: sslInfo.sslValid,
    sslExpiringSoon,
    sslIssuer: sslInfo.sslIssuer,
    copyrightYear,
    isAbandonedSite
  };

  domainIntelCache.set(rootDomain, intel);
  return intel;
}

function computeAbandonedFlag(
  ageBucket: DomainIntel["ageBucket"],
  copyrightYear: number | null,
  isWebsiteWeakOrBroken: boolean,
  currentYear: number
): boolean {
  if (copyrightYear !== null && currentYear - copyrightYear >= 3 && isWebsiteWeakOrBroken) {
    return true;
  }
  if (ageBucket === "veteran" && isWebsiteWeakOrBroken && copyrightYear !== null && currentYear - copyrightYear >= 2) {
    return true;
  }
  return false;
}

export function extractCopyrightYearFromHtml(visibleText: string): number | null {
  const currentYear = new Date().getFullYear();
  const matches = [
    ...visibleText.matchAll(
      /(?:©|&copy;|copyright|tous droits réservés|all rights reserved)[^0-9]{0,24}(20\d{2})(?:\s*[-–]\s*(20\d{2}))?/gi
    )
  ];

  let latestYear: number | null = null;
  for (const m of matches) {
    const candidate = Number(m[2] ?? m[1]);
    if (
      Number.isInteger(candidate) &&
      candidate >= 2005 &&
      candidate <= currentYear
    ) {
      if (latestYear === null || candidate > latestYear) {
        latestYear = candidate;
      }
    }
  }
  return latestYear;
}

export function clearDomainIntelCache(): void {
  domainIntelCache.clear();
}
