import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { assessFinancialCapacity } from "@/lib/analyzer/financial-scorer";
import {
  extractCopyrightYearFromHtml,
  inspectDomainIntelligence
} from "@/lib/analyzer/domain-intel";
import { recommendOfferForLead } from "@/lib/analyzer/offer-recommender";
import {
  detectServiceOpportunities,
  humanizeAuditWeakness
} from "@/lib/analyzer/opportunity-detector";
import { extractContactsFromPublicPdfBuffer } from "@/lib/analyzer/pdf-sniffer";
import { extractStructuredBusinessSchema } from "@/lib/analyzer/sitemap-schema";
import { detectTechStack, extractAdPixels } from "@/lib/analyzer/tech-detector";
import { getDb, closeDb } from "@/lib/db/client";
import {
  computeCompetitorBenchmark,
  createMessageTemplate,
  createSavedFilterPreset,
  createScrapeRun,
  deleteMessageTemplate,
  deleteSavedFilterPreset,
  getDashboardMetrics,
  getMarketAnalytics,
  getOutreachPaceStats,
  listLeads,
  listMessageTemplates,
  listSavedFilterPresets,
  setLeadBlacklistState,
  updateLeadAnalysis,
  updateLeadOutreach,
  upsertLead
} from "@/lib/db/repository";
import {
  extractDedupeIdentities,
  normalizeCompanyName,
  normalizeMoroccanPhone,
  normalizeWebsiteUrl
} from "@/lib/dedup/normalize";
import { buildLeadsExcelBuffer } from "@/lib/export/excel";
import { extractContactsFromHtml, isBusinessEmail } from "@/lib/extractors/contacts";
import { extractDecisionMakerName } from "@/lib/extractors/owner-extractor";
import {
  findBusinessCategory,
  findMoroccanNeighborhood,
  isHighPurchasingPowerAddress
} from "@/lib/morocco/catalog";
import { generatePersonalizedOutreachMessage } from "@/lib/outreach/message-generator";
import { applyWhatsappSpintax, polishOutreachMessage } from "@/lib/outreach/spintax";
import { renderMessageTemplate } from "@/lib/outreach/template-renderer";
import { sanitizePublicText } from "@/lib/scraper/privacy";

