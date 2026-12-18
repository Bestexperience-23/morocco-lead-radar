import "server-only";
import http from "node:http";
import https from "node:https";
import { ProxyAgent, fetch as undiciFetch, type Dispatcher } from "undici";
import { SocksProxyAgent } from "socks-proxy-agent";
import { getAppEnv } from "@/lib/config/env";
import { getProxyPool, type ProxyEntry } from "@/lib/scraper/proxy-pool";
import { getRateLimiter } from "@/lib/scraper/rate-limiter";
import { checkRobotsTxt } from "@/lib/scraper/robots";

export interface HttpFetchOptions {
  readonly method?: "GET" | "POST";
  readonly headers?: Record<string, string>;
  readonly body?: string;
  readonly timeoutMs?: number;
  readonly maxRetries?: number;
  readonly enforceRobots?: boolean;
  readonly minDelayMs?: number;
  readonly maxBytes?: number;
  readonly acceptNonHtml?: boolean;
}

export type HttpFetchResult =
  | {
      readonly ok: true;
      readonly status: number;
      readonly finalUrl: string;
      readonly headers: Record<string, string>;
      readonly body: string;
      readonly ttfbMs: number;
      readonly elapsedMs: number;
      readonly proxyUsed: string | null;
    }
  | {
      readonly ok: false;
      readonly reason:
        | "invalid_url"
        | "robots_disallowed"
        | "circuit_open"
        | "http_error"
        | "timeout"
        | "network_error"
        | "non_html"
        | "too_large";
      readonly status?: number;
      readonly message: string;
      readonly elapsedMs: number;
    };

interface CircuitState {
  consecutiveFailures: number;
  openUntil: number;
}

const CIRCUIT_FAILURE_THRESHOLD = 4;
const CIRCUIT_OPEN_DURATION_MS = 2 * 60 * 1000;
const hostCircuits = new Map<string, CircuitState>();
const proxyAgentCache = new Map<string, ProxyAgent>();

function getHttpProxyAgent(proxyUrl: string): ProxyAgent {
  const existing = proxyAgentCache.get(proxyUrl);
  if (existing) {
    return existing;
  }
  const agent = new ProxyAgent(proxyUrl);
  proxyAgentCache.set(proxyUrl, agent);
  return agent;
}

function isCircuitOpen(hostname: string): boolean {
  const state = hostCircuits.get(hostname);
  if (!state) return false;
  if (state.openUntil > Date.now()) {
    return true;
  }
  if (state.openUntil !== 0 && state.openUntil <= Date.now()) {
    state.consecutiveFailures = 0;
    state.openUntil = 0;
  }
  return false;
}

function recordHostSuccess(hostname: string): void {
  hostCircuits.delete(hostname);
}

function recordHostFailure(hostname: string): void {
  const state = hostCircuits.get(hostname) ?? { consecutiveFailures: 0, openUntil: 0 };
  state.consecutiveFailures += 1;
  if (state.consecutiveFailures >= CIRCUIT_FAILURE_THRESHOLD) {
    state.openUntil = Date.now() + CIRCUIT_OPEN_DURATION_MS;
  }
  hostCircuits.set(hostname, state);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(retryAfterHeader: string | undefined): number | null {
  if (!retryAfterHeader) return null;
  const seconds = Number(retryAfterHeader);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(seconds * 1000, 15000);
  }
  const targetTime = Date.parse(retryAfterHeader);
  if (Number.isFinite(targetTime)) {
    const delta = targetTime - Date.now();
    return delta > 0 ? Math.min(delta, 15000) : null;
  }
  return null;
}

