"use client";

import { Printer } from "lucide-react";

export function PrintReportButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-2 rounded-xl bg-[#0f5132] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0a3b24] print:hidden"
    >
      <Printer className="h-4 w-4" />
      <span>طباعة / حفظ كـ PDF</span>
    </button>
  );
}