async function runVerification() {
  console.log("[1/6] Verifying Moroccan phone & WhatsApp normalization...");
  const mobile = normalizeMoroccanPhone("06 61 23 45 67");
  assert.ok(mobile, "Mobile number should parse");
  assert.equal(mobile.e164, "+212661234567");
  assert.equal(mobile.phoneType, "mobile");
  assert.equal(mobile.isWhatsappLikely, true);
  assert.equal(mobile.whatsappUrl, "https://wa.me/212661234567");

  const mobile7 = normalizeMoroccanPhone("00212 7 00 11 22 33");
  assert.ok(mobile7);
  assert.equal(mobile7.e164, "+212700112233");
  assert.equal(mobile7.isWhatsappLikely, true);

  const landline = normalizeMoroccanPhone("05 22 33 44 55");
  assert.ok(landline);
  assert.equal(landline.e164, "+212522334455");
  assert.equal(landline.phoneType, "landline");
  assert.equal(landline.isWhatsappLikely, false);
  assert.equal(landline.whatsappUrl, null);

  console.log("[2/6] Verifying new Moroccan sectors & dedup fingerprints...");
  assert.ok(findBusinessCategory("veterinary"), "Veterinary sector should exist");
  assert.ok(findBusinessCategory("nutrition"), "Nutrition sector should exist");
  assert.equal(normalizeCompanyName("Société Café Atlas SARL AU"), "cafe atlas");
  const idents = extractDedupeIdentities({
    name: "Restaurant Le Jardin SARL",
    citySlug: "marrakech",
    phone: "0661112233",
    websiteUrl: "https://www.lejardin-marrakech.ma/contact",
    instagramUrl: "https://instagram.com/lejardin.marrakech/"
  });
  assert.equal(idents.normalizedWebsite?.domain, "lejardin-marrakech.ma");
  assert.equal(idents.normalizedInstagram?.handle, "lejardin.marrakech");

  console.log("[3/6] Verifying contact extraction, SVG noise rejection & Ad Pixels...");
  const sampleHtml = `
    <html>
      <head>
        <meta name="generator" content="WordPress 6.5" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="stylesheet" href="/wp-content/themes/atlas/style.css" />
        <script src="https://connect.facebook.net/en_US/fbevents.js"></script>
        <script src="https://analytics.tiktok.com/i18n/pixel/events.js"></script>
      </head>
      <body>
        <svg><path d="M 062.078.098.1 L 10 20"/></svg>
        <a href="https://wa.me/212661998877?text=Bonjour">WhatsApp</a>
        <a href="https://www.instagram.com/riad.atlas.ma/">Instagram</a>
        <a href="https://www.facebook.com/riadatlasma">Facebook</a>
        <a href="mailto:donnees.personnelles@edicom.ma">Directory Email</a>
        <a href="mailto:booking@riadatlas.ma">Email</a>
        <p>Tel: +212 5 24 44 55 66</p>
      </body>
    </html>
  `;

  const contacts = extractContactsFromHtml(sampleHtml);
  assert.equal(contacts.bestWhatsapp?.e164, "+212661998877");
  assert.equal(contacts.hasWhatsappWidget, true);
  assert.equal(contacts.instagramUrl, "https://www.instagram.com/riad.atlas.ma");
  assert.equal(contacts.facebookUrl, "https://www.facebook.com/riadatlasma");
  assert.deepEqual(contacts.emails, ["booking@riadatlas.ma"]);
  assert.ok(!contacts.phones.some((p) => p.e164 === "+212620780981"), "SVG coordinates must not parse as mobile");

  const tech = detectTechStack(sampleHtml, { server: "cloudflare", "cf-ray": "abc123" });
  const adPixels = extractAdPixels(tech);
  assert.ok(tech.map((t) => t.name).includes("WordPress"));
  assert.ok(adPixels.includes("Meta Pixel"));
  assert.ok(adPixels.includes("TikTok Pixel"));

  console.log("[4/6] Verifying privacy sanitization...");
  const sanitized = sanitizePublicText(
    "CIN: AB123456 IBAN MA64011519000001205000534912 token=supersecret123"
  );
  assert.ok(!sanitized.includes("AB123456"));
  assert.ok(!sanitized.includes("supersecret123"));

  console.log("[5/6] Verifying SQLite fresh vs duplicates, shortlist, blacklist & offer recommender...");
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "morocco-radar-test-"));
  const dbPath = path.join(tempDir, "test.db");
  const db = getDb(dbPath);

  const first = upsertLead(
    {
      name: "Clinique Vétérinaire Atlas SARL",
      citySlug: "marrakech",
      cityName: "Marrakech",
      categorySlug: "veterinary",
      categoryName: "Vétérinaires & Cliniques animales",
      phoneRaw: "06 61 99 88 77",
      source: "goafricaonline"
    },
    db
  );
  assert.equal(first.blacklisted, false);
  assert.equal(first.deduplicated, false);
  assert.ok(first.lead);

  // Fresh tab has 1, duplicates tab has 0
  assert.equal(listLeads({ viewTab: "fresh" }, db).length, 1);
  assert.equal(listLeads({ viewTab: "duplicates" }, db).length, 0);

  // Second occurrence triggers deduplication + increments duplicate_hits
  const second = upsertLead(
    {
      name: "Clinique Veterinaire Atlas",
      citySlug: "marrakech",
      cityName: "Marrakech",
      categorySlug: "veterinary",
      categoryName: "Vétérinaires & Cliniques animales",
      phoneRaw: "+212 661 99 88 77",
      websiteUrl: "https://vetatlas.ma",
      instagramUrl: "https://instagram.com/riad.atlas.ma",
      source: "annuaire_gratuit"
    },
    db
  );
  assert.equal(second.blacklisted, false);
  assert.equal(second.deduplicated, true);
  assert.ok(second.lead);
  assert.equal(second.lead.duplicateHits, 1);
  assert.equal(listLeads({ viewTab: "fresh" }, db).length, 0);
  assert.equal(listLeads({ viewTab: "duplicates" }, db).length, 1);

  const financial = assessFinancialCapacity({
    citySlug: "marrakech",
    categorySlug: "veterinary",
    websiteStatus: "weak",
    domain: "vetatlas.ma",
    email: "booking@vetatlas.ma",
    instagramUrl: "https://www.instagram.com/riad.atlas.ma",
    facebookUrl: null,
    whatsappE164: "+212661998877",
    techStack: tech,
    auditReport: null
  });
  assert.equal(financial.tier, "A");

  const offer = recommendOfferForLead({
    financialTier: financial.tier,
    websiteStatus: "weak",
    adPixels,
    categoryName: "Vétérinaires"
  });
  assert.equal(offer.budgetSegment, "high");

  assert.equal(extractCopyrightYearFromHtml("© 2016 - 2019 Clinique Vet Atlas"), 2019);

  updateLeadAnalysis(
    first.lead.id,
    {
      websiteStatus: "weak",
      techStack: tech,
      adPixels,
      domainIntel: {
        checkedAt: new Date().toISOString(),
        rootDomain: "vetatlas.ma",
        createdAt: "2018-05-10T00:00:00Z",
        expiresAt: new Date(Date.now() + 20 * 86400 * 1000).toISOString(),
        ageYears: 8.5,
        ageBucket: "veteran",
        daysUntilExpiry: 20,
        expiringSoon: true,
        registrar: "ADK MEDIA",
        sslExpiresAt: null,
        sslDaysRemaining: 15,
        sslValid: true,
        sslExpiringSoon: true,
        sslIssuer: "Let's Encrypt",
        copyrightYear: 2019,
        isAbandonedSite: true
      },
      isHotLead: true,
      auditReport: null,
      aiAnalysis: null,
      recommendedOffer: offer,
      financialTier: financial.tier,
      financialScore: financial.score,
      emailMxValid: true
    },
    db
  );

  assert.equal(listLeads({ viewTab: "hot" }, db).length, 1);
  assert.equal(listLeads({ domainAgeBucket: "veteran" }, db).length, 1);
  assert.equal(listLeads({ expiringDomainOnly: true }, db).length, 1);
  assert.equal(listLeads({ abandonedOnly: true }, db).length, 1);
  const analytics = getMarketAnalytics(db);
  assert.equal(analytics.byCity[0]?.expiringDomains, 1);

  // Starred shortlist test
  updateLeadOutreach(first.lead.id, { isStarred: true, followUpAt: "2026-12-20" }, db);
  assert.equal(listLeads({ viewTab: "starred" }, db).length, 1);

  // Blacklist test: once blacklisted, re-inserting same phone is rejected
  setLeadBlacklistState(first.lead.id, true, db);
  assert.equal(listLeads({ viewTab: "all" }, db).length, 0);
  assert.equal(listLeads({ viewTab: "blacklisted" }, db).length, 1);

  const blockedAttempt = upsertLead(
    {
      name: "Clinique Atlas Duplicate",
      citySlug: "marrakech",
      cityName: "Marrakech",
      categorySlug: "veterinary",
      categoryName: "Vétérinaires",
      phoneRaw: "0661998877",
      source: "manual"
    },
    db
  );
  assert.equal(blockedAttempt.blacklisted, true);

  // Restore so Excel export test has 1 full row
  setLeadBlacklistState(first.lead.id, false, db);
  const metrics = getDashboardMetrics(db);
  assert.equal(metrics.totalLeads, 1);
  assert.equal(metrics.starredCount, 1);
  assert.equal(metrics.adPixelsCount, 1);

  console.log("[6/7] Verifying neighborhoods, templates & runId isolation...");
  const maarif = findMoroccanNeighborhood("casablanca", "maarif");
  assert.ok(maarif, "Maarif neighborhood should resolve in Casablanca");
  assert.equal(
    isHighPurchasingPowerAddress("casablanca", "Boulevard Zerktouni, Maârif"),
    true
  );

  const run = createScrapeRun(
    {
      citySlug: "casablanca",
      neighborhood: "Maârif",
      categorySlug: "dentists",
      keywords: null,
      sourcesUsed: ["osm"]
    },
    db
  );
  const scopedInsert = upsertLead(
    {
      name: "Cabinet Dentaire Maarif",
      citySlug: "casablanca",
      cityName: "Casablanca",
      neighborhood: "Maârif",
      categorySlug: "dentists",
      categoryName: "Dentistes",
      ratingValue: 4.8,
      ratingCount: 42,
      phoneRaw: "0661445566",
      source: "osm"
    },
    db,
    run.id
  );
  assert.ok(scopedInsert.lead);
  assert.equal(scopedInsert.lead.neighborhood, "Maârif");
  assert.equal(scopedInsert.lead.ratingValue, 4.8);
  assert.equal(listLeads({ runId: run.id }, db).length, 1);
  assert.equal(listLeads({ neighborhood: "Maârif" }, db).length, 1);

  const createdTpl = createMessageTemplate(
    {
      title: "قالب اختبار",
      language: "darija",
      scenario: "general",
      body: "سلام {{name}} في {{neighborhood}} ({{weakness}})"
    },
    db
  );
  assert.ok(listMessageTemplates(db).some((t) => t.id === createdTpl.id));
  const renderedTpl = renderMessageTemplate(createdTpl.body, scopedInsert.lead);
  assert.ok(renderedTpl.includes("Cabinet Dentaire Maarif"));
  assert.ok(renderedTpl.includes("Maârif"));
  assert.equal(deleteMessageTemplate(createdTpl.id, db), true);

  console.log("[7/8] Verifying Owner Extractor, Service Opportunities, Spintax & Competitor Benchmark...");
  const owner = extractDecisionMakerName(
    "<html><body><h1>Cabinet Dentaire</h1><p>Dirigé par Dr. Karim Tazi</p></body></html>",
    "Cabinet Dentaire"
  );
  assert.equal(owner, "Dr. Karim Tazi");

  const restaurantOpps = detectServiceOpportunities({
    categorySlug: "restaurants",
    categoryName: "Restaurants",
    websiteStatus: "none",
    techStack: [],
    adPixels: []
  });
  assert.ok(restaurantOpps.some((o) => o.code === "qr_digital_menu"));
  assert.ok(restaurantOpps.some((o) => o.code === "ai_chatbot"));
  assert.ok(restaurantOpps.some((o) => o.code === "confirmation_agent"));

  const qrOffer = recommendOfferForLead({
    financialTier: "A",
    websiteStatus: "none",
    adPixels: [],
    categoryName: "Restaurants",
    categorySlug: "restaurants",
    opportunities: restaurantOpps
  });
  assert.ok(qrOffer.packageName.includes("QR Menu"));

  const spunA = applyWhatsappSpintax("{السلام عليكم|أهلاً|مرحبا} {{name}}", 1);
  assert.ok(
    spunA.includes("السلام عليكم") || spunA.includes("أهلاً") || spunA.includes("مرحبا")
  );
  assert.ok(!spunA.includes("|"));

  // Peer dentists in Casablanca for Competitor Benchmark
  const peerA = upsertLead(
    {
      name: "Clinique Sourire Maarif",
      ownerName: "Dr. Salma Bennani",
      citySlug: "casablanca",
      cityName: "Casablanca",
      neighborhood: "Maârif",
      categorySlug: "dentists",
      categoryName: "Dentistes",
      websiteUrl: "https://souriremaarif.example.ma",
      phoneRaw: "0661778899",
      source: "osm"
    },
    db
  );
  const peerB = upsertLead(
    {
      name: "Cabinet Smile Zerktouni",
      citySlug: "casablanca",
      cityName: "Casablanca",
      neighborhood: "Maârif",
      categorySlug: "dentists",
      categoryName: "Dentistes",
      phoneRaw: "0662778899",
      source: "osm"
    },
    db
  );
  assert.ok(peerA.lead && peerB.lead);
  updateLeadAnalysis(
    peerA.lead.id,
    {
      websiteStatus: "good",
      techStack: [],
      serviceOpportunities: restaurantOpps,
      auditReport: null,
      aiAnalysis: null,
      financialTier: "A",
      financialScore: 80
    },
    db
  );
  const bench = computeCompetitorBenchmark(scopedInsert.lead, db);
  assert.ok(bench && bench.totalPeers >= 2 && bench.withWebsitePct >= 50);

  // Follow-up auto-scheduling & dueFollowUpOnly + pace stats
  const dueDateYesterday = new Date(Date.now() - 86400 * 1000).toISOString().slice(0, 10);
  updateLeadOutreach(
    scopedInsert.lead.id,
    {
      outreachStatus: "contacted",
      followUpAt: dueDateYesterday,
      logEntry: {
        channel: "whatsapp",
        recipient: "+212661445566",
        messagePreview: "Test",
        status: "prepared"
      }
    },
    db
  );
  assert.equal(listLeads({ dueFollowUpOnly: true }, db).length, 1);
  assert.equal(listLeads({ opportunityCode: "qr_digital_menu" }, db).length, 1);
  const pace = getOutreachPaceStats(db);
  assert.equal(pace.sentLastHour, 1);
  assert.equal(pace.safetyLevel, "safe");

  console.log("[8/9] Verifying JSON-LD Schema, Compressed PDF Sniffer, Saved Presets & Sorting...");
  const schemaHtml = `
    <html><head><script type="application/ld+json">
      {
        "@type": "Dentist",
        "name": "Clinique Dentaire Maarif",
        "openingHours": "Mo-Sa 09:00-19:00",
        "priceRange": "$$",
        "telephone": "+212661223344",
        "email": "contact@maarif-dental.ma",
        "sameAs": ["https://www.instagram.com/maarif_dental"],
        "founder": {"@type": "Person", "name": "Dr. Nadia Amrani"}
      }
    </script></head><body></body></html>
  `;
  const schemaData = extractStructuredBusinessSchema(schemaHtml);
  assert.equal(schemaData.openingHours, "Mo-Sa 09:00-19:00");
  assert.equal(schemaData.priceRange, "$$");
  assert.equal(schemaData.email, "contact@maarif-dental.ma");
  assert.equal(schemaData.phoneRaw, "+212661223344");
  assert.equal(schemaData.ownerName, "Dr. Nadia Amrani");

  const compressedStream = zlib.deflateSync(
    Buffer.from("BT (Contact WhatsApp 06 61 55 44 33 menu@bistro.ma) Tj ET", "latin1")
  );
  const fakePdf = Buffer.concat([
    Buffer.from("%PDF-1.4\nstream\n", "latin1"),
    compressedStream,
    Buffer.from("\nendstream\n%%EOF", "latin1")
  ]);
  const pdfExtracted = extractContactsFromPublicPdfBuffer(fakePdf);
  assert.equal(pdfExtracted.phones[0]?.e164, "+212661554433");
  assert.equal(pdfExtracted.emails[0], "menu@bistro.ma");

  const seededPresets = listSavedFilterPresets(db);
  assert.ok(seededPresets.length >= 4);
  const customPreset = createSavedFilterPreset(
    { name: "فلتر اختبار", filtersJson: JSON.stringify({ sortBy: "rating_desc" }) },
    db
  );
  assert.ok(listSavedFilterPresets(db).some((p) => p.id === customPreset.id));
  assert.equal(deleteSavedFilterPreset(customPreset.id, db), true);

  updateLeadAnalysis(
    peerA.lead.id,
    {
      websiteStatus: "good",
      techStack: [],
      emailProvider: "Google Workspace",
      openingHours: "Mo-Sa 09:00-19:00",
      priceRange: "$$",
      discoveredEmail: "info@sourire.ma",
      auditReport: null,
      aiAnalysis: null,
      financialTier: "A",
      financialScore: 85
    },
    db
  );
  assert.equal(listLeads({ emailProvider: "Google Workspace" }, db).length, 1);
  assert.equal(listLeads({ sortBy: "rating_desc" }, db)[0]?.id, scopedInsert.lead.id);
  assert.ok(listLeads({ completeness: "whatsapp_only" }, db).length >= 1);

  console.log("[9/10] Verifying anti-aggregator filtering & executive outreach polish...");
  assert.equal(normalizeWebsiteUrl("https://maps.google.com/?q=Houari+Sarra"), null);
  assert.equal(isBusinessEmail("press@google.com"), false);
  assert.equal(await inspectDomainIntelligence("https://maps.google.com", null, false), null);
  const cleanIssueText = humanizeAuditWeakness(
    "غير متوافق مع شاشات الهاتف (ينقصه وسم viewport الخاص بالهواتف).",
    "darija"
  );
  assert.ok(!cleanIssueText.includes("viewport"));
  assert.ok(!cleanIssueText.includes("(("));

  const unrepeated = polishOutreachMessage(
    "السلام عليكم، تبارك الله عليكم فـ Marrakech.\nتبارك الله الدومين خدام ((ممتاز))."
  );
  assert.equal(unrepeated.match(/تبارك الله/g)?.length ?? 0, 1);
  assert.ok(!unrepeated.includes("(("));

  const sampleOutreach = await generatePersonalizedOutreachMessage(scopedInsert.lead, "darija");
  assert.ok(!sampleOutreach.message.includes("+"));
  assert.ok(!sampleOutreach.message.includes("(("));
  assert.ok((sampleOutreach.message.match(/تبارك الله/g)?.length ?? 0) <= 1);

  console.log("[10/10] Verifying Excel export buffer generation...");
  const leads = listLeads({}, db);
  const excelBuf = await buildLeadsExcelBuffer(leads);
  assert.ok(excelBuf.byteLength > 2000, "Excel buffer should be valid non-empty XLSX");

  closeDb();
  fs.rmSync(tempDir, { recursive: true, force: true });
  console.log("ALL CORE VERIFICATION CHECKS PASSED (Phone, Schema, PDF, Presets, Sorting, Anti-Repetition, Excel).");
}

runVerification().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