async function fetchViaSocksProxy(
  targetUrl: string,
  proxyUrl: string,
  options: {
    method: "GET" | "POST";
    headers: Record<string, string>;
    body?: string;
    timeoutMs: number;
    maxBytes: number;
  }
): Promise<{
  status: number;
  finalUrl: string;
  headers: Record<string, string>;
  body: string;
  ttfbMs: number;
}> {
  const agent = new SocksProxyAgent(proxyUrl);
  const parsed = new URL(targetUrl);
  const startedAt = Date.now();

  return new Promise((resolve, reject) => {
    const client = parsed.protocol === "https:" ? https : http;
    const req = client.request(
      parsed,
      {
        method: options.method,
        headers: options.headers,
        agent,
        timeout: options.timeoutMs
      },
      (res) => {
        const ttfbMs = Date.now() - startedAt;
        const chunks: Buffer[] = [];
        let totalLength = 0;

        res.on("data", (chunk: Buffer) => {
          totalLength += chunk.length;
          if (totalLength > options.maxBytes) {
            req.destroy(new Error(`Response exceeded maxBytes (${options.maxBytes})`));
            return;
          }
          chunks.push(chunk);
        });

        res.on("end", () => {
          const normalizedHeaders: Record<string, string> = {};
          for (const [k, v] of Object.entries(res.headers)) {
            if (typeof v === "string") {
              normalizedHeaders[k.toLowerCase()] = v;
            } else if (Array.isArray(v)) {
              normalizedHeaders[k.toLowerCase()] = v.join(", ");
            }
          }
          resolve({
            status: res.statusCode ?? 0,
            finalUrl: targetUrl,
            headers: normalizedHeaders,
            body: Buffer.concat(chunks).toString("utf8"),
            ttfbMs
          });
        });

        res.on("error", reject);
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error("SOCKS request timed out"));
    });
    req.on("error", reject);

    if (options.body) {
      req.write(options.body);
    }
    req.end();
  });
}

