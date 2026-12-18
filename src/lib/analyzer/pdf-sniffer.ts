import zlib from "node:zlib";
import { normalizeMoroccanPhone, type NormalizedMoroccanPhone } from "@/lib/dedup/normalize";
import { isBusinessEmail } from "@/lib/extractors/contacts";
import { resilientFetch } from "@/lib/scraper/http-client";

export interface PdfExtractedContacts {
  readonly phones: readonly NormalizedMoroccanPhone[];
  readonly emails: readonly string[];
  readonly textSnippet: string;
}

function decodePdfStrings(rawChunk: string): string {
  const parts: string[] = [];
  const tjMatches = rawChunk.matchAll(/\(([^()]{2,200})\)\s*Tj/g);
  for (const m of tjMatches) {
    if (m[1]) {
      parts.push(
        m[1]
          .replace(/\\\(/g, "(")
          .replace(/\\\)/g, ")")
          .replace(/\\n/g, " ")
      );
    }
  }
  const readableRuns = rawChunk.match(/[A-Za-z0-9@._:+/\-\s]{6,120}/g);
  if (readableRuns) {
    parts.push(...readableRuns);
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

export function extractContactsFromPublicPdfBuffer(buf: Buffer): PdfExtractedContacts {
  const maxInspect = buf.subarray(0, 1_500_000);
  const latin = maxInspect.toString("latin1");
  const textFragments: string[] = [decodePdfStrings(latin)];

  // Inflate compressed PDF FlateDecode streams cleanly without native deps
  let streamCount = 0;
  let searchPos = 0;
  while (streamCount < 24) {
    const streamIdx = latin.indexOf("stream", searchPos);
    if (streamIdx === -1) break;
    const endIdx = latin.indexOf("endstream", streamIdx + 6);
    if (endIdx === -1) break;

    let dataStart = streamIdx + 6;
    if (latin[dataStart] === "\r" && latin[dataStart + 1] === "\n") {
      dataStart += 2;
    } else if (latin[dataStart] === "\n" || latin[dataStart] === "\r") {
      dataStart += 1;
    }

    const slice = maxInspect.subarray(dataStart, endIdx);
    if (slice.length > 8 && slice.length < 400_000) {
      try {
        const inflated = zlib.inflateSync(slice);
        textFragments.push(decodePdfStrings(inflated.toString("latin1")));
      } catch {
        // Ignore non-zlib or encrypted stream blocks
      }
    }

    streamCount += 1;
    searchPos = endIdx + 9;
  }

  const combinedText = textFragments.join(" ").replace(/\s+/g, " ").trim();
  const phoneMap = new Map<string, NormalizedMoroccanPhone>();
  const emailSet = new Set<string>();

  const phoneMatches = combinedText.match(
    /(?:(?:\+|00)\s?212|0)\s?[567](?:[\s.-]?\d{2}){4}\b|\b0[567]\d{8}\b/g
  );
  if (phoneMatches) {
    for (const rawPhone of phoneMatches) {
      const norm = normalizeMoroccanPhone(rawPhone);
      if (norm && !phoneMap.has(norm.e164)) {
        phoneMap.set(norm.e164, norm);
      }
    }
  }

  const emailMatches = combinedText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g);
  if (emailMatches) {
    for (const rawEmail of emailMatches) {
      const lower = rawEmail.toLowerCase();
      if (isBusinessEmail(lower)) {
        emailSet.add(lower);
      }
    }
  }

  return {
    phones: Array.from(phoneMap.values()),
    emails: Array.from(emailSet),
    textSnippet: combinedText.slice(0, 500)
  };
}

export async function inspectPublicPdfLinksFromSite(
  pdfUrls: readonly string[]
): Promise<{
  readonly phones: readonly NormalizedMoroccanPhone[];
  readonly emails: readonly string[];
}> {
  const phoneMap = new Map<string, NormalizedMoroccanPhone>();
  const emailSet = new Set<string>();

  for (const pdfUrl of pdfUrls.slice(0, 2)) {
    const res = await resilientFetch(pdfUrl, {
      enforceRobots: true,
      acceptNonHtml: true,
      timeoutMs: 7000,
      minDelayMs: 400,
      maxRetries: 0
    });
    if (!res.ok || !res.body) continue;

    // resilientFetch returns utf-8 text string; skip huge files cleanly
    if (res.body.length > 1_200_000) continue;
    const parsed = extractContactsFromPublicPdfBuffer(Buffer.from(res.body, "latin1"));
    for (const p of parsed.phones) {
      if (!phoneMap.has(p.e164)) phoneMap.set(p.e164, p);
    }
    for (const em of parsed.emails) {
      emailSet.add(em);
    }
  }

  return {
    phones: Array.from(phoneMap.values()),
    emails: Array.from(emailSet)
  };
}
