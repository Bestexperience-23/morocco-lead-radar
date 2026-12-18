"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Archive,
  ArrowUpDown,
  Ban,
  Bookmark,
  Bot,
  CalendarClock,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Flame,
  History,
  Inbox,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquareQuote,
  Plus,
  Radar,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  UserCheck,
  X
} from "lucide-react";
import { AddLeadModal } from "@/components/AddLeadModal";
import { LeadDetailDrawer } from "@/components/LeadDetailDrawer";
import { MarketAnalyticsPanel } from "@/components/MarketAnalyticsPanel";
import { ScrapeLaunchBar, type SystemCapabilities } from "@/components/ScrapeLaunchBar";
import { TemplatesModal } from "@/components/TemplatesModal";
import {
  BUSINESS_CATEGORIES,
  MOROCCAN_CITIES,
  getNeighborhoodsForCity
} from "@/lib/morocco/catalog";
import { renderMessageTemplate } from "@/lib/outreach/template-renderer";
import type {
  DashboardMetrics,
  DataCompletenessLevel,
  DomainAgeBucket,
  FinancialTier,
  LeadRecord,
  LeadSortMode,
  LeadViewTab,
  MarketAnalyticsSummary,
  MessageTemplateRecord,
  OutreachPaceStats,
  OutreachStatus,
  SavedFilterPresetRecord,
  ScrapeRunRecord,
  ServiceOpportunityCode,
  WebsiteStatus
} from "@/lib/types/lead";

type WorkspaceSection = "live" | "inbox" | "archive";
type InboxSubTab = "hot" | "followup" | "starred" | "pipeline";
type ArchiveSubTab = "all" | "duplicates" | "blacklisted";

interface FilterState {
  readonly citySlug: string;
  readonly neighborhood: string;
  readonly categorySlug: string;
  readonly websiteStatus: "all" | WebsiteStatus;
  readonly financialTier: "all" | FinancialTier;
  readonly outreachStatus: "all" | OutreachStatus;
  readonly domainAgeBucket: "all" | DomainAgeBucket;
  readonly opportunityCode: "all" | ServiceOpportunityCode;
  readonly completeness: "all" | DataCompletenessLevel;
  readonly emailProvider: string;
  readonly sortBy: LeadSortMode;
  readonly expiringDomainOnly: boolean;
  readonly abandonedOnly: boolean;
  readonly hasWhatsappOnly: boolean;
  readonly hasEmailOnly: boolean;
  readonly hasContactOnly: boolean;
  readonly hasAdPixelsOnly: boolean;
  readonly mxValidOnly: boolean;
  readonly search: string;
}

const DEFAULT_FILTERS: FilterState = {
  citySlug: "all",
  neighborhood: "",
  categorySlug: "all",
  websiteStatus: "all",
  financialTier: "all",
  outreachStatus: "all",
  domainAgeBucket: "all",
  opportunityCode: "all",
  completeness: "all",
  emailProvider: "all",
  sortBy: "priority",
  expiringDomainOnly: false,
  abandonedOnly: false,
  hasWhatsappOnly: false,
  hasEmailOnly: false,
  hasContactOnly: false,
  hasAdPixelsOnly: false,
  mxValidOnly: false,
  search: ""
};

interface DashboardWorkspaceProps {
  readonly initialLeads: readonly LeadRecord[];
  readonly initialMetrics: DashboardMetrics;
  readonly initialAnalytics: MarketAnalyticsSummary;
  readonly initialRuns: readonly ScrapeRunRecord[];
  readonly initialTemplates: readonly MessageTemplateRecord[];
  readonly initialPresets: readonly SavedFilterPresetRecord[];
  readonly initialLatestRunId: number | null;
  readonly initialPaceStats: OutreachPaceStats;
  readonly capabilities: SystemCapabilities;
}

const WEBSITE_STATUS_META: Record<WebsiteStatus, { label: string; badgeClass: string }> = {
  none: {
    label: "بدون موقع",
    badgeClass: "bg-rose-50 text-rose-800 border-rose-200"
  },
  weak: {
    label: "موقع ضعيف",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200"
  },
  good: {
    label: "موقع جيد",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200"
  },
  unreachable: {
    label: "معطل / لا يفتح",
    badgeClass: "bg-red-50 text-red-800 border-red-200"
  },
  unknown: {
    label: "قيد الفحص",
    badgeClass: "bg-stone-100 text-stone-700 border-stone-200"
  }
};

const TIER_META: Record<FinancialTier, { label: string; badgeClass: string }> = {
  A: {
    label: "Tier A · ميزانية عالية",
    badgeClass: "bg-emerald-900 text-white border-emerald-950"
  },
  B: {
    label: "Tier B · متوسطة",
    badgeClass: "bg-sky-50 text-sky-900 border-sky-200"
  },
  C: {
    label: "Tier C · محدودة",
    badgeClass: "bg-stone-100 text-stone-700 border-stone-200"
  }
};

const OUTREACH_LABELS: Record<OutreachStatus, string> = {
  new: "جديد",
  ready: "جاهز للتواصل",
  contacted: "تم التواصل",
  replied: "تفاعل / جاوب",
  meeting: "موعد",
  won: "صفقة ناجحة",
  ignored: "تجاهل"
};

function buildLeadQueryParams(input: {
  readonly viewTab: LeadViewTab;
  readonly runId: number | null;
  readonly dueFollowUpOnly?: boolean;
  readonly filters: FilterState;
}): URLSearchParams {
  const params = new URLSearchParams();
  params.set("viewTab", input.viewTab);
  if (input.runId !== null) {
    params.set("runId", String(input.runId));
  }
  if (input.dueFollowUpOnly) {
    params.set("dueFollowUpOnly", "true");
  }
  if (input.filters.citySlug !== "all") {
    params.set("citySlug", input.filters.citySlug);
  }
  if (input.filters.neighborhood.trim().length > 0) {
    params.set("neighborhood", input.filters.neighborhood.trim());
  }
  if (input.filters.categorySlug !== "all") {
    params.set("categorySlug", input.filters.categorySlug);
  }
  if (input.filters.websiteStatus !== "all") {
    params.set("websiteStatus", input.filters.websiteStatus);
  }
  if (input.filters.financialTier !== "all") {
    params.set("financialTier", input.filters.financialTier);
  }
  if (input.filters.outreachStatus !== "all") {
    params.set("outreachStatus", input.filters.outreachStatus);
  }
  if (input.filters.domainAgeBucket !== "all") {
    params.set("domainAgeBucket", input.filters.domainAgeBucket);
  }
  if (input.filters.opportunityCode !== "all") {
    params.set("opportunityCode", input.filters.opportunityCode);
  }
  if (input.filters.completeness !== "all") {
    params.set("completeness", input.filters.completeness);
  }
  if (input.filters.emailProvider !== "all") {
    params.set("emailProvider", input.filters.emailProvider);
  }
  if (input.filters.sortBy !== "priority") {
    params.set("sortBy", input.filters.sortBy);
  }
  if (input.filters.expiringDomainOnly) params.set("expiringDomainOnly", "true");
  if (input.filters.abandonedOnly) params.set("abandonedOnly", "true");
  if (input.filters.hasWhatsappOnly) params.set("hasWhatsappOnly", "true");
  if (input.filters.hasEmailOnly) params.set("hasEmailOnly", "true");
  if (input.filters.hasContactOnly) params.set("hasContactOnly", "true");
  if (input.filters.hasAdPixelsOnly) params.set("hasAdPixelsOnly", "true");
  if (input.filters.mxValidOnly) params.set("mxValidOnly", "true");
  if (input.filters.search.trim().length > 0) {
    params.set("search", input.filters.search.trim());
  }
  params.set("limit", "300");
  return params;
}

function getCityLabel(slug: string): string {
  if (slug === "all") return "كل المدن";
  const found = MOROCCAN_CITIES.find((c) => c.slug === slug);
  return found ? found.nameAr : slug;
}

function getCategoryLabel(slug: string): string {
  if (slug === "all") return "كل المجالات";
  const found = BUSINESS_CATEGORIES.find((c) => c.slug === slug);
  return found ? found.nameAr : slug;
}

function formatRunDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("ar-MA", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16);
  }
}

