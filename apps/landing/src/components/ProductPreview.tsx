"use client"

import { useState } from "react"

import type { Locale } from "@/types/cms"

interface PreviewTab {
  id: string
  label: string
  moduleTitle: string
  badge: string
  metrics: Array<{ label: string; value: string }>
  rows: Array<{ name: string; detail: string; status: string }>
}

const PREVIEW_DATA: Record<Locale, PreviewTab[]> = {
  en: [
    {
      id: "inventory",
      label: "Inventory & Ledger",
      moduleTitle: "Stock Movements & Multi-Warehouse",
      badge: "Business Module",
      metrics: [
        { label: "Active Warehouses", value: "Physical + Locations" },
        { label: "Unit Tracking", value: "Base Unit Ledger" },
        { label: "Batch & Lot", value: "Full Traceability" },
      ],
      rows: [
        { name: "Main Warehouse — Shelf A1", detail: "Stock Receipt · Base Unit", status: "Posted" },
        { name: "Branch Store — POS Bin", detail: "Sales Delivery · Batch #204", status: "Synced" },
        { name: "Adjustment Ledger", detail: "Cycle Count · Audit Trail", status: "Verified" },
      ],
    },
    {
      id: "sales",
      label: "Sales & Accounting",
      moduleTitle: "Orders, Invoicing & General Ledger",
      badge: "Business Module",
      metrics: [
        { label: "Document Flow", value: "Quote -> Order -> Invoice" },
        { label: "Receivables", value: "Real-Time Aging" },
        { label: "Journal Posting", value: "Automated Entries" },
      ],
      rows: [
        { name: "Sales Invoice · Customer A", detail: "Posted to AR & Revenue", status: "Paid" },
        { name: "Purchase Receipt · Supplier B", detail: "Inventory & AP Matched", status: "Confirmed" },
        { name: "Chart of Accounts", detail: "Multi-Period Ledger", status: "Balanced" },
      ],
    },
    {
      id: "industries",
      label: "Industry Presets",
      moduleTitle: "Modular Multi-Industry Configuration",
      badge: "Core Entitlements",
      metrics: [
        { label: "Architecture", value: "100% Modular" },
        { label: "Multi-Activity", value: "Combine Verticals" },
        { label: "Data Ownership", value: "Unified Contacts & Ledger" },
      ],
      rows: [
        { name: "Retail & Wholesale Preset", detail: "Inventory + Sales/POS + Purchasing", status: "Active" },
        { name: "Fitness & Sports", detail: "Memberships + Attendance + Billing", status: "Available" },
        { name: "Manufacturing & BOM", detail: "Work Orders + Material Consumption", status: "Available" },
      ],
    },
  ],
  ar: [
    {
      id: "inventory",
      label: "المخزون والسجل",
      moduleTitle: "حركات المخزون وتعدد المستودعات",
      badge: "وحدة أعمال",
      metrics: [
        { label: "المستودعات النشطة", value: "مواقع فعلية متعددة" },
        { label: "تتبع الوحدات", value: "سجل الوحدة الأساسية" },
        { label: "التشغيلات والدفعات", value: "تتبع كامل" },
      ],
      rows: [
        { name: "المستودع الرئيسي — رف A1", detail: "استلام مخزني · وحدة أساسية", status: "مرحّل" },
        { name: "فرع المتجر — نقطة البيع", detail: "تسليم مبيعات · دفعة #204", status: "متزامن" },
        { name: "سجل التسويات", detail: "جرد دوري · سجل تدقيق", status: "موثق" },
      ],
    },
    {
      id: "sales",
      label: "المبيعات والمحاسبة",
      moduleTitle: "الطلبات والفوترة والأستاذ العام",
      badge: "وحدة أعمال",
      metrics: [
        { label: "تدفق المستندات", value: "عرض -> طلب -> فاتورة" },
        { label: "الذمم المدينة", value: "أعمار ديون لحظية" },
        { label: "القيود اليومية", value: "ترحيل آلي" },
      ],
      rows: [
        { name: "فاتورة مبيعات · عميل أ", detail: "مرحّلة للذمم والإيرادات", status: "مدفوعة" },
        { name: "استلام مشتريات · مورد ب", detail: "مطابقة المخزون والموردين", status: "مؤكدة" },
        { name: "دليل الحسابات", detail: "دفتر أستاذ متعدد الفترات", status: "متوازن" },
      ],
    },
    {
      id: "industries",
      label: "قوالب القطاعات",
      moduleTitle: "تهيئة معيارية متعددة القطاعات",
      badge: "صلاحيات المنصة",
      metrics: [
        { label: "البنية", value: "معيارية بالكامل" },
        { label: "تعدد الأنشطة", value: "دمج القطاعات" },
        { label: "ملكية البيانات", value: "جهات اتصال موحدة" },
      ],
      rows: [
        { name: "قالب التجزئة والجملة", detail: "المخزون + المبيعات + المشتريات", status: "مفعّل" },
        { name: "اللياقة والأندية", detail: "العضويات + الحضور + الفوترة", status: "متاح" },
        { name: "التصنيع وقوائم المواد", detail: "أوامر التشغيل + استهلاك المواد", status: "متاح" },
      ],
    },
  ],
}

export function ProductPreview({ locale }: { locale: Locale }) {
  const tabs = PREVIEW_DATA[locale] ?? PREVIEW_DATA.en
  const [activeId, setActiveId] = useState(tabs[0]?.id ?? "")
  const active = tabs.find((t) => t.id === activeId) ?? tabs[0]
  if (!active) return null

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[var(--avuny-border)] bg-[var(--avuny-bg)] shadow-2xl shadow-slate-950/10 dark:shadow-black/50">
      {/* Window Chrome */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--avuny-border)] bg-[var(--avuny-surface)] px-4 py-3">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Platform workspace preview">
          {tabs.map((tab) => {
            const isSelected = tab.id === active.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveId(tab.id)}
                className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                  isSelected
                    ? "bg-[var(--avuny-accent)] text-white shadow-sm"
                    : "text-[var(--avuny-muted)] hover:bg-[var(--avuny-bg)] hover:text-[var(--avuny-text)]"
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Workspace Body */}
      <div className="p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--avuny-accent)]">
              {active.badge}
            </p>
            <h3 className="mt-0.5 text-base font-semibold text-[var(--avuny-text)]">
              {active.moduleTitle}
            </h3>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--avuny-border)] bg-[var(--avuny-surface)] px-2.5 py-1 text-xs font-medium text-[var(--avuny-muted)]">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Avuny Platform
          </span>
        </div>

        {/* Metric Tiles */}
        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          {active.metrics.map((m) => (
            <div
              key={m.label}
              className="rounded-xl border border-[var(--avuny-border)] bg-[var(--avuny-surface)] p-3.5 text-start"
            >
              <div className="text-xs text-[var(--avuny-muted)]">{m.label}</div>
              <div className="mt-1 text-sm font-semibold text-[var(--avuny-text)]">{m.value}</div>
            </div>
          ))}
        </div>

        {/* Ledger / Operational Rows */}
        <div className="divide-y divide-[var(--avuny-border)] rounded-xl border border-[var(--avuny-border)] bg-[var(--avuny-bg)]">
          {active.rows.map((row) => (
            <div key={row.name} className="flex items-center justify-between gap-4 px-4 py-3 text-start">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-[var(--avuny-text)]">{row.name}</div>
                <div className="truncate text-xs text-[var(--avuny-muted)]">{row.detail}</div>
              </div>
              <span className="shrink-0 rounded-md border border-[var(--avuny-border)] bg-[var(--avuny-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--avuny-text)]">
                {row.status}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
