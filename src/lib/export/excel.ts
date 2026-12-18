import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { LeadRecord } from "@/lib/types/lead";

function formatWebsiteStatusLabel(status: LeadRecord["websiteStatus"]): string {
  switch (status) {
    case "none":
      return "بدون موقع";
    case "weak":
      return "موقع ضعيف";
    case "unreachable":
      return "موقع معطل";
    case "good":
      return "موقع جيد";
    case "unknown":
      return "غير مفحوص";
  }
}

export async function buildLeadsExcelBuffer(leads: readonly LeadRecord[]): Promise<Buffer> {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Morocco Lead Radar";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Moroccan Leads", {
    views: [{ state: "frozen", ySplit: 1 }]
  });

  sheet.columns = [
    { header: "ID", key: "id", width: 8 },
    { header: "ساخنة 🔥", key: "hot", width: 11 },
    { header: "مهتم ★", key: "starred", width: 10 },
    { header: "الشركة (Company)", key: "name", width: 28 },
    { header: "المدينة", key: "city", width: 16 },
    { header: "المجال", key: "category", width: 22 },
    { header: "واتساب مباشر", key: "whatsapp", width: 20 },
    { header: "الهاتف", key: "phone", width: 18 },
    { header: "البريد الإلكتروني", key: "email", width: 26 },
    { header: "صحة الإيميل MX", key: "mxValid", width: 14 },
    { header: "الموقع الإلكتروني", key: "website", width: 30 },
    { header: "حالة الموقع", key: "websiteStatus", width: 15 },
    { header: "عمر الدومين", key: "domainAge", width: 18 },
    { header: "تاريخ انتهاء الدومين", key: "domainExpiry", width: 20 },
    { header: "مسجل الدومين", key: "registrar", width: 22 },
    { header: "انتهاء SSL", key: "sslExpiry", width: 16 },
    { header: "موقع مهجور", key: "abandoned", width: 13 },
    { header: "التقنية المستعملة", key: "techStack", width: 24 },
    { header: "بيكسلات الإعلانات", key: "adPixels", width: 22 },
    { header: "التصنيف المالي", key: "tier", width: 15 },
    { header: "نقطة القوة المالية", key: "score", width: 14 },
    { header: "الباقة والسعر المقترح", key: "offer", width: 32 },
    { header: "نقط الضعف (AI / Audit)", key: "weaknesses", width: 46 },
    { header: "Instagram", key: "instagram", width: 30 },
    { header: "Facebook", key: "facebook", width: 30 },
    { header: "حالة التواصل", key: "outreachStatus", width: 16 },
    { header: "مرات التكرار", key: "duplicateHits", width: 12 },
    { header: "الرسالة التسويقية", key: "generatedMessage", width: 48 },
    { header: "المصدر", key: "source", width: 16 }
  ];

  const headerRow = sheet.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0F3D2E" }
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });

  for (const lead of leads) {
    const weaknessesList =
      lead.aiAnalysis?.weaknesses ?? lead.auditReport?.detectedIssues ?? [];
    const di = lead.domainIntel;
    const row = sheet.addRow({
      id: lead.id,
      hot: lead.isHotLead ? "🔥" : "",
      starred: lead.isStarred ? "★" : "",
      name: lead.name,
      city: lead.cityName,
      category: lead.categoryName,
      whatsapp: lead.whatsappE164 ?? "",
      phone: lead.phoneE164 ?? lead.phoneRaw ?? "",
      email: lead.email ?? "",
      mxValid:
        lead.emailMxValid === true
          ? "صالح (MX)"
          : lead.emailMxValid === false
            ? "غير صالح"
            : "",
      website: lead.websiteUrl ?? "",
      websiteStatus: formatWebsiteStatusLabel(lead.websiteStatus),
      domainAge:
        di?.ageYears !== null && di?.ageYears !== undefined
          ? `${di.ageYears} سنة (${di.createdAt?.slice(0, 10) ?? ""})`
          : "",
      domainExpiry:
        di?.expiresAt
          ? `${di.expiresAt.slice(0, 10)} (${di.daysUntilExpiry ?? ""} يوم)`
          : "",
      registrar: di?.registrar ?? "",
      sslExpiry:
        di?.sslDaysRemaining !== null && di?.sslDaysRemaining !== undefined
          ? `${di.sslDaysRemaining} يوم (${di.sslValid ? "صالح" : "منتهي/خطأ"})`
          : "",
      abandoned: lead.isAbandonedSite ? "نعم" : "",
      techStack: lead.techStack.map((t) => t.name).join(", "),
      adPixels: lead.adPixels.join(", "),
      tier: `Tier ${lead.financialTier}`,
      score: lead.financialScore,
      offer: lead.recommendedOffer
        ? `${lead.recommendedOffer.packageName} (${lead.recommendedOffer.priceRangeMad})`
        : "",
      weaknesses: weaknessesList.join(" | "),
      instagram: lead.instagramUrl ?? "",
      facebook: lead.facebookUrl ?? "",
      outreachStatus: lead.outreachStatus,
      duplicateHits: lead.duplicateHits,
      generatedMessage: lead.generatedMessage ?? "",
      source: lead.source
    });

    if (lead.whatsappUrl && lead.whatsappE164) {
      const waCell = row.getCell("whatsapp");
      waCell.value = {
        text: lead.whatsappE164,
        hyperlink: lead.whatsappUrl
      };
      waCell.font = { color: { argb: "FF047857" }, underline: true };
    }

    if (lead.websiteUrl) {
      const siteCell = row.getCell("website");
      siteCell.value = {
        text: lead.domain ?? lead.websiteUrl,
        hyperlink: lead.websiteUrl
      };
      siteCell.font = { color: { argb: "FF1D4ED8" }, underline: true };
    }

    const tierCell = row.getCell("tier");
    tierCell.alignment = { horizontal: "center" };
    if (lead.financialTier === "A") {
      tierCell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFD1FAE5" }
      };
      tierCell.font = { bold: true, color: { argb: "FF065F46" } };
    } else if (lead.financialTier === "B") {
      tierCell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFFEF3C7" }
      };
      tierCell.font = { bold: true, color: { argb: "FF92400E" } };
    }
  }

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(leads.length + 1, 1), column: 29 }
  };

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function autoSaveExcelExport(leads: readonly LeadRecord[]): Promise<string> {
  const exportsDir = path.resolve("./exports");
  fs.mkdirSync(exportsDir, { recursive: true });
  const latestPath = path.join(exportsDir, "morocco-leads-latest.xlsx");
  const buffer = await buildLeadsExcelBuffer(leads);
  fs.writeFileSync(latestPath, buffer);
  return latestPath;
}
