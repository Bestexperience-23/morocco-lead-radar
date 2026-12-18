import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, FileText } from "lucide-react";
import { DemoInteractivePreview } from "@/components/DemoInteractivePreview";
import { PrintReportButton } from "@/components/PrintReportButton";
import { getLeadById } from "@/lib/db/repository";

export const dynamic = "force-dynamic";

export default async function LeadMiniDemoPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    notFound();
  }

  const lead = getLeadById(numericId);
  if (!lead) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-[#f6f5f1] px-4 py-6 sm:px-6" dir="rtl">
      <div className="mx-auto max-w-5xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              <ArrowRight className="h-4 w-4" />
              <span>العودة للوحة التحكم</span>
            </Link>
            <Link
              href={`/report/${lead.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              <FileText className="h-4 w-4 text-[#0f5132]" />
              <span>فتح التقرير التقني (PDF)</span>
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
              نموذج تجريبي مخصص لـ: {lead.name}
            </span>
            <PrintReportButton />
          </div>
        </div>

        <DemoInteractivePreview
          businessName={lead.name}
          ownerName={lead.ownerName}
          cityName={lead.cityName}
          neighborhood={lead.neighborhood}
          categorySlug={lead.categorySlug}
          categoryName={lead.categoryName}
          phoneDisplay={lead.whatsappE164 ?? lead.phoneE164 ?? lead.phoneRaw}
          whatsappUrl={lead.whatsappUrl}
        />
      </div>
    </div>
  );
}
