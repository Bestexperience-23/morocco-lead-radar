import "server-only";
import fs from "node:fs";
import path from "node:path";
import { getAppEnv } from "@/lib/config/env";
import { updateLeadScreenshotPath } from "@/lib/db/repository";
import type { LeadRecord } from "@/lib/types/lead";

const SCREENSHOT_DIR = path.resolve("./data/screenshots");

function isSafePublicHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host.startsWith("192.168.") ||
      host.startsWith("10.")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function getLeadScreenshotFilePath(leadId: number): string {
  return path.join(SCREENSHOT_DIR, `lead-${leadId}-mobile.png`);
}

export async function captureLeadMobileScreenshot(lead: LeadRecord): Promise<{
  readonly ok: boolean;
  readonly lead?: LeadRecord;
  readonly error?: string;
}> {
  if (!lead.websiteUrl || !isSafePublicHttpUrl(lead.websiteUrl)) {
    return {
      ok: false,
      error: "لا يتوفر رابط موقع عمومي صالح لالتقاط لقطة شاشة."
    };
  }

  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const targetFile = getLeadScreenshotFilePath(lead.id);

  try {
    const { chromium } = await import("playwright");
    const browser = await chromium.launch({ headless: true });
    try {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        userAgent: getAppEnv().SCRAPER_USER_AGENT
      });
      const page = await context.newPage();
      await page.goto(lead.websiteUrl, { waitUntil: "domcontentloaded", timeout: 12000 });
      await page.waitForTimeout(700);
      await page.screenshot({ path: targetFile, fullPage: false });
    } finally {
      await browser.close();
    }

    const publicApiPath = `/api/leads/${lead.id}/screenshot?t=${Date.now()}`;
    const updated = updateLeadScreenshotPath(lead.id, publicApiPath);
    return {
      ok: true,
      lead: updated ?? lead
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? `تعذر التقاط لقطة الشاشة عبر Playwright: ${error.message}`
          : "تعذر التقاط لقطة الشاشة."
    };
  }
}
