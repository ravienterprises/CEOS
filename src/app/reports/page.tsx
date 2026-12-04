"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { formatINR } from "@/lib/domain";
import { Download, BarChart3 } from "lucide-react";

interface ReportsPayload {
  productInOut: Array<{
    id: string;
    sku: string;
    name: string;
    unit: string;
    totalInward: number;
    totalOutward: number;
    currentStock: number;
    stockValue: number;
  }>;
  purchasePayableReport: Array<{
    id: string;
    billNo: string;
    vendorName: string;
    dueDate: string;
    daysLeft: number;
    totalAmount: number;
    paidAmount: number;
    balanceDue: number;
    reconcileStatus: string;
  }>;
  siteCosting: Array<{
    site: { id: string; name: string };
    shiftsCount: number;
    operatorCharges: number;
    additionalCharges: number;
    repairCost: number;
    totalCost: number;
    workRevenue: number;
    margin: number;
  }>;
  monthlyRevenue: Array<{
    month: string;
    clientName: string;
    siteName: string;
    billed: number;
    collected: number;
  }>;
  repairSummary: {
    totalIncidents: number;
    totalSparesCost: number;
    totalLaborCost: number;
    grandRepairCost: number;
    items: Array<{
      id: string;
      date: string;
      issueDescription: string;
      sparesCost: number;
      laborCharge: number;
      totalRepairCost: number;
      machine: { assetCode: string; name: string };
    }>;
  };
}

