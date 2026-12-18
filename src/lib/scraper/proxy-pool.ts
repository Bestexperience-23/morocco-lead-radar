import "server-only";
import { getAppEnv } from "@/lib/config/env";

export interface ProxyEntry {
  readonly url: string;
  readonly maskedLabel: string;
  readonly protocol: "http" | "https" | "socks4" | "socks5";
  successCount: number;
  failureCount: number;
  cooldownUntil: number;
}

export function maskProxyUrl(rawProxy: string): string {
  try {
    const parsed = new URL(rawProxy);
    if (parsed.username || parsed.password) {
      return `${parsed.protocol}//***:***@${parsed.host}`;
    }
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return "invalid-proxy";
  }
}

export class ProxyPool {
  private readonly entries: ProxyEntry[] = [];
  private cursor = 0;

  constructor(proxyUrls: readonly string[]) {
    for (const raw of proxyUrls) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      try {
        const parsed = new URL(trimmed);
        const proto = parsed.protocol.replace(":", "").toLowerCase();
        if (proto === "http" || proto === "https" || proto === "socks4" || proto === "socks5") {
          this.entries.push({
            url: trimmed,
            maskedLabel: maskProxyUrl(trimmed),
            protocol: proto,
            successCount: 0,
            failureCount: 0,
            cooldownUntil: 0
          });
        }
      } catch {
        // Ignore malformed proxy entry without crashing pipeline
      }
    }
  }

  get size(): number {
    return this.entries.length;
  }

  next(): ProxyEntry | null {
    if (this.entries.length === 0) {
      return null;
    }

    const now = Date.now();
    for (let i = 0; i < this.entries.length; i++) {
      const index = (this.cursor + i) % this.entries.length;
      const candidate = this.entries[index];
      if (candidate && candidate.cooldownUntil <= now) {
        this.cursor = (index + 1) % this.entries.length;
        return candidate;
      }
    }

    // All proxies in cooldown: pick the one whose cooldown expires earliest
    const sorted = [...this.entries].sort((a, b) => a.cooldownUntil - b.cooldownUntil);
    return sorted[0] ?? null;
  }

  reportSuccess(proxyUrl: string): void {
    const found = this.entries.find((p) => p.url === proxyUrl);
    if (found) {
      found.successCount += 1;
      found.cooldownUntil = 0;
    }
  }

  reportFailure(proxyUrl: string, cooldownMs = 5 * 60 * 1000): void {
    const found = this.entries.find((p) => p.url === proxyUrl);
    if (found) {
      found.failureCount += 1;
      found.cooldownUntil = Date.now() + cooldownMs;
    }
  }

  getStats(): ReadonlyArray<{
    maskedLabel: string;
    protocol: string;
    successCount: number;
    failureCount: number;
    inCooldown: boolean;
  }> {
    const now = Date.now();
    return this.entries.map((e) => ({
      maskedLabel: e.maskedLabel,
      protocol: e.protocol,
      successCount: e.successCount,
      failureCount: e.failureCount,
      inCooldown: e.cooldownUntil > now
    }));
  }
}

let sharedProxyPool: ProxyPool | null = null;

export function getProxyPool(): ProxyPool {
  if (!sharedProxyPool) {
    sharedProxyPool = new ProxyPool(getAppEnv().proxies);
  }
  return sharedProxyPool;
}

export function resetProxyPool(): void {
  sharedProxyPool = null;
}
