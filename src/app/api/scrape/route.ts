import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAppEnv } from "@/lib/config/env";
import { listScrapeRuns } from "@/lib/db/repository";
import { runScrapeAndAnalyzeJob } from "@/lib/pipeline/scrape-runner";
import { getProxyPool } from "@/lib/scraper/proxy-pool";

const ScrapeJobSchema = z.object({
  citySlug: z.string().min(1).default("casablanca"),
  neighborhood: z.string().max(100).optional(),
  categorySlug: z.string().min(1).default("clinics"),
  keyword: z.string().max(120).optional(),
  sources: z
    .array(
      z.enum(["morocco_directories", "openstreetmap", "google_places", "directory_urls"])
    )
    .min(1)
    .default(["morocco_directories", "openstreetmap"]),
  directoryUrls: z.array(z.string()).optional(),
  targetCount: z.number().int().min(1).max(500).optional(),
  enrichMissingContacts: z.boolean().optional(),
  verifyEmailMxEnabled: z.boolean().optional(),
  skipWithoutContact: z.boolean().optional(),
  autoGenerateOutreach: z.boolean().optional(),
  autoExportExcel: z.boolean().optional(),
  autoSyncSheets: z.boolean().optional()
});

export async function GET() {
  const env = getAppEnv();
  const runs = listScrapeRuns(15);
  const proxyStats = getProxyPool().getStats();

  return NextResponse.json({
    runs,
    capabilities: {
      aiProvider: env.activeAiProvider,
      proxyCount: proxyStats.length,
      proxies: proxyStats,
      rateLimitMs: env.SCRAPER_RATE_LIMIT_MS,
      concurrency: env.SCRAPER_CONCURRENCY,
      playwrightAuditEnabled: env.ENABLE_PLAYWRIGHT_AUDIT,
      googlePlacesConfigured: Boolean(env.GOOGLE_PLACES_API_KEY),
      googleSheetsConfigured: env.googleSheetsConfigured,
      smtpConfigured: env.smtpConfigured,
      whatsappCloudConfigured: env.whatsappCloudConfigured
    }
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as unknown;
    const parsed = ScrapeJobSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "إعدادات البحث غير صالحة", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await runScrapeAndAnalyzeJob(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Scrape run failed" },
      { status: 500 }
    );
  }
}