export default function ReportsPage() {
  const [data, setData] = useState<ReportsPayload | null>(null);

  useEffect(() => {
    fetch("/api/reports")
      .then((r) => r.json())
      .then(setData);
  }, []);

  function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
    const csv = [
      headers.join(","),
      ...rows.map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <AppShell
      title="Operational & Financial Reports"
      subtitle="Product Inwards/Outwards, Purchase Payable/Reconcile, Site-Wise Costing, Monthly Revenue & Repairing Cost Summary"
    >
      <div className="space-y-5">
        {/* 1. Site-wise Costing */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-amber-500" />
              Site-Wise Costing (Operator Charges + Travelling/Additional + Repairing)
            </h3>
            <button
              onClick={() =>
                data &&
                downloadCsv(
                  "ceos-site-costing.csv",
                  ["Site", "Shifts", "Operator Charges", "Additional/Travel", "Repair Cost", "Total Cost", "Work Revenue", "Margin"],
                  data.siteCosting.map((s) => [
                    s.site.name,
                    s.shiftsCount,
                    s.operatorCharges,
                    s.additionalCharges,
                    s.repairCost,
                    s.totalCost,
                    s.workRevenue,
                    s.margin,
                  ])
                )
              }
              className="px-2.5 py-1.5 rounded bg-slate-900 text-white text-xs font-semibold flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 uppercase border-y">
              <tr>
                <th className="py-2 px-2">Site</th>
                <th className="py-2 px-2">Shifts</th>
                <th className="py-2 px-2">Operator Charges</th>
                <th className="py-2 px-2">Travel / Addl</th>
                <th className="py-2 px-2">Repair Cost</th>
                <th className="py-2 px-2">Total Cost</th>
                <th className="py-2 px-2">Work Revenue</th>
                <th className="py-2 px-2">Net Margin</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data?.siteCosting.map((s) => (
                <tr key={s.site.id}>
                  <td className="py-2 px-2 font-bold">{s.site.name}</td>
                  <td className="py-2 px-2 tabular-nums">{s.shiftsCount}</td>
                  <td className="py-2 px-2 tabular-nums">{formatINR(s.operatorCharges)}</td>
                  <td className="py-2 px-2 tabular-nums">{formatINR(s.additionalCharges)}</td>
                  <td className="py-2 px-2 tabular-nums">{formatINR(s.repairCost)}</td>
                  <td className="py-2 px-2 font-bold tabular-nums">{formatINR(s.totalCost)}</td>
                  <td className="py-2 px-2 text-emerald-700 font-semibold tabular-nums">{formatINR(s.workRevenue)}</td>
                  <td className={`py-2 px-2 font-bold tabular-nums ${s.margin >= 0 ? "text-emerald-700" : "text-rose-700"}`}>{formatINR(s.margin)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 2. Product-wise Inwards & Outwards */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Product-Wise Inwards & Outwards</h3>
            <button
              onClick={() =>
                data &&
                downloadCsv(
                  "ceos-product-in-out.csv",
                  ["SKU", "Product", "Inward", "Outward", "Current Stock", "Value"],
                  data.productInOut.map((p) => [p.sku, p.name, p.totalInward, p.totalOutward, p.currentStock, p.stockValue])
                )
              }
              className="px-2.5 py-1.5 rounded bg-slate-100 text-slate-800 text-xs font-semibold flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 uppercase border-y">
              <tr>
                <th className="py-2 px-2">SKU</th>
                <th className="py-2 px-2">Product</th>
                <th className="py-2 px-2">Total Inward</th>
                <th className="py-2 px-2">Total Outward</th>
                <th className="py-2 px-2">Closing Stock</th>
                <th className="py-2 px-2">Stock Value</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data?.productInOut.map((p) => (
                <tr key={p.id}>
                  <td className="py-2 px-2 font-mono">{p.sku}</td>
                  <td className="py-2 px-2 font-semibold">{p.name}</td>
                  <td className="py-2 px-2 text-emerald-700 font-bold tabular-nums">+{p.totalInward}</td>
                  <td className="py-2 px-2 text-rose-700 font-bold tabular-nums">-{p.totalOutward}</td>
                  <td className="py-2 px-2 font-bold tabular-nums">{p.currentStock} {p.unit}</td>
                  <td className="py-2 px-2 tabular-nums">{formatINR(p.stockValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 3. Purchase Bill Payable + Monthly Revenue */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Purchase Bill-Wise Payable / Reconcile</h3>
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 uppercase border-y">
                <tr>
                  <th className="py-2 px-2">Bill No</th>
                  <th className="py-2 px-2">Vendor</th>
                  <th className="py-2 px-2">Countdown</th>
                  <th className="py-2 px-2">Balance Due</th>
                  <th className="py-2 px-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data?.purchasePayableReport.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2 px-2 font-mono font-bold">{b.billNo}</td>
                    <td className="py-2 px-2">{b.vendorName}</td>
                    <td className="py-2 px-2">{b.daysLeft}d</td>
                    <td className="py-2 px-2 font-bold tabular-nums">{formatINR(b.balanceDue)}</td>
                    <td className="py-2 px-2">{b.reconcileStatus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Monthly Revenue by Client / Site</h3>
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 uppercase border-y">
                <tr>
                  <th className="py-2 px-2">Month</th>
                  <th className="py-2 px-2">Client / Site</th>
                  <th className="py-2 px-2">Net Billed</th>
                  <th className="py-2 px-2">Collected</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data?.monthlyRevenue.map((r, i) => (
                  <tr key={i}>
                    <td className="py-2 px-2 font-mono">{r.month}</td>
                    <td className="py-2 px-2"><strong>{r.clientName}</strong><div className="text-[10px] text-slate-500">{r.siteName}</div></td>
                    <td className="py-2 px-2 font-bold tabular-nums">{formatINR(r.billed)}</td>
                    <td className="py-2 px-2 text-emerald-700 font-bold tabular-nums">{formatINR(r.collected)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* 4. Repairing Cost & Summary */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
          <div className="flex flex-wrap justify-between items-center mb-3 gap-2">
            <h3 className="text-sm font-bold text-slate-900">Repairing Cost & Summary</h3>
            <div className="flex gap-3 text-xs">
              <span>Incidents: <strong>{data?.repairSummary.totalIncidents ?? 0}</strong></span>
              <span>Spares: <strong>{formatINR(data?.repairSummary.totalSparesCost ?? 0)}</strong></span>
              <span>Labor: <strong>{formatINR(data?.repairSummary.totalLaborCost ?? 0)}</strong></span>
              <span className="text-rose-700 font-bold">Total: {formatINR(data?.repairSummary.grandRepairCost ?? 0)}</span>
            </div>
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 uppercase border-y">
              <tr>
                <th className="py-2 px-2">Date</th>
                <th className="py-2 px-2">Machine</th>
                <th className="py-2 px-2">Issue</th>
                <th className="py-2 px-2">Spares</th>
                <th className="py-2 px-2">Labor</th>
                <th className="py-2 px-2">Total Repair Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data?.repairSummary.items.map((it) => (
                <tr key={it.id}>
                  <td className="py-2 px-2">{it.date}</td>
                  <td className="py-2 px-2 font-semibold">{it.machine.assetCode} - {it.machine.name}</td>
                  <td className="py-2 px-2">{it.issueDescription}</td>
                  <td className="py-2 px-2 tabular-nums">{formatINR(it.sparesCost)}</td>
                  <td className="py-2 px-2 tabular-nums">{formatINR(it.laborCharge)}</td>
                  <td className="py-2 px-2 font-bold text-rose-700 tabular-nums">{formatINR(it.totalRepairCost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