async function singleAttempt(
  targetUrl: string,
  proxy: ProxyEntry | null,
  options: {
    method: "GET" | "POST";
    headers: Record<string, string>;
    body?: string;
    timeoutMs: number;
    maxBytes: number;
  }
): Promise<{
  status: number;
  finalUrl: string;
  headers: Record<string, string>;
  body: string;
  ttfbMs: number;
}> {
  if (proxy && (proxy.protocol === "socks4" || proxy.protocol === "socks5")) {
    return fetchViaSocksProxy(targetUrl, proxy.url, options);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs);
  const startedAt = Date.now();

  try {
    const dispatcher: Dispatcher | undefined = proxy ? getHttpProxyAgent(proxy.url) : undefined;
    const response = await undiciFetch(targetUrl, {
      method: options.method,
      headers: options.headers,
      body: options.body,
      signal: controller.signal,
      redirect: "follow",
      dispatcher
    });

    const ttfbMs = Date.now() - startedAt;
    const normalizedHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      normalizedHeaders[key.toLowerCase()] = value;
    });

    const reader = response.body?.getReader();
    if (!reader) {
      return {
        status: response.status,
        finalUrl: response.url || targetUrl,
        headers: normalizedHeaders,
        body: "",
        ttfbMs
      };
    }

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > options.maxBytes) {
          await reader.cancel();
          throw new Error(`Response exceeded maxBytes (${options.maxBytes})`);
        }
        chunks.push(value);
      }
    }

    const combined = Buffer.concat(chunks.map((c) => Buffer.from(c)));
    return {
      status: response.status,
      finalUrl: response.url || targetUrl,
      headers: normalizedHeaders,
      body: combined.toString("utf8"),
      ttfbMs
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function resilientFetch(
  targetUrl: string,
  options: HttpFetchOptions = {}
): Promise<HttpFetchResult> {
  const startedAt = Date.now();
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(targetUrl);
  } catch {
    return {
      ok: false,
      reason: "invalid_url",
      message: "Invalid URL format",
      elapsedMs: Date.now() - startedAt
    };
  }

  const env = getAppEnv();
  const hostname = parsedUrl.hostname.toLowerCase();

  if (isCircuitOpen(hostname)) {
    return {
      ok: false,
      reason: "circuit_open",
      message: `Circuit breaker temporarily open for ${hostname}`,
      elapsedMs: Date.now() - startedAt
    };
  }

  const enforceRobots = options.enforceRobots ?? true;
  let effectiveDelayMs = options.minDelayMs ?? env.SCRAPER_RATE_LIMIT_MS;

  if (enforceRobots) {
    const robots = await checkRobotsTxt(targetUrl, env.SCRAPER_USER_AGENT);
    if (!robots.allowed) {
      return {
        ok: false,
        reason: "robots_disallowed",
        message: `${robots.reason} (${targetUrl})`,
        elapsedMs: Date.now() - startedAt
      };
    }
    if (robots.crawlDelayMs !== null) {
      effectiveDelayMs = Math.max(effectiveDelayMs, robots.crawlDelayMs);
    }
  }

  const method = options.method ?? "GET";
  const timeoutMs = options.timeoutMs ?? 12000;
  const maxRetries = options.maxRetries ?? env.SCRAPER_MAX_RETRIES;
  const maxBytes = options.maxBytes ?? 2 * 1024 * 1024;
  const acceptNonHtml = options.acceptNonHtml ?? false;

  const headers: Record<string, string> = {
    "User-Agent": env.SCRAPER_USER_AGENT,
    Accept: acceptNonHtml
      ? "application/json,text/html,application/xhtml+xml,*/*;q=0.8"
      : "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "fr-MA,fr;q=0.9,ar-MA;q=0.8,en;q=0.7",
    ...options.headers
  };

  const rateLimiter = getRateLimiter();
  const proxyPool = getProxyPool();

  return rateLimiter.schedule(hostname, effectiveDelayMs, async (): Promise<HttpFetchResult> => {
    let lastErrorMessage = "Unknown error";

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const proxy = proxyPool.next();

      try {
        const res = await singleAttempt(targetUrl, proxy, {
          method,
          headers,
          body: options.body,
          timeoutMs,
          maxBytes
        });

        if (res.status === 429 || res.status >= 500) {
          if (proxy) {
            proxyPool.reportFailure(proxy.url);
          }
          lastErrorMessage = `HTTP ${res.status}`;
          if (attempt < maxRetries) {
            const retryAfter = parseRetryAfterMs(res.headers["retry-after"]);
            const backoffMs = retryAfter ?? Math.min(1000 * 2 ** attempt + Math.random() * 500, 12000);
            await sleep(backoffMs);
            continue;
          }
          recordHostFailure(hostname);
          return {
            ok: false,
            reason: "http_error",
            status: res.status,
            message: `HTTP ${res.status} from ${hostname}`,
            elapsedMs: Date.now() - startedAt
          };
        }

        if (res.status === 403 && proxy && attempt < maxRetries) {
          proxyPool.reportFailure(proxy.url);
          await sleep(750);
          continue;
        }

        if (res.status >= 400) {
          if (proxy) proxyPool.reportSuccess(proxy.url);
          return {
            ok: false,
            reason: "http_error",
            status: res.status,
            message: `HTTP ${res.status} from ${hostname}`,
            elapsedMs: Date.now() - startedAt
          };
        }

        const contentType = res.headers["content-type"] ?? "";
        if (
          !acceptNonHtml &&
          contentType &&
          !contentType.includes("text/html") &&
          !contentType.includes("application/xhtml+xml") &&
          !contentType.includes("text/plain")
        ) {
          if (proxy) proxyPool.reportSuccess(proxy.url);
          return {
            ok: false,
            reason: "non_html",
            status: res.status,
            message: `Unsupported content-type: ${contentType}`,
            elapsedMs: Date.now() - startedAt
          };
        }

        if (proxy) proxyPool.reportSuccess(proxy.url);
        recordHostSuccess(hostname);

        return {
          ok: true,
          status: res.status,
          finalUrl: res.finalUrl,
          headers: res.headers,
          body: res.body,
          ttfbMs: res.ttfbMs,
          elapsedMs: Date.now() - startedAt,
          proxyUsed: proxy?.maskedLabel ?? null
        };
      } catch (err) {
        if (proxy) {
          proxyPool.reportFailure(proxy.url);
        }
        const message = err instanceof Error ? err.message : String(err);
        lastErrorMessage = message;

        if (message.includes("exceeded maxBytes")) {
          return {
            ok: false,
            reason: "too_large",
            message,
            elapsedMs: Date.now() - startedAt
          };
        }

        if (attempt < maxRetries) {
          const backoffMs = Math.min(800 * 2 ** attempt + Math.random() * 400, 10000);
          await sleep(backoffMs);
          continue;
        }
      }
    }

    recordHostFailure(hostname);
    const isTimeout = /abort|timed out|timeout/i.test(lastErrorMessage);
    return {
      ok: false,
      reason: isTimeout ? "timeout" : "network_error",
      message: lastErrorMessage,
      elapsedMs: Date.now() - startedAt
    };
  });
}

export function resetCircuits(): void {
  hostCircuits.clear();
}