function buildGmailComposeUrl(lead: LeadRecord): string {
  const to = lead.email ?? "";
  const subject = encodeURIComponent(`مقترح تطوير الحضور الرقمي لـ ${lead.name}`);
  const fallbackBody = renderMessageTemplate(
    "السلام عليكم {{owner}}، تحية طيبة.\n\nلاحظنا عند مراجعة حضور {{name}} في {{city}} بعض النقاط المهمة: {{weakness}}.\nنقدرو نعاونوكم عبر {{missing_tools}} لرفع المواعيد والطلبات.",
    lead
  );
  const body = encodeURIComponent(lead.generatedMessage?.trim() || fallbackBody);
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${subject}&body=${body}`;
}

export function DashboardWorkspace({
  initialLeads,
  initialMetrics,
  initialAnalytics,
  initialRuns,
  initialTemplates,
  initialPresets,
  initialLatestRunId,
  initialPaceStats,
  capabilities
}: DashboardWorkspaceProps) {
  const [workspace, setWorkspace] = useState<WorkspaceSection>("live");
  const [liveScope, setLiveScope] = useState<"current_run" | "all_fresh">(
    initialLatestRunId !== null ? "current_run" : "all_fresh"
  );
  const [activeLiveRunId, setActiveLiveRunId] = useState<number | null>(initialLatestRunId);
  const [inboxSubTab, setInboxSubTab] = useState<InboxSubTab>("hot");
  const [archiveSubTab, setArchiveSubTab] = useState<ArchiveSubTab>("all");
  const [selectedArchiveRunId, setSelectedArchiveRunId] = useState<number | null>(null);
  const [showArchiveAnalytics, setShowArchiveAnalytics] = useState(false);

  const [leads, setLeads] = useState<readonly LeadRecord[]>(initialLeads);
  const [metrics, setMetrics] = useState<DashboardMetrics>(initialMetrics);
  const [analytics, setAnalytics] = useState<MarketAnalyticsSummary>(initialAnalytics);
  const [runs, setRuns] = useState<readonly ScrapeRunRecord[]>(initialRuns);
  const [templates, setTemplates] = useState<readonly MessageTemplateRecord[]>(initialTemplates);
  const [presets, setPresets] = useState<readonly SavedFilterPresetRecord[]>(initialPresets);
  const [activePresetId, setActivePresetId] = useState<number | null>(null);
  const [showSavePresetBox, setShowSavePresetBox] = useState(false);
  const [presetNameInput, setPresetNameInput] = useState("");
  const [paceStats, setPaceStats] = useState<OutreachPaceStats>(initialPaceStats);

  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [loadingLeads, setLoadingLeads] = useState(false);
  const [selectedLeadId, setSelectedLeadId] = useState<number | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showTemplatesModal, setShowTemplatesModal] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [whatsappLoadingId, setWhatsappLoadingId] = useState<number | null>(null);

  const [sheetSyncState, setSheetSyncState] = useState<
    | { status: "idle" }
    | { status: "loading" }
    | { status: "done"; message: string; ok: boolean }
  >({ status: "idle" });
  const [lastExportNotice, setLastExportNotice] = useState<string | null>(null);

  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const effectiveQuery = useCallback(
    (
      nextWorkspace: WorkspaceSection,
      nextLiveScope: "current_run" | "all_fresh",
      nextLiveRunId: number | null,
      nextInboxTab: InboxSubTab,
      nextArchiveTab: ArchiveSubTab,
      nextArchiveRunId: number | null
    ): { viewTab: LeadViewTab; runId: number | null; dueFollowUpOnly?: boolean } => {
      if (nextWorkspace === "live") {
        if (nextLiveScope === "current_run" && nextLiveRunId !== null) {
          return { viewTab: "all", runId: nextLiveRunId };
        }
        return { viewTab: "fresh", runId: null };
      }
      if (nextWorkspace === "inbox") {
        if (nextInboxTab === "hot") return { viewTab: "hot", runId: null };
        if (nextInboxTab === "followup") {
          return { viewTab: "all", runId: null, dueFollowUpOnly: true };
        }
        if (nextInboxTab === "starred") return { viewTab: "starred", runId: null };
        return { viewTab: "all", runId: null };
      }
      return { viewTab: nextArchiveTab, runId: nextArchiveRunId };
    },
    []
  );

  const fetchFilteredLeads = useCallback(
    async (
      queryConfig: { viewTab: LeadViewTab; runId: number | null; dueFollowUpOnly?: boolean },
      filterSnapshot: FilterState
    ) => {
      setLoadingLeads(true);
      try {
        const params = buildLeadQueryParams({
          viewTab: queryConfig.viewTab,
          runId: queryConfig.runId,
          dueFollowUpOnly: queryConfig.dueFollowUpOnly,
          filters: filterSnapshot
        });
        const response = await fetch(`/api/leads?${params.toString()}`, {
          cache: "no-store"
        });
        if (!response.ok) return;
        const data = (await response.json()) as {
          leads: LeadRecord[];
          metrics: DashboardMetrics;
          analytics: MarketAnalyticsSummary;
          paceStats?: OutreachPaceStats;
        };
        setLeads(data.leads);
        setMetrics(data.metrics);
        setAnalytics(data.analytics);
        if (data.paceStats) {
          setPaceStats(data.paceStats);
        }
      } finally {
        setLoadingLeads(false);
      }
    },
    []
  );

  const currentQueryConfig = useMemo(
    () =>
      effectiveQuery(
        workspace,
        liveScope,
        activeLiveRunId,
        inboxSubTab,
        archiveSubTab,
        selectedArchiveRunId
      ),
    [
      effectiveQuery,
      workspace,
      liveScope,
      activeLiveRunId,
      inboxSubTab,
      archiveSubTab,
      selectedArchiveRunId
    ]
  );

  const refreshCurrentView = useCallback(
    (overrideFilters?: FilterState) => {
      void fetchFilteredLeads(currentQueryConfig, overrideFilters ?? filters);
    },
    [currentQueryConfig, fetchFilteredLeads, filters]
  );

  const handleWorkspaceChange = (next: WorkspaceSection) => {
    setWorkspace(next);
    const config = effectiveQuery(
      next,
      liveScope,
      activeLiveRunId,
      inboxSubTab,
      archiveSubTab,
      selectedArchiveRunId
    );
    void fetchFilteredLeads(config, filters);
  };

  const handleLiveScopeChange = (nextScope: "current_run" | "all_fresh", runIdOverride?: number | null) => {
    const resolvedRunId = runIdOverride !== undefined ? runIdOverride : activeLiveRunId;
    setLiveScope(nextScope);
    if (runIdOverride !== undefined) {
      setActiveLiveRunId(runIdOverride);
    }
    const config = effectiveQuery(
      "live",
      nextScope,
      resolvedRunId,
      inboxSubTab,
      archiveSubTab,
      selectedArchiveRunId
    );
    void fetchFilteredLeads(config, filters);
  };

  const handleInboxTabChange = (nextTab: InboxSubTab) => {
    setInboxSubTab(nextTab);
    const config = effectiveQuery(
      "inbox",
      liveScope,
      activeLiveRunId,
      nextTab,
      archiveSubTab,
      selectedArchiveRunId
    );
    void fetchFilteredLeads(config, filters);
  };

  const handleArchiveTabChange = (nextTab: ArchiveSubTab) => {
    setArchiveSubTab(nextTab);
    const config = effectiveQuery(
      "archive",
      liveScope,
      activeLiveRunId,
      inboxSubTab,
      nextTab,
      selectedArchiveRunId
    );
    void fetchFilteredLeads(config, filters);
  };

  const handleArchiveRunSelect = (runId: number | null) => {
    setSelectedArchiveRunId(runId);
    const config = effectiveQuery(
      "archive",
      liveScope,
      activeLiveRunId,
      inboxSubTab,
      archiveSubTab,
      runId
    );
    void fetchFilteredLeads(config, filters);
  };

  const applyFilterPatch = (patch: Partial<FilterState>, immediate = true) => {
    const nextFilters = { ...filters, ...patch };
    setActivePresetId(null);
    setFilters(nextFilters);
    if (immediate) {
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
      }
      void fetchFilteredLeads(currentQueryConfig, nextFilters);
    }
  };

  const handleApplyPreset = (preset: SavedFilterPresetRecord) => {
    try {
      const parsed = JSON.parse(preset.filtersJson) as Partial<FilterState>;
      const merged: FilterState = { ...DEFAULT_FILTERS, ...parsed };
      setFilters(merged);
      setActivePresetId(preset.id);
      void fetchFilteredLeads(currentQueryConfig, merged);
    } catch {
      // Ignore malformed preset JSON
    }
  };

  const handleSavePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = presetNameInput.trim();
    if (cleanName.length < 2) return;
    const response = await fetch("/api/presets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: cleanName,
        filtersJson: JSON.stringify(filters)
      })
    });
    if (!response.ok) return;
    const data = (await response.json()) as { preset?: SavedFilterPresetRecord };
    if (data.preset) {
      setPresets((prev) => [data.preset!, ...prev]);
      setActivePresetId(data.preset.id);
      setPresetNameInput("");
      setShowSavePresetBox(false);
    }
  };

  const handleDeletePreset = async (id: number) => {
    const res = await fetch(`/api/presets?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      setPresets((prev) => prev.filter((p) => p.id !== id));
      if (activePresetId === id) {
        setActivePresetId(null);
      }
    }
  };

  const handleSearchInputChange = (value: string) => {
    const nextFilters = { ...filters, search: value };
    setFilters(nextFilters);
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }
    searchTimerRef.current = setTimeout(() => {
      void fetchFilteredLeads(currentQueryConfig, nextFilters);
    }, 320);
  };

  const clearAllFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setActivePresetId(null);
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }
    void fetchFilteredLeads(currentQueryConfig, DEFAULT_FILTERS);
  };

  const handleJobFinished = (run: ScrapeRunRecord, exportPath: string | null) => {
    setRuns((prev) => [run, ...prev.filter((r) => r.id !== run.id)].slice(0, 20));
    setWorkspace("live");
    setLiveScope("current_run");
    setActiveLiveRunId(run.id);
    if (exportPath) {
      setLastExportNotice(`تم حفظ ملف Excel تلقائياً: ${exportPath}`);
    }
    const cleanFilters: FilterState = { ...DEFAULT_FILTERS };
    setFilters(cleanFilters);
    void fetchFilteredLeads({ viewTab: "all", runId: run.id }, cleanFilters);
  };

  const handleLeadUpdated = (updated: LeadRecord) => {
    setLeads((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    void fetchFilteredLeads(currentQueryConfig, filters);
  };

  const handleInlineOutreachChange = async (leadId: number, status: OutreachStatus) => {
    const response = await fetch(`/api/leads/${leadId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ outreachStatus: status })
    });
    if (!response.ok) return;
    const data = (await response.json()) as { lead: LeadRecord };
    handleLeadUpdated(data.lead);
  };

  const handleToggleStar = async (lead: LeadRecord) => {
    const response = await fetch(`/api/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isStarred: !lead.isStarred })
    });
    if (!response.ok) return;
    const data = (await response.json()) as { lead: LeadRecord };
    handleLeadUpdated(data.lead);
  };

  const handleToggleBlacklist = async (lead: LeadRecord) => {
    const response = await fetch(`/api/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isBlacklisted: !lead.isBlacklisted })
    });
    if (!response.ok) return;
    if (selectedLeadId === lead.id) {
      setSelectedLeadId(null);
    }
    void fetchFilteredLeads(currentQueryConfig, filters);
  };

  const handleQuickWhatsapp = async (lead: LeadRecord) => {
    setWhatsappLoadingId(lead.id);
    try {
      const response = await fetch(`/api/leads/${lead.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "quick_whatsapp", language: "darija" })
      });
      if (!response.ok) return;
      const data = (await response.json()) as { lead: LeadRecord; launchUrl: string };
      handleLeadUpdated(data.lead);
      window.open(data.launchUrl, "_blank", "noopener,noreferrer");
    } finally {
      setWhatsappLoadingId(null);
    }
  };

  const handleCopyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        setCopiedKey(null);
      }, 1600);
    } catch {
      // Clipboard fallback ignored silently if blocked
    }
  };

  const handleSyncSheets = async () => {
    setSheetSyncState({ status: "loading" });
    try {
      const response = await fetch("/api/export/sheets", { method: "POST" });
      const data = (await response.json()) as { ok: boolean; message: string };
      setSheetSyncState({
        status: "done",
        ok: data.ok,
        message: data.message
      });
    } catch (error) {
      setSheetSyncState({
        status: "done",
        ok: false,
        message: error instanceof Error ? error.message : "فشل التزامن"
      });
    }
  };

  const displayedLeads = useMemo(() => {
    if (workspace === "inbox" && inboxSubTab === "pipeline") {
      return leads.filter(
        (lead) =>
          lead.outreachStatus === "ready" ||
          lead.outreachStatus === "contacted" ||
          lead.outreachStatus === "replied" ||
          lead.outreachStatus === "meeting"
      );
    }
    return leads;
  }, [inboxSubTab, leads, workspace]);

  const selectedLead = useMemo(
    () => leads.find((item) => item.id === selectedLeadId) ?? null,
    [leads, selectedLeadId]
  );

  const activeLiveRun = useMemo(
    () => runs.find((r) => r.id === activeLiveRunId) ?? null,
    [activeLiveRunId, runs]
  );

  const selectedArchiveRun = useMemo(
    () => runs.find((r) => r.id === selectedArchiveRunId) ?? null,
    [runs, selectedArchiveRunId]
  );

  const neighborhoodSuggestions = useMemo(
    () => getNeighborhoodsForCity(filters.citySlug),
    [filters.citySlug]
  );

  const excelDownloadUrl = useMemo(() => {
    const params = buildLeadQueryParams({
      viewTab: currentQueryConfig.viewTab,
      runId: currentQueryConfig.runId,
      dueFollowUpOnly: currentQueryConfig.dueFollowUpOnly,
      filters
    });
    params.delete("limit");
    return `/api/export/excel?${params.toString()}`;
  }, [currentQueryConfig, filters]);

  const advancedFilterCount = useMemo(() => {
    let count = 0;
    if (filters.citySlug !== "all") count += 1;
    if (filters.neighborhood.trim().length > 0) count += 1;
    if (filters.categorySlug !== "all") count += 1;
    if (filters.financialTier !== "all") count += 1;
    if (filters.outreachStatus !== "all") count += 1;
    if (filters.domainAgeBucket !== "all") count += 1;
    if (filters.opportunityCode !== "all") count += 1;
    if (filters.completeness !== "all") count += 1;
    if (filters.emailProvider !== "all") count += 1;
    if (filters.expiringDomainOnly) count += 1;
    if (filters.abandonedOnly) count += 1;
    if (filters.hasAdPixelsOnly) count += 1;
    if (filters.mxValidOnly) count += 1;
    return count;
  }, [filters]);

  const hasAnyActiveFilter =
    advancedFilterCount > 0 ||
    filters.websiteStatus !== "all" ||
    filters.sortBy !== "priority" ||
    filters.hasWhatsappOnly ||
    filters.hasEmailOnly ||
    filters.hasContactOnly ||
    filters.search.trim().length > 0;

  return (
    <div className="min-h-screen bg-[#f6f5f1] text-[#161816]" dir="rtl">
      {/* Top Sticky Workspace Header */}
      <header className="sticky top-0 z-30 border-b border-[#e4e2da] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand Identity */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0f5132] text-white shadow-sm">
              <Radar className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-[#161816] sm:text-lg">
                رادار الشركات المغربية
              </h1>
              <p className="text-[11px] text-[#585b56]">
                استهداف الأحياء، فحص الدومينات والإعلانات، والتواصل المباشر
              </p>
            </div>
          </div>

          {/* 3-Section Primary Switcher */}
          <nav
            aria-label="أقسام لوحة التحكم"
            className="flex items-center gap-1 rounded-xl border border-[#e4e2da] bg-[#f6f5f1] p-1"
          >
            <button
              type="button"
              onClick={() => handleWorkspaceChange("live")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all active:scale-[0.98] ${
                workspace === "live"
                  ? "bg-[#0f5132] text-white shadow-sm"
                  : "text-[#585b56] hover:bg-white hover:text-[#161816]"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              البحث الحي الآن
            </button>
            <button
              type="button"
              onClick={() => handleWorkspaceChange("inbox")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all active:scale-[0.98] ${
                workspace === "inbox"
                  ? "bg-[#0f5132] text-white shadow-sm"
                  : "text-[#585b56] hover:bg-white hover:text-[#161816]"
              }`}
            >
              <Inbox className="h-3.5 w-3.5" />
              المتابعة والمهمين
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                  workspace === "inbox"
                    ? "bg-white/20 text-white"
                    : "bg-[#e4e2da] text-[#161816]"
                }`}
              >
                {metrics.hotLeadsCount + metrics.starredCount}
              </span>
            </button>
              <button
              type="button"
              onClick={() => handleWorkspaceChange("archive")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all active:scale-[0.98] ${
                workspace === "archive"
                  ? "bg-[#0f5132] text-white shadow-sm"
                  : "text-[#585b56] hover:bg-white hover:text-[#161816]"
              }`}
            >
              <Archive className="h-3.5 w-3.5" />
              الأرشيف وسجل الأبحاث
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] tabular-nums ${
                  workspace === "archive"
                    ? "bg-white/20 text-white"
                    : "bg-[#e4e2da] text-[#161816]"
                }`}
              >
                {metrics.totalLeads}
              </span>
            </button>
          </nav>

          {/* Header Tools Cluster */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTemplatesModal(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#e4e2da] bg-white px-3 text-xs font-semibold text-[#161816] transition-all hover:bg-[#f6f5f1] active:scale-[0.98]"
            >
              <MessageSquareQuote className="h-3.5 w-3.5 text-[#0f5132]" />
              <span>قوالب الرسائل</span>
              <span className="rounded-md bg-[#eeece5] px-1.5 py-0.5 text-[10px] tabular-nums text-[#161816]">
                {templates.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#e4e2da] bg-white px-3 text-xs font-semibold text-[#161816] transition-all hover:bg-[#f6f5f1] active:scale-[0.98]"
            >
              <Plus className="h-3.5 w-3.5 text-[#0f5132]" />
              <span>إضافة شركة</span>
            </button>

            <a
              href={excelDownloadUrl}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#0f5132]/25 bg-[#0f5132]/10 px-3 text-xs font-semibold text-[#0f5132] transition-all hover:bg-[#0f5132]/15 active:scale-[0.98]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Excel</span>
            </a>

            <button
              type="button"
              onClick={handleSyncSheets}
              disabled={!capabilities.googleSheetsConfigured || sheetSyncState.status === "loading"}
              title={
                capabilities.googleSheetsConfigured
                  ? "مزامنة إلى Google Sheets"
                  : "أضف بيانات Google Service Account في .env لتفعيل المزامنة"
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#e4e2da] bg-white px-3 text-xs font-semibold text-[#585b56] transition-all hover:bg-[#f6f5f1] disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.98]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>
                {sheetSyncState.status === "loading" ? "جاري المزامنة..." : "Sheets"}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6">
        {/* Notifications */}
        {(sheetSyncState.status === "done" || lastExportNotice) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-2.5 text-xs text-emerald-950">
            <div className="space-y-0.5">
              {lastExportNotice && <p className="font-medium">{lastExportNotice}</p>}
              {sheetSyncState.status === "done" && (
                <p className={sheetSyncState.ok ? "text-emerald-900" : "text-rose-800"}>
                  {sheetSyncState.message}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setLastExportNotice(null);
                setSheetSyncState({ status: "idle" });
              }}
              className="rounded-lg p-1 text-emerald-900 hover:bg-emerald-100"
              aria-label="إغلاق التنبيه"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Compact 4-Card KPI Strip */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#e4e2da] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <p className="text-xs font-medium text-[#585b56]">الجديد وإجمالي القاعدة</p>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-bold tracking-tight tabular-nums text-[#161816]">
                {metrics.freshLeadsCount}
              </span>
              <span className="rounded-lg bg-[#eeece5] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#585b56]">
                الكل: {metrics.totalLeads}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#585b56]">
              مكرر تم رصده: <span className="tabular-nums font-semibold">{metrics.duplicateLeadsCount}</span>
            </p>
          </div>

          <div className="rounded-2xl border border-[#e4e2da] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <p className="text-xs font-medium text-[#585b56]">فرص إنشاء أو تطوير موقع</p>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-bold tracking-tight tabular-nums text-rose-700">
                {metrics.noWebsiteCount + metrics.weakWebsiteCount}
              </span>
              <span className="rounded-lg bg-rose-50 px-2 py-0.5 text-[11px] font-medium tabular-nums text-rose-800">
                بدون موقع: {metrics.noWebsiteCount}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#585b56]">
              مواقع ضعيفة: <span className="tabular-nums font-semibold">{metrics.weakWebsiteCount}</span>
            </p>
          </div>

          <div className="rounded-2xl border border-[#e4e2da] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <p className="text-xs font-medium text-[#585b56]">قنوات التواصل الجاهزة</p>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-bold tracking-tight tabular-nums text-[#0f5132]">
                {metrics.withWhatsappCount}
              </span>
              <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-medium tabular-nums text-emerald-900">
                إيميل: {metrics.withEmailCount}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#585b56]">
              أرقام واتساب مباشرة (+212 6/7)
            </p>
          </div>

          <div className="rounded-2xl border border-[#e4e2da] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <p className="text-xs font-medium text-[#585b56]">إشارات ذهبية وميزانية A</p>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-bold tracking-tight tabular-nums text-amber-700">
                {metrics.hotLeadsCount}
              </span>
              <span className="rounded-lg bg-amber-50 px-2 py-0.5 text-[11px] font-medium tabular-nums text-amber-900">
                Tier A: {metrics.tierACount}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#585b56]">
              دومين قريب: <span className="tabular-nums font-semibold">{metrics.expiringDomainsCount}</span> · إعلانات:{" "}
              <span className="tabular-nums font-semibold">{metrics.adPixelsCount}</span>
            </p>
          </div>
        </section>

        {/* SECTION 1: LIVE SEARCH */}
        {workspace === "live" && (
          <div className="space-y-4">
            <ScrapeLaunchBar capabilities={capabilities} onJobFinished={handleJobFinished} />

            {/* Current Live Batch Banner */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e4e2da] bg-white px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {liveScope === "current_run" && activeLiveRun ? (
                  <>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#0f5132] px-2.5 py-1 font-bold text-white">
                      <Sparkles className="h-3.5 w-3.5" />
                      نتائج البحث الحالي #{activeLiveRun.id}
                    </span>
                    <span className="font-semibold text-[#161816]">
                      {getCityLabel(activeLiveRun.citySlug)}
                      {activeLiveRun.neighborhood ? ` · حي ${activeLiveRun.neighborhood}` : ""} —{" "}
                      {getCategoryLabel(activeLiveRun.categorySlug)}
                    </span>
                    <span className="text-[#585b56] tabular-nums">
                      ({displayedLeads.length} معروض الآن · جديد: {activeLiveRun.createdCount} · دمج:{" "}
                      {activeLiveRun.deduplicatedCount})
                    </span>
                  </>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-bold text-emerald-900">
                      <Sparkles className="h-3.5 w-3.5" />
                      الداتا الجديدة غير المكررة
                    </span>
                    <span className="text-[#585b56]">
                      كتعرض الشركات اللي تكتاشفت أول مرة فقط بدون خلطها مع الأرشيف القديم.
                    </span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {liveScope === "current_run" ? (
                  <>
                    {activeLiveRunId !== null && (
                      <a
                        href={`/api/export/excel?runId=${activeLiveRunId}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#0f5132]/30 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-[#0f5132] hover:bg-emerald-100"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Excel لهذا البحث فقط
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleLiveScopeChange("all_fresh")}
                      className="rounded-lg border border-[#e4e2da] bg-[#f6f5f1] px-2.5 py-1 text-xs font-semibold text-[#161816] hover:bg-[#eeece5]"
                    >
                      عرض كل الجديد ({metrics.freshLeadsCount})
                    </button>
                  </>
                ) : (
                  runs[0] && (
                    <button
                      type="button"
                      onClick={() =>
                        handleLiveScopeChange("current_run", runs[0]?.id ?? null)
                      }
                      className="rounded-lg border border-[#0f5132]/30 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-[#0f5132] hover:bg-emerald-100"
                    >
                      نتائج آخر عملية بحث (#{runs[0].id})
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        )}

        {/* SECTION 2: INBOX & SHORTLIST */}
        {workspace === "inbox" && (
          <section className="space-y-2.5 rounded-2xl border border-[#e4e2da] bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleInboxTabChange("hot")}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                    inboxSubTab === "hot"
                      ? "bg-amber-600 text-white shadow-sm"
                      : "border border-[#e4e2da] bg-[#f6f5f1] text-[#161816] hover:bg-[#eeece5]"
                  }`}
                >
                  <Flame className="h-3.5 w-3.5" />
                  الفرص الساخنة ({metrics.hotLeadsCount})
                </button>
                <button
                  type="button"
                  onClick={() => handleInboxTabChange("followup")}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                    inboxSubTab === "followup"
                      ? "bg-rose-700 text-white shadow-sm"
                      : "border border-[#e4e2da] bg-[#f6f5f1] text-[#161816] hover:bg-[#eeece5]"
                  }`}
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  متابعة مستحقة اليوم ({metrics.dueFollowUpCount})
                </button>
                <button
                  type="button"
                  onClick={() => handleInboxTabChange("starred")}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                    inboxSubTab === "starred"
                      ? "bg-[#0f5132] text-white shadow-sm"
                      : "border border-[#e4e2da] bg-[#f6f5f1] text-[#161816] hover:bg-[#eeece5]"
                  }`}
                >
                  <Star className="h-3.5 w-3.5" />
                  المفضلة والمهتم بهم ({metrics.starredCount})
                </button>
                <button
                  type="button"
                  onClick={() => handleInboxTabChange("pipeline")}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                    inboxSubTab === "pipeline"
                      ? "bg-[#0f5132] text-white shadow-sm"
                      : "border border-[#e4e2da] bg-[#f6f5f1] text-[#161816] hover:bg-[#eeece5]"
                  }`}
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  قيد المتابعة ({metrics.contactedCount})
                </button>
              </div>

              {/* Anti-Ban WhatsApp Pace Meter */}
              <div
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-[11px] font-semibold tabular-nums ${
                  paceStats.safetyLevel === "slow_down"
                    ? "border-rose-300 bg-rose-50 text-rose-900"
                    : paceStats.safetyLevel === "caution"
                      ? "border-amber-300 bg-amber-50 text-amber-900"
                      : "border-emerald-200 bg-emerald-50 text-emerald-900"
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span>
                  حماية واتساب: {paceStats.sentLastHour}/{paceStats.recommendedMaxPerHour} رسالة فآخر ساعة
                  {" · "}اليوم: {paceStats.sentToday}
                </span>
              </div>
            </div>
          </section>
        )}

        {/* SECTION 3: ARCHIVE, RUN HISTORY & ANALYTICS */}
        {workspace === "archive" && (
          <section className="space-y-4">
            {/* Saved Scrape Runs History */}
            <div className="rounded-2xl border border-[#e4e2da] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-[#0f5132]" />
                  <h2 className="text-sm font-bold text-[#161816]">
                    سجل عمليات البحث السابقة ({runs.length})
                  </h2>
                  <span className="text-xs text-[#585b56]">
                    اضغط على أي عملية باش تشوف الداتا ديالها بوحدها
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {selectedArchiveRunId !== null && (
                    <button
                      type="button"
                      onClick={() => handleArchiveRunSelect(null)}
                      className="rounded-lg border border-[#e4e2da] bg-[#f6f5f1] px-2.5 py-1 text-xs font-semibold text-[#161816] hover:bg-[#eeece5]"
                    >
                      عرض كل الأرشيف (بدون تقييد ببحث)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowArchiveAnalytics((prev) => !prev)}
                    className="rounded-lg border border-[#0f5132]/30 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-[#0f5132] hover:bg-emerald-100"
                  >
                    {showArchiveAnalytics ? "إخفاء خريطة السوق" : "عرض إحصائيات المدن والمجالات"}
                  </button>
                </div>
              </div>

              {runs.length === 0 ? (
                <p className="text-xs text-[#585b56]">ما كاين حتى بحث مسجل فالسجل لحد الآن.</p>
              ) : (
                <div className="flex gap-2.5 overflow-x-auto pb-1">
                  {runs.map((run) => {
                    const isSelected = selectedArchiveRunId === run.id;
                    return (
                      <button
                        key={run.id}
                        type="button"
                        onClick={() =>
                          handleArchiveRunSelect(isSelected ? null : run.id)
                        }
                        className={`min-w-[230px] shrink-0 rounded-xl border p-3 text-right transition-all active:scale-[0.98] ${
                          isSelected
                            ? "border-[#0f5132] bg-emerald-50/70 ring-1 ring-[#0f5132]"
                            : "border-[#e4e2da] bg-[#f6f5f1]/60 hover:bg-[#f6f5f1]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold tabular-nums text-[#0f5132]">
                            #{run.id} · {formatRunDate(run.startedAt)}
                          </span>
                          <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#161816]">
                            +{run.createdCount} جديد
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs font-bold text-[#161816]">
                          {getCityLabel(run.citySlug)}
                          {run.neighborhood ? ` · ${run.neighborhood}` : ""}
                        </p>
                        <p className="truncate text-[11px] text-[#585b56]">
                          {getCategoryLabel(run.categorySlug)}
                          {run.keywords ? ` (${run.keywords})` : ""}
                        </p>
                        <p className="mt-1 text-[10px] tabular-nums text-[#585b56]">
                          اكتشف: {run.discoveredCount} · مكرر مدمج: {run.deduplicatedCount}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Archive Sub-tabs */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#e4e2da] pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleArchiveTabChange("all")}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                      archiveSubTab === "all"
                        ? "bg-[#0f5132] text-white"
                        : "border border-[#e4e2da] bg-[#f6f5f1] text-[#161816] hover:bg-[#eeece5]"
                    }`}
                  >
                    كل قاعدة البيانات ({metrics.totalLeads})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleArchiveTabChange("duplicates")}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                      archiveSubTab === "duplicates"
                        ? "bg-[#0f5132] text-white"
                        : "border border-[#e4e2da] bg-[#f6f5f1] text-[#161816] hover:bg-[#eeece5]"
                    }`}
                  >
                    المتكرر اللي ديجا طلع ({metrics.duplicateLeadsCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleArchiveTabChange("blacklisted")}
                    className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                      archiveSubTab === "blacklisted"
                        ? "bg-rose-700 text-white"
                        : "border border-[#e4e2da] bg-[#f6f5f1] text-[#161816] hover:bg-[#eeece5]"
                    }`}
                  >
                    <Ban className="h-3.5 w-3.5" />
                    قائمة الاستبعاد ({metrics.blacklistedCount})
                  </button>
                </div>
                {selectedArchiveRun && (
                  <span className="text-xs font-semibold text-[#0f5132]">
                    تصفية حسب العملية #{selectedArchiveRun.id} ({getCityLabel(selectedArchiveRun.citySlug)})
                  </span>
                )}
              </div>
            </div>

            {showArchiveAnalytics && (
              <MarketAnalyticsPanel
                analytics={analytics}
                onSelectCity={(citySlug) => applyFilterPatch({ citySlug })}
                onSelectCategory={(categorySlug) => applyFilterPatch({ categorySlug })}
              />
            )}
          </section>
        )}

        {/* CLEAN UNIFIED FILTER BAR + ADVANCED POPOVER */}
        <section className="rounded-2xl border border-[#e4e2da] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search Input */}
            <div className="relative min-w-[230px] flex-1">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#585b56]" />
              <input
                type="search"
                value={filters.search}
                onChange={(e) => handleSearchInputChange(e.target.value)}
                placeholder="بحث بالاسم، الحي، المدينة، الدومين، الهاتف..."
                className="h-10 w-full rounded-xl border border-[#e4e2da] bg-[#f6f5f1]/60 pr-9 pl-3 text-xs text-[#161816] placeholder:text-[#585b56]/70 focus:border-[#0f5132] focus:bg-white focus:outline-none"
              />
            </div>

            {/* Quick Filter Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  applyFilterPatch({
                    websiteStatus: filters.websiteStatus === "none" ? "all" : "none"
                  })
                }
                className={`h-9 rounded-xl border px-3 text-xs font-semibold transition-all ${
                  filters.websiteStatus === "none"
                    ? "border-rose-700 bg-rose-700 text-white"
                    : "border-[#e4e2da] bg-white text-[#161816] hover:bg-[#f6f5f1]"
                }`}
              >
                بدون موقع
              </button>

              <button
                type="button"
                onClick={() =>
                  applyFilterPatch({
                    websiteStatus: filters.websiteStatus === "weak" ? "all" : "weak"
                  })
                }
                className={`h-9 rounded-xl border px-3 text-xs font-semibold transition-all ${
                  filters.websiteStatus === "weak"
                    ? "border-amber-700 bg-amber-600 text-white"
                    : "border-[#e4e2da] bg-white text-[#161816] hover:bg-[#f6f5f1]"
                }`}
              >
                موقع ضعيف
              </button>

              <button
                type="button"
                onClick={() =>
                  applyFilterPatch({ hasWhatsappOnly: !filters.hasWhatsappOnly })
                }
                className={`h-9 rounded-xl border px-3 text-xs font-semibold transition-all ${
                  filters.hasWhatsappOnly
                    ? "border-[#0f5132] bg-[#0f5132] text-white"
                    : "border-[#e4e2da] bg-white text-[#161816] hover:bg-[#f6f5f1]"
                }`}
              >
                واتساب جاهز
              </button>

              <button
                type="button"
                onClick={() => applyFilterPatch({ hasEmailOnly: !filters.hasEmailOnly })}
                className={`h-9 rounded-xl border px-3 text-xs font-semibold transition-all ${
                  filters.hasEmailOnly
                    ? "border-[#0f5132] bg-[#0f5132] text-white"
                    : "border-[#e4e2da] bg-white text-[#161816] hover:bg-[#eeece5]"
                }`}
              >
                عنده إيميل
              </button>

              <button
                type="button"
                onClick={() =>
                  applyFilterPatch({ hasContactOnly: !filters.hasContactOnly })
                }
                className={`h-9 rounded-xl border px-3 text-xs font-semibold transition-all ${
                  filters.hasContactOnly
                    ? "border-[#161816] bg-[#161816] text-white"
                    : "border-[#e4e2da] bg-white text-[#161816] hover:bg-[#f6f5f1]"
                }`}
              >
                إخفاء بلا تواصل
              </button>
            </div>

            {/* Sort Selector */}
            <div className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#e4e2da] bg-white px-2.5 text-xs">
              <ArrowUpDown className="h-3.5 w-3.5 text-[#585b56]" />
              <select
                value={filters.sortBy}
                onChange={(e) =>
                  applyFilterPatch({ sortBy: e.target.value as LeadSortMode })
                }
                aria-label="ترتيب النتائج"
                className="bg-transparent text-xs font-semibold text-[#161816] focus:outline-none"
              >
                <option value="priority">الترتيب: الأولوية</option>
                <option value="rating_desc">أعلى تقييم ★</option>
                <option value="financial_desc">أعلى قدرة مالية</option>
                <option value="expiring_asc">أقرب دومين يسالي</option>
                <option value="newest">الأحدث إضافة</option>
              </select>
            </div>

            {/* Advanced Filters Toggle */}
            <button
              type="button"
              onClick={() => setShowAdvancedFilters((prev) => !prev)}
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-all active:scale-[0.98] ${
                showAdvancedFilters || advancedFilterCount > 0
                  ? "border-[#0f5132] bg-emerald-50 text-[#0f5132]"
                  : "border-[#e4e2da] bg-white text-[#161816] hover:bg-[#f6f5f1]"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>فلاتر متقدمة</span>
              {advancedFilterCount > 0 && (
                <span className="rounded-full bg-[#0f5132] px-1.5 py-0.5 text-[10px] tabular-nums text-white">
                  {advancedFilterCount}
                </span>
              )}
            </button>

            {hasAnyActiveFilter && (
              <>
                <button
                  type="button"
                  onClick={() => setShowSavePresetBox((prev) => !prev)}
                  className="inline-flex h-10 items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 text-xs font-semibold text-[#0f5132] hover:bg-emerald-100"
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  حفظ الفلتر
                </button>
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="inline-flex h-10 items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                >
                  <X className="h-3.5 w-3.5" />
                  مسح
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => refreshCurrentView()}
              disabled={loadingLeads}
              title="تحديث القائمة"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#e4e2da] bg-white text-[#161816] hover:bg-[#f6f5f1] disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loadingLeads ? "animate-spin" : ""}`} />
            </button>
          </div>

          {/* Saved Filter Presets Strip */}
          {(presets.length > 0 || showSavePresetBox) && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#e4e2da]/70 pt-2.5 text-[11px]">
              <span className="inline-flex items-center gap-1 font-semibold text-[#585b56]">
                <Bookmark className="h-3 w-3 text-[#0f5132]" />
                فلترات سريعة محفوظة:
              </span>
              {presets.map((preset) => {
                const isSelected = activePresetId === preset.id;
                return (
                  <div
                    key={preset.id}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 transition-all ${
                      isSelected
                        ? "border-[#0f5132] bg-[#0f5132] text-white"
                        : "border-[#e4e2da] bg-[#f6f5f1] text-[#161816] hover:bg-[#eeece5]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleApplyPreset(preset)}
                      className="font-semibold"
                    >
                      {preset.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeletePreset(preset.id)}
                      title="حذف الفلتر"
                      className={`rounded p-0.5 ${
                        isSelected ? "hover:bg-white/20" : "text-[#585b56] hover:text-rose-700"
                      }`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}

              {showSavePresetBox && (
                <form onSubmit={handleSavePreset} className="inline-flex items-center gap-1.5">
                  <input
                    type="text"
                    required
                    value={presetNameInput}
                    onChange={(e) => setPresetNameInput(e.target.value)}
                    placeholder="اسم الفلتر (مثلاً: عيادات كازا)"
                    className="h-7 rounded-lg border border-[#0f5132] bg-white px-2 text-[11px] text-[#161816] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="h-7 rounded-lg bg-[#0f5132] px-2.5 text-[11px] font-bold text-white hover:bg-[#0a3b24]"
                  >
                    حفظ
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Collapsible Advanced Filters Panel */}
          {showAdvancedFilters && (
            <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-[#e4e2da] bg-[#f6f5f1]/70 p-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#585b56]">
                  المدينة
                </label>
                <select
                  value={filters.citySlug}
                  onChange={(e) => applyFilterPatch({ citySlug: e.target.value })}
                  className="h-9 w-full rounded-lg border border-[#e4e2da] bg-white px-2.5 text-xs text-[#161816]"
                >
                  <option value="all">جميع المدن</option>
                  {MOROCCAN_CITIES.map((city) => (
                    <option key={city.slug} value={city.slug}>
                      {city.nameAr} — {city.nameFr}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#585b56]">
                  الحي أو المنطقة
                </label>
                <input
                  type="text"
                  list="filter-neighborhood-list"
                  value={filters.neighborhood}
                  onChange={(e) => applyFilterPatch({ neighborhood: e.target.value })}
                  placeholder="مثلاً: المعاريف، كيليز، أكدال..."
                  className="h-9 w-full rounded-lg border border-[#e4e2da] bg-white px-2.5 text-xs text-[#161816]"
                />
                <datalist id="filter-neighborhood-list">
                  {neighborhoodSuggestions.map((n) => (
                    <option key={n.slug} value={n.nameFr}>
                      {n.nameAr}
                    </option>
                  ))}
                </datalist>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#585b56]">
                  المجال / القطاع
                </label>
                <select
                  value={filters.categorySlug}
                  onChange={(e) => applyFilterPatch({ categorySlug: e.target.value })}
                  className="h-9 w-full rounded-lg border border-[#e4e2da] bg-white px-2.5 text-xs text-[#161816]"
                >
                  <option value="all">جميع المجالات</option>
                  {BUSINESS_CATEGORIES.map((cat) => (
                    <option key={cat.slug} value={cat.slug}>
                      {cat.nameAr} — {cat.nameFr}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#585b56]">
                  القدرة المالية
                </label>
                <select
                  value={filters.financialTier}
                  onChange={(e) =>
                    applyFilterPatch({
                      financialTier: e.target.value as FilterState["financialTier"]
                    })
                  }
                  className="h-9 w-full rounded-lg border border-[#e4e2da] bg-white px-2.5 text-xs text-[#161816]"
                >
                  <option value="all">كل الفئات</option>
                  <option value="A">Tier A — ميزانية عالية</option>
                  <option value="B">Tier B — متوسطة</option>
                  <option value="C">Tier C — محدودة</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#585b56]">
                  حالة التواصل
                </label>
                <select
                  value={filters.outreachStatus}
                  onChange={(e) =>
                    applyFilterPatch({
                      outreachStatus: e.target.value as FilterState["outreachStatus"]
                    })
                  }
                  className="h-9 w-full rounded-lg border border-[#e4e2da] bg-white px-2.5 text-xs text-[#161816]"
                >
                  <option value="all">الكل</option>
                  {Object.entries(OUTREACH_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#585b56]">
                  عمر الدومين
                </label>
                <select
                  value={filters.domainAgeBucket}
                  onChange={(e) =>
                    applyFilterPatch({
                      domainAgeBucket: e.target.value as FilterState["domainAgeBucket"]
                    })
                  }
                  className="h-9 w-full rounded-lg border border-[#e4e2da] bg-white px-2.5 text-xs text-[#161816]"
                >
                  <option value="all">الكل</option>
                  <option value="veteran">قديم (+5 سنوات)</option>
                  <option value="established">متوسط (1-5 سنوات)</option>
                  <option value="new">جديد (أقل من سنة)</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#585b56]">
                  الخدمة / الحل المناسب
                </label>
                <select
                  value={filters.opportunityCode}
                  onChange={(e) =>
                    applyFilterPatch({
                      opportunityCode: e.target.value as FilterState["opportunityCode"]
                    })
                  }
                  className="h-9 w-full rounded-lg border border-[#e4e2da] bg-white px-2.5 text-xs text-[#161816]"
                >
                  <option value="all">كل الخدمات</option>
                  <option value="qr_digital_menu">Scan QR + Menu Digital</option>
                  <option value="ai_chatbot">AI Chatbot / حجز مواعيد</option>
                  <option value="confirmation_agent">نظام Agent de Confirmation</option>
                  <option value="website_build">إنشاء موقع جديد</option>
                  <option value="website_redesign">إعادة تطوير موقع ضعيف</option>
                  <option value="paid_ads_tracking">إعلانات Meta/Google</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#585b56]">
                  اكتمال البيانات
                </label>
                <select
                  value={filters.completeness}
                  onChange={(e) =>
                    applyFilterPatch({
                      completeness: e.target.value as FilterState["completeness"]
                    })
                  }
                  className="h-9 w-full rounded-lg border border-[#e4e2da] bg-white px-2.5 text-xs text-[#161816]"
                >
                  <option value="all">الكل</option>
                  <option value="complete">مكتمل 100% (هاتف + إيميل + موقع/سوشيال)</option>
                  <option value="whatsapp_only">واتساب متوفر</option>
                  <option value="social_only">سوشيال ميديا فقط</option>
                  <option value="incomplete">بيانات ناقصة</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#585b56]">
                  مزود البريد (DNS MX)
                </label>
                <select
                  value={filters.emailProvider}
                  onChange={(e) =>
                    applyFilterPatch({ emailProvider: e.target.value })
                  }
                  className="h-9 w-full rounded-lg border border-[#e4e2da] bg-white px-2.5 text-xs text-[#161816]"
                >
                  <option value="all">كل المزودين</option>
                  <option value="Google Workspace">Google Workspace</option>
                  <option value="Microsoft 365">Microsoft 365</option>
                  <option value="Pro / Local Mail">بريد مهني (Pro / Local)</option>
                  <option value="Free Webmail">بريد مجاني (Gmail/Yahoo/Hotmail)</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-4 sm:col-span-2 lg:col-span-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#161816]">
                  <input
                    type="checkbox"
                    checked={filters.expiringDomainOnly}
                    onChange={(e) =>
                      applyFilterPatch({ expiringDomainOnly: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#0f5132]"
                  />
                  دومين قريب يسالي (≤60 يوم)
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#161816]">
                  <input
                    type="checkbox"
                    checked={filters.abandonedOnly}
                    onChange={(e) =>
                      applyFilterPatch({ abandonedOnly: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#0f5132]"
                  />
                  موقع مهجور
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#161816]">
                  <input
                    type="checkbox"
                    checked={filters.hasAdPixelsOnly}
                    onChange={(e) =>
                      applyFilterPatch({ hasAdPixelsOnly: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#0f5132]"
                  />
                  مشغل إعلانات
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#161816]">
                  <input
                    type="checkbox"
                    checked={filters.mxValidOnly}
                    onChange={(e) => applyFilterPatch({ mxValidOnly: e.target.checked })}
                    className="h-4 w-4 accent-[#0f5132]"
                  />
                  إيميل MX صالح
                </label>
              </div>
            </div>
          )}
        </section>

        {/* LEADS DATA TABLE */}
        <section className="min-h-[340px] overflow-hidden rounded-2xl border border-[#e4e2da] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between border-b border-[#e4e2da] bg-[#f6f5f1]/50 px-4 py-2.5 text-xs text-[#585b56]">
            <span>
              عدد الشركات المعروضة:{" "}
              <strong className="tabular-nums text-[#161816]">{displayedLeads.length}</strong>
            </span>
            <span>اضغط على أي سطر أو زر &laquo;التفاصيل&raquo; لقراءة التحليل وتوليد رسالة</span>
          </div>

          {displayedLeads.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f6f5f1] text-[#585b56]">
                <Search className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-bold text-[#161816]">
                ما كاين حتى شركات مطابقة لهاد العرض دابا
              </p>
              <p className="mt-1 max-w-md text-xs text-[#585b56]">
                {workspace === "live"
                  ? "ابدأ بحثاً حياً جديداً من اللوحة أعلاه حسب المدينة والحي والمجال، أو بدّل العرض لكل الشركات الجديدة."
                  : "بدّل الفلاتر أو اختر عملية بحث سابقة من الأرشيف."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] border-collapse text-right text-xs">
                <thead>
                  <tr className="border-b border-[#e4e2da] bg-[#f6f5f1]/60 text-[11px] font-semibold text-[#585b56]">
                    <th className="px-4 py-3">الشركة والحي والتقييم</th>
                    <th className="px-4 py-3">التواصل السريع (واتساب / إيميل)</th>
                    <th className="px-4 py-3">الموقع والملاءة والسعر</th>
                    <th className="px-4 py-3">المتابعة والإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e4e2da]">
                  {displayedLeads.map((lead) => {
                    const websiteMeta = WEBSITE_STATUS_META[lead.websiteStatus];
                    const tierMeta = TIER_META[lead.financialTier];
                    const displayPhone = lead.whatsappE164 ?? lead.phoneE164 ?? lead.phoneRaw;

                    return (
                      <tr
                        key={lead.id}
                        className="transition-colors hover:bg-[#f6f5f1]/55"
                      >
                        {/* 1. Company, Neighborhood, Rating, Domain */}
                        <td className="px-4 py-3.5 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedLeadId(lead.id)}
                              className="text-sm font-bold text-[#161816] hover:text-[#0f5132] hover:underline"
                            >
                              {lead.name}
                            </button>

                            {lead.isHotLead && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                <Flame className="h-3 w-3" />
                                ساخن
                              </span>
                            )}

                            {lead.duplicateHits === 0 ? (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                                جديد
                              </span>
                            ) : (
                              <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-stone-700">
                                مكرر ×{lead.duplicateHits}
                              </span>
                            )}

                            {lead.ratingValue !== null && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-yellow-50 border border-yellow-200 px-2 py-0.5 text-[10px] font-bold tabular-nums text-yellow-900">
                                ★ {lead.ratingValue.toFixed(1)}
                                {lead.ratingCount !== null ? ` (${lead.ratingCount})` : ""}
                              </span>
                            )}
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#585b56]">
                            <span className="inline-flex items-center gap-1 font-medium text-[#161816]">
                              <MapPin className="h-3 w-3 text-[#0f5132]" />
                              {lead.cityName}
                            </span>
                            {lead.neighborhood && (
                              <span className="rounded-md bg-[#eeece5] px-1.5 py-0.5 text-[10px] font-semibold text-[#161816]">
                                {lead.neighborhood}
                              </span>
                            )}
                            <span>· {lead.categoryName}</span>
                            {lead.ownerName && (
                              <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900">
                                <UserCheck className="h-3 w-3" />
                                {lead.ownerName}
                              </span>
                            )}
                          </div>

                          {lead.serviceOpportunities.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {lead.serviceOpportunities.slice(0, 3).map((op) => (
                                <span
                                  key={op.code}
                                  className="rounded bg-[#eeece5]/80 px-1.5 py-0.5 text-[10px] font-medium text-[#161816]"
                                >
                                  {op.labelAr}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                            {lead.websiteUrl ? (
                              <a
                                href={lead.websiteUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 font-mono text-[11px] text-[#0f5132] hover:underline"
                                dir="ltr"
                              >
                                {lead.domain ?? lead.websiteUrl}
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ) : (
                              <span className="text-[#585b56]">لا يتوفر موقع إلكتروني</span>
                            )}

                            {lead.domainIntel?.expiringSoon && (
                              <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-rose-800">
                                ⏳ ينتهي في {lead.domainDaysToExpiry ?? "?"} يوم
                              </span>
                            )}
                            {lead.isAbandonedSite && (
                              <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                موقع مهجور
                              </span>
                            )}
                            {lead.adPixels.length > 0 && (
                              <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-900">
                                📢 إعلانات ({lead.adPixels.join(", ")})
                              </span>
                            )}
                            {lead.openingHours && (
                              <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-[#585b56]">
                                🕒 {lead.openingHours}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* 2. Contact + 1-Click Copy/WhatsApp/Gmail */}
                        <td className="px-4 py-3.5 align-top">
                          <div className="space-y-1.5">
                            {displayPhone ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {lead.whatsappUrl ? (
                                  <button
                                    type="button"
                                    disabled={whatsappLoadingId === lead.id}
                                    onClick={() => void handleQuickWhatsapp(lead)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-[#0f5132] px-2.5 py-1 text-[11px] font-bold text-white transition-all hover:bg-[#0a3b24] disabled:opacity-60 active:scale-[0.98]"
                                  >
                                    <MessageCircle className="h-3 w-3" />
                                    <span dir="ltr" className="font-mono tabular-nums">
                                      {displayPhone}
                                    </span>
                                  </button>
                                ) : (
                                  <span
                                    dir="ltr"
                                    className="rounded-lg border border-[#e4e2da] bg-[#f6f5f1] px-2 py-1 font-mono text-[11px] tabular-nums text-[#161816]"
                                  >
                                    {displayPhone}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleCopyText(`phone-${lead.id}`, displayPhone)
                                  }
                                  title="نسخ الرقم"
                                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[#e4e2da] bg-white text-[#585b56] hover:bg-[#f6f5f1]"
                                >
                                  {copiedKey === `phone-${lead.id}` ? (
                                    <Check className="h-3 w-3 text-[#0f5132]" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                </button>
                              </div>
                            ) : (
                              <span className="block text-[11px] text-[#585b56]">
                                بلا رقم هاتف
                              </span>
                            )}

                            {lead.email && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  dir="ltr"
                                  className="max-w-[190px] truncate font-mono text-[11px] text-[#161816]"
                                  title={lead.email}
                                >
                                  {lead.email}
                                </span>
                                {lead.emailMxValid && (
                                  <span
                                    title="MX Server شغال"
                                    className="rounded bg-emerald-50 px-1 py-0.5 text-[9px] font-bold text-emerald-800"
                                  >
                                    MX✓
                                  </span>
                                )}
                                {lead.emailProvider && (
                                  <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[9px] font-semibold text-[#585b56]">
                                    {lead.emailProvider}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleCopyText(`email-${lead.id}`, lead.email ?? "")
                                  }
                                  title="نسخ الإيميل"
                                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[#e4e2da] bg-white text-[#585b56] hover:bg-[#f6f5f1]"
                                >
                                  {copiedKey === `email-${lead.id}` ? (
                                    <Check className="h-3 w-3 text-[#0f5132]" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                </button>
                                <a
                                  href={buildGmailComposeUrl(lead)}
                                  target="_blank"
                                  rel="noreferrer"
                                  title="فتح رسالة جاهزة في Gmail"
                                  className="inline-flex h-6 items-center gap-1 rounded-md border border-[#e4e2da] bg-white px-1.5 text-[10px] font-semibold text-[#161816] hover:bg-[#f6f5f1]"
                                >
                                  <Mail className="h-3 w-3 text-rose-700" />
                                  Gmail
                                </a>
                              </div>
                            )}

                            {(lead.instagramUrl || lead.facebookUrl) && (
                              <div className="flex items-center gap-2 pt-0.5 text-[10px]">
                                {lead.instagramUrl && (
                                  <a
                                    href={lead.instagramUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-semibold text-pink-700 hover:underline"
                                  >
                                    Instagram
                                  </a>
                                )}
                                {lead.facebookUrl && (
                                  <a
                                    href={lead.facebookUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-semibold text-blue-700 hover:underline"
                                  >
                                    Facebook
                                  </a>
                                )}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* 3. Website Health, Financial Tier, Recommended MAD Offer */}
                        <td className="px-4 py-3.5 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${websiteMeta.badgeClass}`}
                            >
                              {websiteMeta.label}
                              {lead.auditReport ? ` · ${lead.auditReport.performanceScore}/100` : ""}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold tabular-nums ${tierMeta.badgeClass}`}
                            >
                              {lead.financialTier} ({lead.financialScore})
                            </span>
                          </div>

                          {lead.recommendedOffer && (
                            <p className="mt-1.5 text-[11px] font-semibold tabular-nums text-[#0f5132]">
                              {lead.recommendedOffer.packageName} ·{" "}
                              {lead.recommendedOffer.priceRangeMad}
                            </p>
                          )}

                          {lead.techStack.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {lead.techStack.slice(0, 3).map((tech) => (
                                <span
                                  key={tech.name}
                                  className="rounded border border-[#e4e2da] bg-[#f6f5f1] px-1.5 py-0.5 text-[10px] text-[#585b56]"
                                >
                                  {tech.name}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>

                        {/* 4. Pipeline Status & Quick Row Actions */}
                        <td className="px-4 py-3.5 align-top">
                          <div className="flex flex-col gap-2">
                            <select
                              value={lead.outreachStatus}
                              onChange={(e) =>
                                void handleInlineOutreachChange(
                                  lead.id,
                                  e.target.value as OutreachStatus
                                )
                              }
                              aria-label={`حالة التواصل لـ ${lead.name}`}
                              className="h-8 rounded-lg border border-[#e4e2da] bg-white px-2 text-[11px] font-semibold text-[#161816]"
                            >
                              {Object.entries(OUTREACH_LABELS).map(([key, label]) => (
                                <option key={key} value={key}>
                                  {label}
                                </option>
                              ))}
                            </select>

                            <div className="flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleToggleStar(lead)}
                                title={lead.isStarred ? "إزالة من المفضلة" : "حفظ في المفضلة"}
                                className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-all ${
                                  lead.isStarred
                                    ? "border-amber-300 bg-amber-50 text-amber-600"
                                    : "border-[#e4e2da] bg-white text-[#585b56] hover:bg-[#f6f5f1]"
                                }`}
                              >
                                <Star
                                  className={`h-3.5 w-3.5 ${lead.isStarred ? "fill-amber-500" : ""}`}
                                />
                              </button>

                              <Link
                                href={`/demo/${lead.id}`}
                                target="_blank"
                                title="فتح ديمو تفاعلي مخصص للشركة (QR Menu + Chatbot)"
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 text-[11px] font-bold text-[#0f5132] hover:bg-emerald-100"
                              >
                                <Bot className="h-3.5 w-3.5" />
                                ديمو
                              </Link>

                              <Link
                                href={`/report/${lead.id}`}
                                target="_blank"
                                title="تقرير PDF احترافي للطباعة"
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#e4e2da] bg-white px-2 text-[11px] font-semibold text-[#161816] hover:bg-[#f6f5f1]"
                              >
                                <FileText className="h-3.5 w-3.5 text-[#0f5132]" />
                                PDF
                              </Link>

                              <button
                                type="button"
                                onClick={() => setSelectedLeadId(lead.id)}
                                className="inline-flex h-7 items-center rounded-lg bg-[#161816] px-2.5 text-[11px] font-semibold text-white hover:bg-black"
                              >
                                التفاصيل
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleToggleBlacklist(lead)}
                                title={lead.isBlacklisted ? "إزالة من الاستبعاد" : "استبعاد دائم"}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#e4e2da] bg-white text-[#585b56] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                              >
                                <Ban className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* Detail Drawer */}
      <LeadDetailDrawer
        key={selectedLead?.id ?? "none"}
        lead={selectedLead}
        templates={templates}
        onClose={() => setSelectedLeadId(null)}
        onLeadUpdated={handleLeadUpdated}
      />

      {/* Manual Add Lead Modal */}
      <AddLeadModal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSaved={(savedLead) => {
          setShowAddModal(false);
          setSelectedLeadId(savedLead.id);
          refreshCurrentView();
        }}
      />

      {/* Templates CRUD Modal */}
      <TemplatesModal
        open={showTemplatesModal}
        templates={templates}
        onClose={() => setShowTemplatesModal(false)}
        onTemplatesChanged={(next) => setTemplates(next)}
      />
    </div>
  );
}
