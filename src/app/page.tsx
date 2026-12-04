"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { formatINR } from "@/lib/domain";
import {
  MapPin,
  Search,
  Wallet,
  ClockAlert,
  Megaphone,
  Zap,
  Package,
  Wrench,
  CalendarClock,
  ClipboardCheck,
  ReceiptIndianRupee,
  Calculator,
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

interface DashboardData {
  todayStr: string;
  summary: {
    activeSitesCount: number;
    deployedOperatorsToday: number;
    lowStockCount: number;
    machinesAtSite: number;
    machinesRepairing: number;
    machinesOffice: number;
    advanceDisbursedTotal: number;
    advancePendingApproval: number;
    pendingInputsCount: number;
    pendingWorkDoneCount: number;
    pendingPayablesCount: number;
    totalOutstanding: number;
  };
  activeSites: Array<{
    id: string;
    code: string;
    name: string;
    location?: string;
    client: { name: string };
  }>;
  todaySchedules: Array<{
    id: string;
    typeOfWork: string;
    workStatus: string;
    shiftFactor: number;
    startTime: string;
    endTime: string;
    worker: { fullName: string };
    site: { name: string };
  }>;
  lowStockProducts: Array<{
    id: string;
    sku: string;
    name: string;
    currentStock: number;
    reorderLevel: number;
    unit: string;
  }>;
  billsCountdown: Array<{
    id: string;
    billNo: string;
    vendorName: string;
    dueDate: string;
    totalAmount: number;
    daysLeft: number;
  }>;
  chequesCountdown: Array<{
    id: string;
    chequeNo: string;
    bankName: string;
    chequeDate: string;
    amount: number;
    docNo: string;
    daysLeft: number;
  }>;
  circulars: Array<{
    id: string;
    title: string;
    message: string;
    priority: string;
    publishedBy: string;
    createdAt: string;
  }>;
  searchResults: {
    sites: Array<{ id: string; name: string; code: string }>;
    workers: Array<{ id: string; fullName: string; empCode: string; skills: string }>;
    workOrders: Array<{ id: string; woNo: string; title: string }>;
    invoices: Array<{ id: string; docNo: string; docCategory: string; netEffectiveValue: number }>;
    products: Array<{ id: string; name: string; currentStock: number; unit: string }>;
  } | null;
}

const SHORTCUTS = [
  { href: "/schedule", label: "Today Entry", icon: CalendarClock, color: "bg-[#FF685B] text-[#14213D] shadow-[0_6px_18px_-4px_rgba(255,104,91,0.6)]" },
  { href: "/entry-logs?tab=approvals", label: "GPS Photo Approvals", icon: ClipboardCheck, color: "bg-[#14213D] text-[#F4EDE0] border border-[#2A3E6B]" },
  { href: "/schedule?tab=work-done", label: "Daily Work Done", icon: CheckCircle2, color: "bg-[#14213D] text-[#F4EDE0] border border-[#2A3E6B]" },
  { href: "/schedule?tab=advances", label: "Advance Matrix", icon: Wallet, color: "bg-[#14213D] text-[#FF685B] border border-[#FF685B]/40" },
  { href: "/billing", label: "Billing (PI/TI/CN/DN)", icon: ReceiptIndianRupee, color: "bg-[#FF685B] text-[#14213D] shadow-[0_6px_18px_-4px_rgba(255,104,91,0.6)]" },
  { href: "/estimation", label: "RE500 & Segments Est.", icon: Calculator, color: "bg-[#14213D] text-[#F4EDE0] border border-[#2A3E6B]" },
  { href: "/financials?tab=payables", label: "Payable Approvals", icon: ClockAlert, color: "bg-[#14213D] text-[#FF685B] border border-[#FF685B]/40" },
  { href: "/procurement", label: "Repair & Challans", icon: Wrench, color: "bg-[#14213D] text-[#F4EDE0] border border-[#2A3E6B]" },
];

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [query, setQuery] = useState("");
  const [siteFilter, setSiteFilter] = useState("ALL");

  const load = useCallback(async (q = "") => {
    const res = await fetch(`/api/dashboard?q=${encodeURIComponent(q)}`);
    if (res.ok) {
      setData(await res.json());
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      load(query);
    }, 200);
    return () => clearTimeout(timer);
  }, [query, load]);

  const filteredSchedules = (data?.todaySchedules || []).filter(
    (s) => siteFilter === "ALL" || s.site.name === siteFilter
  );

  return (
    <AppShell
      title="Operations Command Dashboard"
      subtitle={`Chanarma Enterprises Live Pulse • ${data?.todayStr || ""}`}
    >
      {/* Search & Filter + Shortcut of Imps */}
      <div className="space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search & Filter across Sites, Operators, Work Orders, Invoices (TI/PI/CN/DN), Products..."
              className="w-full pl-9 pr-4 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-amber-500"
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-500">Site Filter:</label>
            <select
              value={siteFilter}
              onChange={(e) => setSiteFilter(e.target.value)}
              className="text-xs border border-slate-200 rounded-lg px-2.5 py-2 bg-slate-50"
            >
              <option value="ALL">All Active Sites</option>
              {data?.activeSites.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Live Global Search Results */}
        {data?.searchResults && (
          <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4">
            <div className="text-xs font-bold text-amber-900 uppercase tracking-wider mb-2">
              Search Results for &ldquo;{query}&rdquo;
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
              <div className="bg-white p-2.5 rounded-lg border border-amber-100">
                <div className="font-semibold text-slate-700 mb-1">Sites ({data.searchResults.sites.length})</div>
                {data.searchResults.sites.map((s) => (
                  <div key={s.id} className="truncate text-slate-600">{s.name}</div>
                ))}
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-amber-100">
                <div className="font-semibold text-slate-700 mb-1">Operators/Helpers ({data.searchResults.workers.length})</div>
                {data.searchResults.workers.map((w) => (
                  <div key={w.id} className="truncate text-slate-600">{w.fullName} ({w.empCode})</div>
                ))}
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-amber-100">
                <div className="font-semibold text-slate-700 mb-1">Work Orders ({data.searchResults.workOrders.length})</div>
                {data.searchResults.workOrders.map((w) => (
                  <div key={w.id} className="truncate text-slate-600">{w.woNo}</div>
                ))}
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-amber-100">
                <div className="font-semibold text-slate-700 mb-1">Invoices ({data.searchResults.invoices.length})</div>
                {data.searchResults.invoices.map((i) => (
                  <div key={i.id} className="truncate text-slate-600">{i.docNo} ({formatINR(i.netEffectiveValue)})</div>
                ))}
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-amber-100">
                <div className="font-semibold text-slate-700 mb-1">Products ({data.searchResults.products.length})</div>
                {data.searchResults.products.map((p) => (
                  <div key={p.id} className="truncate text-slate-600">{p.name} ({p.currentStock} {p.unit})</div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Shortcut of Imps */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
            <Zap className="w-4 h-4 text-amber-500" />
            <span>Shortcut of Important Actions (Imps)</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            {SHORTCUTS.map((sc) => {
              const Icon = sc.icon;
              return (
                <Link
                  key={sc.href}
                  href={sc.href}
                  className={`${sc.color} rounded-lg px-3 py-2.5 text-xs font-semibold flex items-center justify-between gap-1.5 hover:opacity-90 transition-opacity shadow-sm`}
                >
                  <span className="truncate">{sc.label}</span>
                  <Icon className="w-4 h-4 shrink-0" />
                </Link>
              );
            })}
          </div>
        </div>

        {/* Top KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Today Active Sites & Crew</span>
              <MapPin className="w-4 h-4 text-amber-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900 tabular-nums">
                {data?.summary.activeSitesCount ?? 0} Sites
              </span>
              <span className="text-xs text-emerald-700 font-semibold">
                • {data?.summary.deployedOperatorsToday ?? 0} Shifts Today
              </span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Inventory & Fleet Status</span>
              <Package className="w-4 h-4 text-blue-600" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900 tabular-nums">
                {data?.summary.machinesAtSite ?? 0} At Site
              </span>
              <span className="text-xs text-rose-600 font-semibold">
                • {data?.summary.machinesRepairing ?? 0} Repairing • {data?.summary.lowStockCount ?? 0} Low Stock
              </span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Advance Money Disbursed (Month)</span>
              <Wallet className="w-4 h-4 text-violet-600" />
            </div>
            <div className="mt-2">
              <div className="text-2xl font-bold text-slate-900 tabular-nums">
                {formatINR(data?.summary.advanceDisbursedTotal ?? 0)}
              </div>
              <div className="text-xs text-amber-700 font-medium">
                Pending Admin Approval: {formatINR(data?.summary.advancePendingApproval ?? 0)}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Pending Work & Net Outstanding</span>
              <ClockAlert className="w-4 h-4 text-rose-600" />
            </div>
            <div className="mt-2">
              <div className="text-2xl font-bold text-slate-900 tabular-nums">
                {formatINR(data?.summary.totalOutstanding ?? 0)}
              </div>
              <div className="text-xs text-slate-600">
                {data?.summary.pendingInputsCount ?? 0} GPS Inputs • {data?.summary.pendingWorkDoneCount ?? 0} Work Done • {data?.summary.pendingPayablesCount ?? 0} Payables
              </div>
            </div>
          </div>
        </div>

        {/* Middle Grid: Today Active Sites + Pending Work & Countdowns */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Today Active Site Deployments */}
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-slate-900">
                Today Active Site Allocation ({filteredSchedules.length})
              </h2>
              <Link
                href="/schedule"
                className="text-xs font-semibold text-amber-700 hover:underline flex items-center gap-1"
              >
                Open Today Entry <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 uppercase border-y border-slate-200">
                  <tr>
                    <th className="py-2 px-2.5">Operator</th>
                    <th className="py-2 px-2.5">Site</th>
                    <th className="py-2 px-2.5">Type of Work</th>
                    <th className="py-2 px-2.5">Time / Shift</th>
                    <th className="py-2 px-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSchedules.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="py-2 px-2.5 font-semibold text-slate-900">
                        {s.worker.fullName}
                      </td>
                      <td className="py-2 px-2.5 text-slate-700">{s.site.name}</td>
                      <td className="py-2 px-2.5">{s.typeOfWork}</td>
                      <td className="py-2 px-2.5 tabular-nums">
                        {s.startTime}-{s.endTime}{" "}
                        <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">
                          {s.shiftFactor}x
                        </span>
                      </td>
                      <td className="py-2 px-2.5">
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-medium text-[11px]">
                          {s.workStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {filteredSchedules.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        No schedules logged for this filter today.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pending Work & Alerts */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-4">
            <h2 className="text-sm font-bold text-slate-900">
              Pending Work & Follow-up Countdowns
            </h2>

            <div className="space-y-2 text-xs">
              <Link
                href="/entry-logs?tab=approvals"
                className="flex items-center justify-between p-2.5 rounded-lg bg-amber-50 border border-amber-200 hover:bg-amber-100"
              >
                <span className="font-medium text-amber-950">Operator GPS Photo Approvals</span>
                <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-bold">
                  {data?.summary.pendingInputsCount ?? 0}
                </span>
              </Link>
              <Link
                href="/schedule?tab=work-done"
                className="flex items-center justify-between p-2.5 rounded-lg bg-blue-50 border border-blue-200 hover:bg-blue-100"
              >
                <span className="font-medium text-blue-950">Pending Daily Work Done Queue</span>
                <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white font-bold">
                  {data?.summary.pendingWorkDoneCount ?? 0}
                </span>
              </Link>
              <Link
                href="/financials?tab=payables"
                className="flex items-center justify-between p-2.5 rounded-lg bg-rose-50 border border-rose-200 hover:bg-rose-100"
              >
                <span className="font-medium text-rose-950">Payables Awaiting Admin Approval</span>
                <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white font-bold">
                  {data?.summary.pendingPayablesCount ?? 0}
                </span>
              </Link>
            </div>

            {/* 45-Day Purchase Bill Countdown & Cheque Countdown */}
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="text-[11px] font-bold uppercase text-slate-500">
                45-Day Vendor Bill Countdowns
              </div>
              {data?.billsCountdown.slice(0, 3).map((b) => (
                <div key={b.id} className="flex items-center justify-between text-xs bg-slate-50 p-2 rounded">
                  <div className="truncate pr-2">
                    <div className="font-semibold text-slate-800">{b.billNo}</div>
                    <div className="text-[11px] text-slate-500 truncate">{b.vendorName}</div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded font-bold shrink-0 ${
                      b.daysLeft <= 7
                        ? "bg-rose-100 text-rose-700"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {b.daysLeft}d left
                  </span>
                </div>
              ))}

              <div className="text-[11px] font-bold uppercase text-slate-500 pt-1">
                Cheque Date Countdowns
              </div>
              {data?.chequesCountdown.slice(0, 3).map((c) => (
                <div key={c.id} className="flex items-center justify-between text-xs bg-slate-50 p-2 rounded">
                  <div className="truncate pr-2">
                    <div className="font-semibold text-slate-800">
                      {c.chequeNo} ({formatINR(c.amount)})
                    </div>
                    <div className="text-[11px] text-slate-500">Inv: {c.docNo}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold shrink-0">
                    {c.daysLeft}d
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Row: Inventory Low Stock + Circulars */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                Inventory Status & Reorder Alerts
              </h2>
              <Link href="/procurement" className="text-xs font-semibold text-amber-700 hover:underline">
                View Inventory
              </Link>
            </div>
            <div className="space-y-2">
              {data?.lowStockProducts.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-rose-50 border border-rose-200"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{p.name}</div>
                    <div className="text-[11px] text-slate-500">SKU: {p.sku}</div>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-rose-700">
                      {p.currentStock} {p.unit}
                    </span>
                    <div className="text-[10px] text-slate-500">
                      Min: {p.reorderLevel} {p.unit}
                    </div>
                  </div>
                </div>
              ))}
              {(data?.lowStockProducts.length || 0) === 0 && (
                <p className="text-xs text-emerald-700 bg-emerald-50 p-3 rounded-lg">
                  All Diamond Segments, RE500 Cartridges, Core Bits & Spares are above reorder level.
                </p>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-amber-500" />
                Company Circulars & Site Notices
              </h2>
              <Link href="/masters?tab=circulars" className="text-xs font-semibold text-amber-700 hover:underline">
                Manage Circulars
              </Link>
            </div>
            <div className="space-y-2.5">
              {data?.circulars.map((c) => (
                <div
                  key={c.id}
                  className={`p-3 rounded-lg border text-xs ${
                    c.priority === "URGENT"
                      ? "bg-amber-50 border-amber-300"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-slate-900">{c.title}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-semibold">
                      {c.priority}
                    </span>
                  </div>
                  <p className="text-slate-600">{c.message}</p>
                  <div className="mt-1 text-[10px] text-slate-400">
                    Issued by {c.publishedBy}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
