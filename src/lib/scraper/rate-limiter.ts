import "server-only";
import PQueue from "p-queue";
import { getAppEnv } from "@/lib/config/env";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function addJitter(baseMs: number): number {
  const factor = 0.8 + Math.random() * 0.45;
  return Math.max(150, Math.round(baseMs * factor));
}

class DomainRateLimiter {
  private readonly globalQueue: PQueue;
  private readonly hostChains = new Map<string, Promise<void>>();
  private readonly hostLastRequestAt = new Map<string, number>();

  constructor(concurrency: number) {
    this.globalQueue = new PQueue({ concurrency });
  }

  async schedule<T>(
    hostname: string,
    minDelayMs: number,
    task: () => Promise<T>
  ): Promise<T> {
    const cleanHost = hostname.toLowerCase();

    return this.globalQueue.add(async () => {
      const previousChain = this.hostChains.get(cleanHost) ?? Promise.resolve();
      let releaseCurrent!: () => void;
      const currentChain = new Promise<void>((resolve) => {
        releaseCurrent = resolve;
      });
      this.hostChains.set(cleanHost, previousChain.then(() => currentChain));

      await previousChain;

      try {
        const lastAt = this.hostLastRequestAt.get(cleanHost) ?? 0;
        const targetGap = addJitter(minDelayMs);
        const elapsed = Date.now() - lastAt;
        if (elapsed < targetGap) {
          await sleep(targetGap - elapsed);
        }
        this.hostLastRequestAt.set(cleanHost, Date.now());
        return await task();
      } finally {
        releaseCurrent();
      }
    }) as Promise<T>;
  }
}

let sharedLimiter: DomainRateLimiter | null = null;

export function getRateLimiter(): DomainRateLimiter {
  if (!sharedLimiter) {
    const env = getAppEnv();
    sharedLimiter = new DomainRateLimiter(env.SCRAPER_CONCURRENCY);
  }
  return sharedLimiter;
}

export function resetRateLimiter(): void {
  sharedLimiter = null;
}
