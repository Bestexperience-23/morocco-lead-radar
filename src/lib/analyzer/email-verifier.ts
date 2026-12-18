import "server-only";
import type { MxRecord } from "node:dns";
import dns from "node:dns/promises";

export interface EmailInfraResult {
  readonly valid: boolean | null;
  readonly provider: string | null;
}

const FREE_WEBMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.fr",
  "hotmail.com",
  "hotmail.fr",
  "outlook.com",
  "outlook.fr",
  "live.com",
  "icloud.com",
  "menara.ma",
  "iam.net.ma"
]);

const infraCache = new Map<string, EmailInfraResult>();

function classifyMxHost(records: readonly MxRecord[], emailDomain: string): string {
  if (FREE_WEBMAIL_DOMAINS.has(emailDomain)) {
    return "Free Webmail";
  }

  const exchanges = records.map((r) => r.exchange.toLowerCase()).join(" ");
  if (exchanges.includes("google.com") || exchanges.includes("googlemail.com")) {
    return "Google Workspace";
  }
  if (exchanges.includes("outlook.com") || exchanges.includes("protection.outlook.com")) {
    return "Microsoft 365";
  }
  if (exchanges.includes("zoho.")) {
    return "Zoho Mail";
  }
  if (exchanges.includes("ovh.")) {
    return "OVH Mail";
  }
  if (exchanges.includes("cloudflare.net")) {
    return "Cloudflare Email";
  }
  return "Pro / Local Mail";
}

export async function inspectEmailInfrastructure(
  email: string | null | undefined
): Promise<EmailInfraResult> {
  if (!email) return { valid: null, provider: null };
  const parts = email.trim().toLowerCase().split("@");
  if (parts.length !== 2) return { valid: false, provider: null };
  const domain = parts[1];
  if (!domain || !domain.includes(".")) return { valid: false, provider: null };

  if (infraCache.has(domain)) {
    return infraCache.get(domain) ?? { valid: null, provider: null };
  }

  const timer = new Promise<null>((resolve) => {
    setTimeout(() => resolve(null), 3500);
  });

  try {
    const mxRecords = await Promise.race([dns.resolveMx(domain), timer]);
    if (!mxRecords) {
      const unknownRes: EmailInfraResult = {
        valid: null,
        provider: FREE_WEBMAIL_DOMAINS.has(domain) ? "Free Webmail" : null
      };
      infraCache.set(domain, unknownRes);
      return unknownRes;
    }

    const hasExchange = Array.isArray(mxRecords) && mxRecords.some((r) => Boolean(r.exchange));
    const result: EmailInfraResult = {
      valid: hasExchange,
      provider: hasExchange ? classifyMxHost(mxRecords, domain) : null
    };
    infraCache.set(domain, result);
    return result;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENODATA" || code === "ENOTFOUND" || code === "NXDOMAIN") {
      const invalidRes: EmailInfraResult = { valid: false, provider: null };
      infraCache.set(domain, invalidRes);
      return invalidRes;
    }
    const nullRes: EmailInfraResult = {
      valid: null,
      provider: FREE_WEBMAIL_DOMAINS.has(domain) ? "Free Webmail" : null
    };
    infraCache.set(domain, nullRes);
    return nullRes;
  }
}

export async function verifyEmailMx(email: string | null | undefined): Promise<boolean | null> {
  const res = await inspectEmailInfrastructure(email);
  return res.valid;
}

export function clearMxCache(): void {
  infraCache.clear();
}
