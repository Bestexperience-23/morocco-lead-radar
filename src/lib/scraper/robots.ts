import "server-only";
import robotsParser from "robots-parser";
import { getAppEnv } from "@/lib/config/env";

interface CachedRobots {
  readonly fetchedAt: number;
  readonly allowAll: boolean;
  readonly disallowAll: boolean;
  readonly parser: ReturnType<typeof robotsParser> | null;
  readonly crawlDelayMs: number | null;
  readonly reason: string;
}

export interface RobotsCheckResult {
  readonly allowed: boolean;
  readonly crawlDelayMs: number | null;
  readonly reason: string;
}

const ROBOTS_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const robotsCache = new Map<string, CachedRobots>();

export async function checkRobotsTxt(
  targetUrl: string,
  userAgentOverride?: string
): Promise<RobotsCheckResult> {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(targetUrl);
  } catch {
    return {
      allowed: false,
      crawlDelayMs: null,
      reason: "Invalid target URL"
    };
  }

  const origin = parsedUrl.origin;
  const userAgent = userAgentOverride ?? getAppEnv().SCRAPER_USER_AGENT;
  const now = Date.now();
  const cached = robotsCache.get(origin);

  let entry: CachedRobots;
  if (cached && now - cached.fetchedAt < ROBOTS_CACHE_TTL_MS) {
    entry = cached;
  } else {
    entry = await fetchAndParseRobots(origin, userAgent);
    robotsCache.set(origin, entry);
  }

  if (entry.disallowAll) {
    return {
      allowed: false,
      crawlDelayMs: entry.crawlDelayMs,
      reason: entry.reason
    };
  }

  if (entry.allowAll || !entry.parser) {
    return {
      allowed: true,
      crawlDelayMs: entry.crawlDelayMs,
      reason: entry.reason
    };
  }

  const allowed = entry.parser.isAllowed(targetUrl, userAgent) ?? true;
  const crawlDelaySec = entry.parser.getCrawlDelay(userAgent);
  const crawlDelayMs =
    typeof crawlDelaySec === "number" && Number.isFinite(crawlDelaySec) && crawlDelaySec > 0
      ? Math.min(Math.round(crawlDelaySec * 1000), 30000)
      : entry.crawlDelayMs;

  return {
    allowed,
    crawlDelayMs,
    reason: allowed ? "Allowed by robots.txt" : "Disallowed by robots.txt"
  };
}

async function fetchAndParseRobots(origin: string, userAgent: string): Promise<CachedRobots> {
  const robotsUrl = `${origin}/robots.txt`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch(robotsUrl, {
      method: "GET",
      headers: {
        "User-Agent": userAgent,
        Accept: "text/plain,*/*;q=0.8"
      },
      signal: controller.signal,
      redirect: "follow"
    });

    if (response.status === 404 || response.status === 410) {
      return {
        fetchedAt: Date.now(),
        allowAll: true,
        disallowAll: false,
        parser: null,
        crawlDelayMs: null,
        reason: "No robots.txt found (HTTP 404/410)"
      };
    }

    if (response.status === 401 || response.status === 403) {
      return {
        fetchedAt: Date.now(),
        allowAll: false,
        disallowAll: true,
        parser: null,
        crawlDelayMs: null,
        reason: `robots.txt denied access (HTTP ${response.status})`
      };
    }

    if (!response.ok) {
      return {
        fetchedAt: Date.now(),
        allowAll: true,
        disallowAll: false,
        parser: null,
        crawlDelayMs: 3000,
        reason: `robots.txt returned HTTP ${response.status}; applying cautious delay`
      };
    }

    const text = await response.text();
    const parser = robotsParser(robotsUrl, text);
    const delaySec = parser.getCrawlDelay(userAgent);

    return {
      fetchedAt: Date.now(),
      allowAll: false,
      disallowAll: false,
      parser,
      crawlDelayMs:
        typeof delaySec === "number" && Number.isFinite(delaySec) && delaySec > 0
          ? Math.min(Math.round(delaySec * 1000), 30000)
          : null,
      reason: "Parsed robots.txt"
    };
  } catch {
    return {
      fetchedAt: Date.now(),
      allowAll: true,
      disallowAll: false,
      parser: null,
      crawlDelayMs: 2500,
      reason: "robots.txt unreachable; applying cautious rate limit"
    };
  } finally {
    clearTimeout(timer);
  }
}

export function clearRobotsCache(): void {
  robotsCache.clear();
}
