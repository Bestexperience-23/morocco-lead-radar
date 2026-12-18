import "server-only";
import { getAppEnv } from "@/lib/config/env";
import type { LeadRecord } from "@/lib/types/lead";

export interface GoogleSheetsSyncResult {
  readonly ok: boolean;
  readonly configured: boolean;
  readonly syncedRows: number;
  readonly message: string;
}

export async function syncLeadsToGoogleSheets(
  leads: readonly LeadRecord[]
): Promise<GoogleSheetsSyncResult> {
  const env = getAppEnv();
  if (
    !env.googleSheetsConfigured ||
    !env.GOOGLE_SHEETS_SPREADSHEET_ID ||
    !env.GOOGLE_SERVICE_ACCOUNT_EMAIL ||
    !env.GOOGLE_PRIVATE_KEY
  ) {
    return {
      ok: false,
      configured: false,
      syncedRows: 0,
      message:
        "Google Sheets غير مفعل بعد (أضف GOOGLE_SHEETS_SPREADSHEET_ID وبيانات Service Account في .env)."
    };
  }

  try {
    const { google } = await import("googleapis");
    const privateKey = env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, "\n");
    const auth = new google.auth.JWT({
      email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      key: privateKey,
      scopes: ["https://www.googleapis.com/auth/spreadsheets"]
    });

    const sheets = google.sheets({ version: "v4", auth });
    const tabName = env.GOOGLE_SHEETS_TAB_NAME;

    const header = [
      "ID",
      "Company",
      "City",
      "Category",
      "WhatsApp",
      "WhatsApp Link",
      "Phone",
      "Email",
      "Website",
      "Website Status",
      "Tech Stack",
      "Financial Tier",
      "Financial Score",
      "Weaknesses",
      "Instagram",
      "Facebook",
      "CRM Status",
      "Generated Message"
    ];

    const rows = leads.map((lead) => [
      String(lead.id),
      lead.name,
      lead.cityName,
      lead.categoryName,
      lead.whatsappE164 ?? "",
      lead.whatsappUrl ?? "",
      lead.phoneE164 ?? lead.phoneRaw ?? "",
      lead.email ?? "",
      lead.websiteUrl ?? "",
      lead.websiteStatus,
      lead.techStack.map((t) => t.name).join(", "),
      lead.financialTier,
      String(lead.financialScore),
      (lead.aiAnalysis?.weaknesses ?? lead.auditReport?.detectedIssues ?? []).join(" | "),
      lead.instagramUrl ?? "",
      lead.facebookUrl ?? "",
      lead.outreachStatus,
      lead.generatedMessage ?? ""
    ]);

    await sheets.spreadsheets.values.update({
      spreadsheetId: env.GOOGLE_SHEETS_SPREADSHEET_ID,
      range: `${tabName}!A1`,
      valueInputOption: "USER_ENTERED",
      requestBody: {
        values: [header, ...rows]
      }
    });

    return {
      ok: true,
      configured: true,
      syncedRows: rows.length,
      message: `تمت مزامنة ${rows.length} شركة بنجاح مع Google Sheets.`
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      syncedRows: 0,
      message: `فشلت مزامنة Google Sheets: ${err instanceof Error ? err.message : String(err)}`
    };
  }
}
