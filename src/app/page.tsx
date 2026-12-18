import { DashboardWorkspace } from "@/components/DashboardWorkspace";
import { getAppEnv } from "@/lib/config/env";
import {
  getDashboardMetrics,
  getMarketAnalytics,
  getOutreachPaceStats,
  listLeads,
  listMessageTemplates,
  listSavedFilterPresets,
  listScrapeRuns
} from "@/lib/db/repository";
import { getProxyPool } from "@/lib/scraper/proxy-pool";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const env = getAppEnv();
  const initialRuns = listScrapeRuns(20);
  const latestRunId = initialRuns[0]?.id ?? null;
  const initialLeads = latestRunId
    ? listLeads({ runId: latestRunId, limit: 300 })
    : listLeads({ viewTab: "fresh", limit: 300 });
  const initialMetrics = getDashboardMetrics();
  const initialAnalytics = getMarketAnalytics();
  const initialTemplates = listMessageTemplates();
  const initialPresets = listSavedFilterPresets();
  const initialPaceStats = getOutreachPaceStats();
  const proxyCount = getProxyPool().size;

  return (
    <DashboardWorkspace
      initialLeads={initialLeads}
      initialMetrics={initialMetrics}
      initialAnalytics={initialAnalytics}
      initialRuns={initialRuns}
      initialTemplates={initialTemplates}
      initialPresets={initialPresets}
      initialLatestRunId={latestRunId}
      initialPaceStats={initialPaceStats}
      capabilities={{
        aiProvider: env.activeAiProvider,
        proxyCount,
        rateLimitMs: env.SCRAPER_RATE_LIMIT_MS,
        concurrency: env.SCRAPER_CONCURRENCY,
        playwrightAuditEnabled: env.ENABLE_PLAYWRIGHT_AUDIT,
        googlePlacesConfigured: Boolean(env.GOOGLE_PLACES_API_KEY),
        googleSheetsConfigured: env.googleSheetsConfigured,
        smtpConfigured: env.smtpConfigured,
        whatsappCloudConfigured: env.whatsappCloudConfigured
      }}
    />
  );
}
