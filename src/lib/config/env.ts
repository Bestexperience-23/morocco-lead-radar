import "server-only";
import { z } from "zod";

const EnvSchema = z.object({
  DATABASE_PATH: z.string().min(1).default("./data/morocco-leads.db"),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().min(1).default("gemini-2.5-flash"),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_BASE_URL: z.string().optional(),
  OPENAI_MODEL: z.string().min(1).default("gpt-4o-mini"),
  SCRAPER_USER_AGENT: z
    .string()
    .min(1)
    .default(
      "MoroccoLeadRadarBot/1.0 (+https://localhost/compliance; respectful public business analyzer)"
    ),
  SCRAPER_RATE_LIMIT_MS: z.coerce.number().int().min(300).max(30000).default(1500),
  SCRAPER_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(2),
  SCRAPER_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  SCRAPER_PROXY_LIST: z.string().optional(),
  ENABLE_PLAYWRIGHT_AUDIT: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  GOOGLE_PLACES_API_KEY: z.string().optional(),
  GOOGLE_SHEETS_SPREADSHEET_ID: z.string().optional(),
  GOOGLE_SHEETS_TAB_NAME: z.string().min(1).default("Leads"),
  GOOGLE_SERVICE_ACCOUNT_EMAIL: z.string().optional(),
  GOOGLE_PRIVATE_KEY: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  WHATSAPP_CLOUD_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional()
});

export type AppEnv = z.infer<typeof EnvSchema> & {
  proxies: readonly string[];
  activeAiProvider: "gemini" | "openai" | "rule_based";
  googleSheetsConfigured: boolean;
  smtpConfigured: boolean;
  whatsappCloudConfigured: boolean;
};

let cachedEnv: AppEnv | null = null;

export function getAppEnv(): AppEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  const parsed = EnvSchema.parse({
    DATABASE_PATH: process.env.DATABASE_PATH || undefined,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY || undefined,
    GEMINI_MODEL: process.env.GEMINI_MODEL || undefined,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY || undefined,
    OPENAI_BASE_URL: process.env.OPENAI_BASE_URL || undefined,
    OPENAI_MODEL: process.env.OPENAI_MODEL || undefined,
    SCRAPER_USER_AGENT: process.env.SCRAPER_USER_AGENT || undefined,
    SCRAPER_RATE_LIMIT_MS: process.env.SCRAPER_RATE_LIMIT_MS || undefined,
    SCRAPER_CONCURRENCY: process.env.SCRAPER_CONCURRENCY || undefined,
    SCRAPER_MAX_RETRIES: process.env.SCRAPER_MAX_RETRIES || undefined,
    SCRAPER_PROXY_LIST: process.env.SCRAPER_PROXY_LIST || undefined,
    ENABLE_PLAYWRIGHT_AUDIT: process.env.ENABLE_PLAYWRIGHT_AUDIT || undefined,
    GOOGLE_PLACES_API_KEY: process.env.GOOGLE_PLACES_API_KEY || undefined,
    GOOGLE_SHEETS_SPREADSHEET_ID: process.env.GOOGLE_SHEETS_SPREADSHEET_ID || undefined,
    GOOGLE_SHEETS_TAB_NAME: process.env.GOOGLE_SHEETS_TAB_NAME || undefined,
    GOOGLE_SERVICE_ACCOUNT_EMAIL: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || undefined,
    GOOGLE_PRIVATE_KEY: process.env.GOOGLE_PRIVATE_KEY || undefined,
    SMTP_HOST: process.env.SMTP_HOST || undefined,
    SMTP_PORT: process.env.SMTP_PORT || undefined,
    SMTP_SECURE: process.env.SMTP_SECURE || undefined,
    SMTP_USER: process.env.SMTP_USER || undefined,
    SMTP_PASS: process.env.SMTP_PASS || undefined,
    SMTP_FROM: process.env.SMTP_FROM || undefined,
    WHATSAPP_CLOUD_TOKEN: process.env.WHATSAPP_CLOUD_TOKEN || undefined,
    WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID || undefined
  });

  const proxies = (parsed.SCRAPER_PROXY_LIST ?? "")
    .split(/[\n,;]+/)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

  const activeAiProvider: AppEnv["activeAiProvider"] = parsed.GEMINI_API_KEY
    ? "gemini"
    : parsed.OPENAI_API_KEY || parsed.OPENAI_BASE_URL
      ? "openai"
      : "rule_based";

  const googleSheetsConfigured = Boolean(
    parsed.GOOGLE_SHEETS_SPREADSHEET_ID &&
      parsed.GOOGLE_SERVICE_ACCOUNT_EMAIL &&
      parsed.GOOGLE_PRIVATE_KEY
  );

  const smtpConfigured = Boolean(
    parsed.SMTP_HOST && parsed.SMTP_USER && parsed.SMTP_PASS && parsed.SMTP_FROM
  );

  const whatsappCloudConfigured = Boolean(
    parsed.WHATSAPP_CLOUD_TOKEN && parsed.WHATSAPP_PHONE_NUMBER_ID
  );

  cachedEnv = {
    ...parsed,
    proxies,
    activeAiProvider,
    googleSheetsConfigured,
    smtpConfigured,
    whatsappCloudConfigured
  };

  return cachedEnv;
}

export function resetAppEnvCache(): void {
  cachedEnv = null;
}
