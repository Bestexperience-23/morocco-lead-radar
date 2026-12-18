import * as cheerio from "cheerio";
import type { TechMatch } from "@/lib/types/lead";

interface TechSignature {
  readonly name: string;
  readonly category: TechMatch["category"];
  readonly detect: (ctx: {
    htmlLower: string;
    headers: Record<string, string>;
    generatorMeta: string;
    scripts: string;
    links: string;
  }) => { matched: boolean; confidence: TechMatch["confidence"]; evidence: string } | null;
}

const SIGNATURES: readonly TechSignature[] = [
  {
    name: "WordPress",
    category: "cms",
    detect: ({ htmlLower, generatorMeta, links, scripts }) => {
      if (generatorMeta.includes("wordpress")) {
        return { matched: true, confidence: "high", evidence: "meta[name=generator] WordPress" };
      }
      if (
        htmlLower.includes("/wp-content/") ||
        scripts.includes("/wp-includes/") ||
        links.includes("/wp-content/")
      ) {
        return { matched: true, confidence: "high", evidence: "/wp-content/ or /wp-includes/ assets" };
      }
      return null;
    }
  },
  {
    name: "WooCommerce",
    category: "ecommerce",
    detect: ({ htmlLower, generatorMeta }) => {
      if (generatorMeta.includes("woocommerce") || htmlLower.includes("woocommerce-page")) {
        return { matched: true, confidence: "high", evidence: "WooCommerce markup/assets" };
      }
      return null;
    }
  },
  {
    name: "Elementor",
    category: "builder",
    detect: ({ htmlLower, links, scripts }) => {
      if (
        htmlLower.includes("elementor-widget") ||
        links.includes("elementor") ||
        scripts.includes("elementor")
      ) {
        return { matched: true, confidence: "high", evidence: "Elementor page builder classes/assets" };
      }
      return null;
    }
  },
  {
    name: "Shopify",
    category: "ecommerce",
    detect: ({ htmlLower, headers, scripts }) => {
      if (
        headers["x-shopify-stage"] ||
        htmlLower.includes("cdn.shopify.com") ||
        scripts.includes("cdn.shopify.com")
      ) {
        return { matched: true, confidence: "high", evidence: "Shopify CDN/headers" };
      }
      return null;
    }
  },
  {
    name: "YouCan",
    category: "ecommerce",
    detect: ({ htmlLower, headers, scripts }) => {
      if (
        htmlLower.includes("youcan.shop") ||
        scripts.includes("youcan") ||
        (headers["x-powered-by"] ?? "").includes("youcan")
      ) {
        return { matched: true, confidence: "high", evidence: "YouCan e-commerce platform" };
      }
      return null;
    }
  },
  {
    name: "PrestaShop",
    category: "ecommerce",
    detect: ({ htmlLower, generatorMeta }) => {
      if (generatorMeta.includes("prestashop") || htmlLower.includes("prestashop")) {
        return { matched: true, confidence: "high", evidence: "PrestaShop generator/markup" };
      }
      return null;
    }
  },
  {
    name: "Wix",
    category: "builder",
    detect: ({ htmlLower, generatorMeta, headers }) => {
      if (
        generatorMeta.includes("wix.com") ||
        htmlLower.includes("static.wixstatic.com") ||
        Boolean(headers["x-wix-request-id"])
      ) {
        return { matched: true, confidence: "high", evidence: "Wix static CDN/headers" };
      }
      return null;
    }
  },
  {
    name: "Squarespace",
    category: "builder",
    detect: ({ htmlLower, headers }) => {
      if (htmlLower.includes("static1.squarespace.com") || headers.server?.includes("squarespace")) {
        return { matched: true, confidence: "high", evidence: "Squarespace CDN/server" };
      }
      return null;
    }
  },
  {
    name: "Webflow",
    category: "builder",
    detect: ({ htmlLower, generatorMeta }) => {
      if (generatorMeta.includes("webflow") || htmlLower.includes("data-wf-site")) {
        return { matched: true, confidence: "high", evidence: "Webflow data-wf-site attribute" };
      }
      return null;
    }
  },
  {
    name: "Next.js",
    category: "framework",
    detect: ({ htmlLower, headers, scripts }) => {
      if (
        htmlLower.includes("__next_data__") ||
        scripts.includes("/_next/static/") ||
        (headers["x-powered-by"] ?? "").includes("next.js")
      ) {
        return { matched: true, confidence: "high", evidence: "/_next/static/ or __NEXT_DATA__" };
      }
      return null;
    }
  },
  {
    name: "Laravel",
    category: "framework",
    detect: ({ headers, htmlLower }) => {
      const cookies = headers["set-cookie"] ?? "";
      if (cookies.includes("laravel_session") || htmlLower.includes("csrf-token")) {
        return {
          matched: true,
          confidence: cookies.includes("laravel_session") ? "high" : "medium",
          evidence: cookies.includes("laravel_session")
            ? "laravel_session cookie"
            : "Laravel CSRF meta convention"
        };
      }
      return null;
    }
  },
  {
    name: "Bootstrap",
    category: "framework",
    detect: ({ links, scripts }) => {
      if (links.includes("bootstrap") || scripts.includes("bootstrap")) {
        return { matched: true, confidence: "high", evidence: "Bootstrap CSS/JS asset" };
      }
      return null;
    }
  },
  {
    name: "Tailwind CSS",
    category: "framework",
    detect: ({ htmlLower, links }) => {
      if (links.includes("tailwind") || /class="[^"]*\b(?:flex|grid|bg-slate|text-zinc)\b/.test(htmlLower)) {
        return { matched: true, confidence: "medium", evidence: "Tailwind utility classes/stylesheet" };
      }
      return null;
    }
  },
  {
    name: "Cloudflare",
    category: "cdn",
    detect: ({ headers }) => {
      if (headers["cf-ray"] || (headers.server ?? "").includes("cloudflare")) {
        return { matched: true, confidence: "high", evidence: "Cloudflare cf-ray/server header" };
      }
      return null;
    }
  },
  {
    name: "Google Analytics / GTM",
    category: "analytics",
    detect: ({ htmlLower, scripts }) => {
      if (
        scripts.includes("googletagmanager.com") ||
        scripts.includes("google-analytics.com") ||
        htmlLower.includes("gtag(")
      ) {
        return { matched: true, confidence: "high", evidence: "Google Tag Manager / gtag.js" };
      }
      return null;
    }
  },
  {
    name: "Meta Pixel",
    category: "analytics",
    detect: ({ htmlLower, scripts }) => {
      if (
        scripts.includes("connect.facebook.net") ||
        htmlLower.includes("fbq('init'") ||
        htmlLower.includes('fbq("init"')
      ) {
        return { matched: true, confidence: "high", evidence: "Meta/Facebook Pixel script" };
      }
      return null;
    }
  },
  {
    name: "TikTok Pixel",
    category: "analytics",
    detect: ({ htmlLower, scripts }) => {
      if (
        scripts.includes("analytics.tiktok.com") ||
        htmlLower.includes("ttq.load(")
      ) {
        return { matched: true, confidence: "high", evidence: "TikTok Ads Pixel script" };
      }
      return null;
    }
  },
  {
    name: "Google Ads Tag",
    category: "analytics",
    detect: ({ htmlLower, scripts }) => {
      if (
        scripts.includes("googleadservices.com") ||
        /gtag\(['"]config['"],\s*['"]aw-/i.test(htmlLower)
      ) {
        return { matched: true, confidence: "high", evidence: "Google Ads conversion tag (AW-)" };
      }
      return null;
    }
  },
  {
    name: "Snapchat Pixel",
    category: "analytics",
    detect: ({ htmlLower, scripts }) => {
      if (scripts.includes("sc-static.net/scevent.min.js") || htmlLower.includes("snaptr(")) {
        return { matched: true, confidence: "high", evidence: "Snapchat Pixel script" };
      }
      return null;
    }
  }
];

