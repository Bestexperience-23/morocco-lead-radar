import { NextResponse } from "next/server";
import { listLeads } from "@/lib/db/repository";
import { syncLeadsToGoogleSheets } from "@/lib/export/google-sheets";

export async function POST() {
  const leads = listLeads({ limit: 500 });
  const result = await syncLeadsToGoogleSheets(leads);
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
