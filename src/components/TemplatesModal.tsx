"use client";

import { useState, type FormEvent } from "react";
import { X, Plus, Trash2, FileText, Loader2 } from "lucide-react";
import type { MessageTemplateRecord } from "@/lib/types/lead";

interface TemplatesModalProps {
  readonly open: boolean;
  readonly templates: readonly MessageTemplateRecord[];
  readonly onClose: () => void;
  readonly onTemplatesChanged: (next: readonly MessageTemplateRecord[]) => void;
}

const VARIABLES = [
  "{{owner}}",
  "{{name}}",
  "{{city}}",
  "{{neighborhood}}",
  "{{category}}",
  "{{domain}}",
  "{{weakness}}",
  "{{expiry_days}}",
  "{{competitors_stat}}",
  "{{missing_tools}}"
] as const;

export function TemplatesModal({
  open,
  templates,
  onClose,
  onTemplatesChanged
}: TemplatesModalProps) {
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState<"darija" | "french" | "arabic">("darija");
  const [scenario, setScenario] = useState<MessageTemplateRecord["scenario"]>("general");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleAdd(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, language, scenario, body })
      });
      const data = (await res.json()) as {
        template?: MessageTemplateRecord;
        error?: string;
      };
      if (!res.ok || !data.template) {
        setError(data.error ?? "تعذر حفظ القالب");
        return;
      }
      onTemplatesChanged([data.template, ...templates]);
      setTitle("");
      setBody("");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    const res = await fetch(`/api/templates?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      onTemplatesChanged(templates.filter((t) => t.id !== id));
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="مدير قوالب الرسائل الجاهزة"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-100 px-6 py-4">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-emerald-800" />
            <div>
              <h2 className="text-base font-bold text-stone-900">مدير قوالب الرسائل الجاهزة</h2>
              <p className="text-xs text-stone-500">
                قوالب تتعمر تلقائياً بسمية الشركة، الحي، الدومين، ونقطة الضعف.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 md:grid-cols-12">
          {/* Existing Templates */}
          <div className="space-y-3 md:col-span-6">
            <h3 className="text-xs font-bold text-stone-700">القوالب المحفوظة ({templates.length})</h3>
            <div className="space-y-2.5">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="rounded-xl border border-stone-200 bg-stone-50/70 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-stone-900">{tpl.title}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
                        {tpl.language}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDelete(tpl.id)}
                        className="rounded p-1 text-stone-400 hover:bg-rose-50 hover:text-rose-700"
                        title="حذف القالب"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-1.5 whitespace-pre-line text-[11px] leading-relaxed text-stone-600">
                    {tpl.body}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Add New Template */}
          <form onSubmit={handleAdd} className="space-y-3 md:col-span-6">
            <h3 className="text-xs font-bold text-stone-700">إضافة قالب جديد</h3>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600">اسم القالب *</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: عرض موقع عيادة أسنان بالدارجة"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs focus:border-emerald-800 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-600">اللغة</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as "darija" | "french" | "arabic")}
                  className="w-full rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="darija">الدارجة المغربية</option>
                  <option value="french">Français</option>
                  <option value="arabic">العربية</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-600">السيناريو</label>
                <select
                  value={scenario}
                  onChange={(e) =>
                    setScenario(e.target.value as MessageTemplateRecord["scenario"])
                  }
                  className="w-full rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="general">عام</option>
                  <option value="no_website">بدون موقع</option>
                  <option value="weak_website">موقع ضعيف</option>
                  <option value="expiring_domain">دومين قرب يسالي</option>
                  <option value="abandoned_site">موقع مهجور</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600">نص الرسالة *</label>
              <textarea
                required
                rows={5}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="السلام عليكم {{name}} في {{city}}..."
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs leading-relaxed focus:border-emerald-800 focus:outline-none"
              />
              <div className="mt-1.5 flex flex-wrap gap-1">
                {VARIABLES.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setBody((prev) => `${prev}${prev ? " " : ""}${v}`)}
                    className="rounded-md border border-stone-200 bg-stone-50 px-1.5 py-0.5 font-mono text-[10px] text-stone-700 hover:bg-emerald-50"
                    dir="ltr"
                  >
                    {v}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[10px] text-stone-500">
                تقدر تستعمل صيغة التنويع التلقائي مثل{" "}
                <code className="rounded bg-stone-100 px-1" dir="ltr">
                  {"{السلام عليكم|أهلاً|مرحبا}"}
                </code>{" "}
                لتفادي تكرار نفس النص على واتساب.
              </p>
            </div>

            {error && (
              <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">{error}</div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0f5132] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#0a3b24] disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              <span>حفظ القالب</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