const AD_PIXEL_NAMES = new Set([
  "Meta Pixel",
  "TikTok Pixel",
  "Google Ads Tag",
  "Snapchat Pixel"
]);

export function extractAdPixels(techStack: readonly TechMatch[]): string[] {
  return techStack
    .filter((t) => AD_PIXEL_NAMES.has(t.name))
    .map((t) => t.name);
}

export function detectTechStack(
  html: string,
  headers: Record<string, string>
): readonly TechMatch[] {
  const $ = cheerio.load(html);
  const normalizedHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    normalizedHeaders[k.toLowerCase()] = v.toLowerCase();
  }

  const generatorMeta = ($('meta[name="generator"]').attr("content") ?? "").toLowerCase();
  const scripts = $("script[src]")
    .map((_, el) => ($(el).attr("src") ?? "").toLowerCase())
    .get()
    .join(" ");
  const links = $("link[href]")
    .map((_, el) => ($(el).attr("href") ?? "").toLowerCase())
    .get()
    .join(" ");

  const htmlLower = html.toLowerCase();
  const detected: TechMatch[] = [];

  for (const sig of SIGNATURES) {
    const match = sig.detect({
      htmlLower,
      headers: normalizedHeaders,
      generatorMeta,
      scripts,
      links
    });
    if (match?.matched) {
      detected.push({
        name: sig.name,
        category: sig.category,
        confidence: match.confidence,
        evidence: match.evidence
      });
    }
  }

  return detected;
}
