import "server-only";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { getAppEnv } from "@/lib/config/env";

let dbInstance: DatabaseSync | null = null;
let initializedPath: string | null = null;

function ensureColumn(
  db: DatabaseSync,
  tableName: string,
  columnName: string,
  columnDef: string
): void {
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
  const exists = columns.some((c) => c.name === columnName);
  if (!exists) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDef}`);
  }
}

function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dedupe_key TEXT NOT NULL,
      name TEXT NOT NULL,
      owner_name TEXT,
      city_slug TEXT NOT NULL,
      city_name TEXT NOT NULL,
      neighborhood TEXT,
      category_slug TEXT NOT NULL,
      category_name TEXT NOT NULL,
      address TEXT,
      rating_value REAL,
      rating_count INTEGER,
      phone_raw TEXT,
      phone_e164 TEXT,
      whatsapp_e164 TEXT,
      whatsapp_url TEXT,
      email TEXT,
      email_mx_valid INTEGER,
      email_provider TEXT,
      opening_hours TEXT,
      price_range TEXT,
      completeness_level TEXT NOT NULL DEFAULT 'incomplete',
      website_url TEXT,
      domain TEXT,
      domain_intel_json TEXT,
      domain_age_bucket TEXT NOT NULL DEFAULT 'unknown',
      domain_days_to_expiry INTEGER,
      is_abandoned_site INTEGER NOT NULL DEFAULT 0,
      is_hot_lead INTEGER NOT NULL DEFAULT 0,
      instagram_url TEXT,
      facebook_url TEXT,
      social_presence_json TEXT,
      website_status TEXT NOT NULL DEFAULT 'unknown',
      tech_stack_json TEXT NOT NULL DEFAULT '[]',
      ad_pixels_json TEXT NOT NULL DEFAULT '[]',
      service_opportunities_json TEXT NOT NULL DEFAULT '[]',
      competitor_benchmark_json TEXT,
      screenshot_path TEXT,
      audit_report_json TEXT,
      ai_analysis_json TEXT,
      recommended_offer_json TEXT,
      financial_tier TEXT NOT NULL DEFAULT 'C',
      financial_score INTEGER NOT NULL DEFAULT 30,
      outreach_status TEXT NOT NULL DEFAULT 'new',
      is_starred INTEGER NOT NULL DEFAULT 0,
      follow_up_at TEXT,
      is_blacklisted INTEGER NOT NULL DEFAULT 0,
      duplicate_hits INTEGER NOT NULL DEFAULT 0,
      first_seen_run_id INTEGER,
      last_seen_run_id INTEGER,
      generated_message TEXT,
      notes TEXT,
      source TEXT NOT NULL,
      source_url TEXT,
      latitude REAL,
      longitude REAL,
      contacted_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lead_identities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      identity_type TEXT NOT NULL,
      identity_value TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(identity_type, identity_value)
    );

    CREATE TABLE IF NOT EXISTS scrape_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      city_slug TEXT NOT NULL,
      neighborhood TEXT,
      category_slug TEXT NOT NULL,
      keywords TEXT,
      sources_used_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'running',
      discovered_count INTEGER NOT NULL DEFAULT 0,
      created_count INTEGER NOT NULL DEFAULT 0,
      deduplicated_count INTEGER NOT NULL DEFAULT 0,
      analyzed_count INTEGER NOT NULL DEFAULT 0,
      error_count INTEGER NOT NULL DEFAULT 0,
      log_messages_json TEXT NOT NULL DEFAULT '[]',
      started_at TEXT NOT NULL,
      finished_at TEXT
    );

    CREATE TABLE IF NOT EXISTS scrape_run_leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id INTEGER NOT NULL REFERENCES scrape_runs(id) ON DELETE CASCADE,
      lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      is_duplicate INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL,
      seen_at TEXT NOT NULL,
      UNIQUE(run_id, lead_id)
    );

    CREATE TABLE IF NOT EXISTS blacklist_identities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      identity_type TEXT NOT NULL,
      identity_value TEXT NOT NULL,
      lead_name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(identity_type, identity_value)
    );

    CREATE TABLE IF NOT EXISTS outreach_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      channel TEXT NOT NULL,
      recipient TEXT,
      message_preview TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS message_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      language TEXT NOT NULL,
      scenario TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS saved_filter_presets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      filters_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // Idempotent migrations for existing databases created in earlier versions
  ensureColumn(db, "leads", "email_provider", "TEXT");
  ensureColumn(db, "leads", "opening_hours", "TEXT");
  ensureColumn(db, "leads", "price_range", "TEXT");
  ensureColumn(db, "leads", "completeness_level", "TEXT NOT NULL DEFAULT 'incomplete'");
  ensureColumn(db, "leads", "owner_name", "TEXT");
  ensureColumn(db, "leads", "service_opportunities_json", "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, "leads", "competitor_benchmark_json", "TEXT");
  ensureColumn(db, "leads", "screenshot_path", "TEXT");
  ensureColumn(db, "leads", "neighborhood", "TEXT");
  ensureColumn(db, "leads", "rating_value", "REAL");
  ensureColumn(db, "leads", "rating_count", "INTEGER");
  ensureColumn(db, "scrape_runs", "neighborhood", "TEXT");
  ensureColumn(db, "leads", "email_mx_valid", "INTEGER");
  ensureColumn(db, "leads", "ad_pixels_json", "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, "leads", "recommended_offer_json", "TEXT");
  ensureColumn(db, "leads", "is_starred", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "leads", "follow_up_at", "TEXT");
  ensureColumn(db, "leads", "is_blacklisted", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "leads", "duplicate_hits", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "leads", "first_seen_run_id", "INTEGER");
  ensureColumn(db, "leads", "last_seen_run_id", "INTEGER");
  ensureColumn(db, "leads", "domain_intel_json", "TEXT");
  ensureColumn(db, "leads", "domain_age_bucket", "TEXT NOT NULL DEFAULT 'unknown'");
  ensureColumn(db, "leads", "domain_days_to_expiry", "INTEGER");
  ensureColumn(db, "leads", "is_abandoned_site", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "leads", "is_hot_lead", "INTEGER NOT NULL DEFAULT 0");

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_leads_city ON leads(city_slug);
    CREATE INDEX IF NOT EXISTS idx_leads_category ON leads(category_slug);
    CREATE INDEX IF NOT EXISTS idx_leads_website_status ON leads(website_status);
    CREATE INDEX IF NOT EXISTS idx_leads_financial_tier ON leads(financial_tier);
    CREATE INDEX IF NOT EXISTS idx_leads_outreach_status ON leads(outreach_status);
    CREATE INDEX IF NOT EXISTS idx_leads_whatsapp ON leads(whatsapp_e164);
    CREATE INDEX IF NOT EXISTS idx_leads_starred ON leads(is_starred);
    CREATE INDEX IF NOT EXISTS idx_leads_blacklisted ON leads(is_blacklisted);
    CREATE INDEX IF NOT EXISTS idx_leads_duplicates ON leads(duplicate_hits);
    CREATE INDEX IF NOT EXISTS idx_leads_hot ON leads(is_hot_lead);
    CREATE INDEX IF NOT EXISTS idx_leads_domain_age ON leads(domain_age_bucket);
    CREATE INDEX IF NOT EXISTS idx_leads_domain_expiry ON leads(domain_days_to_expiry);
    CREATE INDEX IF NOT EXISTS idx_identities_lead ON lead_identities(lead_id);
    CREATE INDEX IF NOT EXISTS idx_outreach_lead ON outreach_logs(lead_id);
    CREATE INDEX IF NOT EXISTS idx_run_leads_run ON scrape_run_leads(run_id);
    CREATE INDEX IF NOT EXISTS idx_leads_neighborhood ON leads(neighborhood);
    CREATE INDEX IF NOT EXISTS idx_leads_followup ON leads(follow_up_at);
    CREATE INDEX IF NOT EXISTS idx_leads_completeness ON leads(completeness_level);
  `);

  const existingTemplates = db
    .prepare("SELECT COUNT(*) as c FROM message_templates")
    .get() as { c?: number };
  if ((existingTemplates.c ?? 0) === 0) {
    const now = new Date().toISOString();
    const insertTpl = db.prepare(
      "INSERT INTO message_templates (title, language, scenario, body, created_at) VALUES (?, ?, ?, ?, ?)"
    );
    insertTpl.run(
      "بدون موقع إلكتروني — بالدارجة",
      "darija",
      "no_website",
      "السلام عليكم {{owner}}، تحية طيبة.\nلاحظت عند مراجعة حضور {{name}} فـ {{city}} أن المشروع مازال ما عندوش موقع إلكتروني خاص يطلع للزبناء فـ Google ويحولهم مباشرة للحجز أو الواتساب.\nجهزنا تصور عملي ومقترح ديمو مخصص لكم. واش مناسب نصيفط ليكم الرابط تشوفوه؟",
      now
    );
    insertTpl.run(
      "موقع ضعيف — بالدارجة",
      "darija",
      "weak_website",
      "السلام عليكم {{owner}}، تحية طيبة.\nعند مراجعة الموقع ديالكم ({{domain}}) فـ {{city}} لاحظنا بعض النقط اللي كتأثر على تجربة الزائر فالهاتف: {{weakness}}.\nنقدرو نعاونوكم فـ تحديث الواجهة وإضافة ربط مباشر بالواتساب لرفع الطلبات. واش تحبو تشوفو التقرير المختصر؟",
      now
    );
    insertTpl.run(
      "تنبيه انتهاء الدومين — بالدارجة",
      "darija",
      "expiring_domain",
      "السلام عليكم {{owner}}،\nتنبيه سريع ومفيد: اسم النطاق ديالكم ({{domain}}) قرب يوصل لتاريخ الانتهاء (متبقي {{expiry_days}} يوم).\nبغيت نعلمكم باش تتفاداو أي توقف فالموقع أو البريد الإلكتروني، وإلا احتاجيتو تجديد وتحديث احترافي مرحبا.",
      now
    );
    insertTpl.run(
      "Prospection B2B — Français",
      "french",
      "general",
      "Bonjour {{owner}},\nEn analysant la présence digitale de {{name}} à {{city}}, j'ai relevé un axe d'amélioration concret : {{weakness}}.\nSouhaitez-vous recevoir un mini-audit en 1 page accompagné d'une démonstration interactive ?",
      now
    );
  }

  const agencyTemplates: Array<{
    title: string;
    language: "darija" | "french" | "arabic";
    scenario: string;
    body: string;
  }> = [
    {
      title: "QR Code + Menu Digital + Chatbot — بالدارجة",
      language: "darija",
      scenario: "no_website",
      body: "{السلام عليكم|تحية طيبة} {{owner}}.\nبخصوص {{name}} فـ {{city}}، لاحظنا أن {{competitors_stat}}. كنعاونو المحلات والمطاعم بإطلاق قائمة رقمية عبر Scan QR Code مربوطة بمساعد ذكي (Chatbot) فالواتساب لاستقبال الحجوزات والطلبيات أوتوماتيكياً.\nحضرنا ليكم نموذج تجريبي باسمكم، واش نصيفطو تشوفوه؟"
    },
    {
      title: "وكيل تأكيد الطلبيات/المواعيد + إعلانات — عيادات ومتاجر",
      language: "darija",
      scenario: "general",
      body: "{السلام عليكم|مرحبا} {{owner}}.\nكنساعدو الـ {{category}} فـ {{city}} يقلصو ضياع المواعيد والطلبيات عبر نظام تأكيد تلقائي (Agent de Confirmation) ومساعد ذكي على الواتساب مع واجهة احترافية جاهزة للإعلانات.\nإلا مناسبكم، نشارك معاكم الديمو التفاعلي فـ أقل من دقيقة."
    }
  ];

  const checkTpl = db.prepare("SELECT id FROM message_templates WHERE title = ? LIMIT 1");
  const insertAgencyTpl = db.prepare(
    "INSERT INTO message_templates (title, language, scenario, body, created_at) VALUES (?, ?, ?, ?, ?)"
  );
  const nowIso = new Date().toISOString();
  for (const tpl of agencyTemplates) {
    const exists = checkTpl.get(tpl.title) as { id?: number } | undefined;
    if (!exists?.id) {
      insertAgencyTpl.run(tpl.title, tpl.language, tpl.scenario, tpl.body, nowIso);
    }
  }

  // Clean legacy aggregator URLs/emails (e.g. maps.google.com, press@google.com) on existing databases
  db.exec(`
    UPDATE leads SET
      website_url = NULL,
      domain = NULL,
      domain_intel_json = NULL,
      domain_age_bucket = 'unknown',
      domain_days_to_expiry = NULL,
      is_abandoned_site = 0,
      website_status = 'none',
      generated_message = NULL
    WHERE domain IN ('maps.google.com', 'google.com', 'google.ma', 'dabadoc.com', 'goafricaonline.com', 'telecontact.ma', 'annuaire-gratuit.ma')
       OR website_url LIKE '%maps.google.com%';

    UPDATE leads SET
      email = NULL,
      email_mx_valid = NULL,
      email_provider = NULL
    WHERE email IN ('press@google.com', 'support@google.com', 'noreply@google.com')
       OR email LIKE '%@google.com';

    DELETE FROM lead_identities
    WHERE identity_type = 'domain'
      AND identity_value IN ('maps.google.com', 'google.com', 'google.ma', 'dabadoc.com', 'goafricaonline.com', 'telecontact.ma', 'annuaire-gratuit.ma');

    UPDATE message_templates
    SET body = REPLACE(body, 'تبارك الله عليكم', 'تحية طيبة')
    WHERE body LIKE '%تبارك الله عليكم%';

    UPDATE leads
    SET generated_message = NULL
    WHERE generated_message LIKE '%تبارك الله%تبارك الله%'
       OR generated_message LIKE '%maps.google.com%';
  `);

  const existingPresets = db
    .prepare("SELECT COUNT(*) as c FROM saved_filter_presets")
    .get() as { c?: number };
  if ((existingPresets.c ?? 0) === 0) {
    const insertPreset = db.prepare(
      "INSERT INTO saved_filter_presets (name, filters_json, created_at) VALUES (?, ?, ?)"
    );
    insertPreset.run(
      "مطاعم/مقاهي بلا QR Menu + واتساب",
      JSON.stringify({
        opportunityCode: "qr_digital_menu",
        hasWhatsappOnly: true,
        sortBy: "rating_desc"
      }),
      nowIso
    );
    insertPreset.run(
      "عيادات Tier A بلا موقع + واتساب",
      JSON.stringify({
        websiteStatus: "none",
        financialTier: "A",
        hasWhatsappOnly: true,
        sortBy: "financial_desc"
      }),
      nowIso
    );
    insertPreset.run(
      "شركات بإعلانات وموقع ضعيف",
      JSON.stringify({
        websiteStatus: "weak",
        hasAdPixelsOnly: true,
        sortBy: "financial_desc"
      }),
      nowIso
    );
    insertPreset.run(
      "دومينات قريبة تسالي (مرتبة بالأقرب)",
      JSON.stringify({
        expiringDomainOnly: true,
        sortBy: "expiring_asc"
      }),
      nowIso
    );
  }
}

export function getDb(customPath?: string): DatabaseSync {
  const targetPath = path.resolve(customPath ?? getAppEnv().DATABASE_PATH);

  if (dbInstance && initializedPath === targetPath) {
    return dbInstance;
  }

  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const db = new DatabaseSync(targetPath);
  initializeSchema(db);

  dbInstance = db;
  initializedPath = targetPath;
  return db;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
    initializedPath = null;
  }
}
