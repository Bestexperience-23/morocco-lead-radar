import "server-only";
import * as cheerio from "cheerio";
import { resilientFetch } from "@/lib/scraper/http-client";
import type { SocialPresence } from "@/lib/types/lead";

async function probePublicSocialProfile(
  url: string | null
): Promise<{ reachable: boolean | null; title: string | null }> {
  if (!url) {
    return { reachable: null, title: null };
  }

  // Respect robots.txt strictly; social platforms often disallow automated crawlers in robots.txt,
  // in which case we keep the discovered URL and mark reachability as null (unverified due to robots policy).
  const res = await resilientFetch(url, {
    timeoutMs: 8000,
    maxRetries: 0,
    enforceRobots: true,
    maxBytes: 512 * 1024
  });

  if (!res.ok) {
    if (res.reason === "robots_disallowed") {
      return { reachable: null, title: null };
    }
    if (res.reason === "http_error" && res.status === 404) {
      return { reachable: false, title: null };
    }
    return { reachable: null, title: null };
  }

  const $ = cheerio.load(res.body);
  const ogTitle = $('meta[property="og:title"]').attr("content")?.trim();
  const titleTag = $("title").text().trim();
  const resolvedTitle = ogTitle || titleTag || null;

  return {
    reachable: true,
    title: resolvedTitle ? resolvedTitle.slice(0, 120) : null
  };
}

export async function checkSocialPresence(input: {
  instagramUrl: string | null;
  facebookUrl: string | null;
}): Promise<SocialPresence> {
  const [ig, fb] = await Promise.all([
    probePublicSocialProfile(input.instagramUrl),
    probePublicSocialProfile(input.facebookUrl)
  ]);

  return {
    instagramUrl: input.instagramUrl,
    instagramReachable: ig.reachable,
    instagramTitle: ig.title,
    facebookUrl: input.facebookUrl,
    facebookReachable: fb.reachable,
    facebookTitle: fb.title
  };
}
