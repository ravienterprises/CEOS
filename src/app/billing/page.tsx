"use client";

import React, { useEffect, useState, useCallback } from "react";
import { AppShell } from "@/components/AppShell";
import { formatINR } from "@/lib/domain";
import {
  ReceiptIndianRupee,
  History,
  Printer,
  ArrowRightLeft,
  Plus,
  Edit3,
  Trash2,
} from "lucide-react";

interface LineItem {
  description: string;
  hsnSac?: string;
  unit: string;
  qty: number;
  rate: number;
  gstRate: number;
}

interface BillingDoc {
  id: string;
  docCategory: string;
  docNo: string;
  docDate: string;
  dueDate: string;
  currentVersion: number;
  linkedInvoiceId?: string | null;
  itemsJson: string;
  taxableSubtotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  grossTotal: number;
  cnAppliedDeduction: number;
  netEffectiveValue: number;
  tdsPercent: number;
  tdsDeducted: number;
  retentionPercent: number;
  retentionHeld: number;
  amountCollected: number;
  balanceOutstanding: number;
  status: string;
  notes?: string | null;
  client: { id: string; name: string; gstin?: string; billingAddress?: string };
  site: { id: string; name: string; location?: string };
}

interface BillingPayload {
  docs: BillingDoc[];
  clients: Array<{ id: string; name: string }>;
  sites: Array<{ id: string; name: string; clientId: string }>;
  workOrders: Array<{ id: string; woNo: string; title: string }>;
  company: {
    name: string;
    gstin?: string;
    address?: string;
    bankName?: string;
    accountNo?: string;
    ifsc?: string;
  } | null;
}

const CATEGORIES = [
  "ALL",
  "GST_INVOICE",
  "WITHOUT_GST",
  "RA_BILL",
  "BOQ_BILL",
  "TA_BILL",
  "PI",
  "TI",
  "CN",
  "DN",
];

const DEFAULT_LINE: LineItem = {
  description: "110mm RCC Core Cutting & Anchoring",
  hsnSac: "9954",
  unit: "NOS",
  qty: 50,
  rate: 850,
  gstRate: 18,
};

export default function BillingPage() {
  const [data, setData] = useState<BillingPayload | null>(null);
  const [filterCat, setFilterCat] = useState("ALL");
  const [msg, setMsg] = useState("");
  const [printDoc, setPrintDoc] = useState<BillingDoc | null>(null);
  const [versionModal, setVersionModal] = useState<{
    docNo: string;
    versions: Array<{ versionNo: number; changeNote?: string; editedByName: string; createdAt: string }>;
    logs: Array<{ action: string; summary: string; userName: string; createdAt: string }>;
  } | null>(null);

  const [form, setForm] = useState({
    id: "",
    docCategory: "TI",
    clientId: "",
    siteId: "",
    workOrderId: "",
    linkedInvoiceId: "",
    docDate: new Date().toISOString().slice(0, 10),
    notes: "",
    changeNote: "",
  });
  const [items, setItems] = useState<LineItem[]>([{ ...DEFAULT_LINE }]);

  const load = useCallback(async () => {
    const res = await fetch("/api/billing");
    if (res.ok) setData(await res.json());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const existingInvoicesForCN = (data?.docs || []).filter(
    (d) => d.docCategory !== "CN" && d.docCategory !== "PI" && d.netEffectiveValue > 0
  );

  const filteredDocs = (data?.docs || []).filter(
    (d) => filterCat === "ALL" || d.docCategory === filterCat
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const action = form.id ? "UPDATE_BILL" : "CREATE_BILL";
    const res = await fetch("/api/billing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        id: form.id || undefined,
        docCategory: form.docCategory,
        clientId: form.clientId,
        siteId: form.siteId,
        workOrderId: form.workOrderId || null,
        linkedInvoiceId: form.linkedInvoiceId || null,
        docDate: form.docDate,
        notes: form.notes,
        changeNote: form.changeNote,
        items: items.map((it) => ({
          ...it,
          qty: Number(it.qty),
          rate: Number(it.rate),
          gstRate: form.docCategory === "WITHOUT_GST" ? 0 : Number(it.gstRate),
        })),
      }),
    });
    const out = await res.json();
    if (!res.ok) {
      setMsg(out.error || "Failed to generate billing document");
      return;
    }
    setMsg(
      `${out.record.docCategory} ${out.record.docNo} saved (v${out.record.currentVersion}) & logged in Sales Ledger!`
    );
    setForm({ ...form, id: "", changeNote: "", linkedInvoiceId: "" });
    setItems([{ ...DEFAULT_LINE }]);
    await load();
  }

  async function openHistory(doc: BillingDoc) {
    const res = await fetch(`/api/billing?versions=BILLING_DOC:${doc.id}`);
    if (res.ok) {
      const json = await res.json();
      setVersionModal({
        docNo: doc.docNo,
        versions: json.versions || [],
        logs: json.logs || [],
      });
    }
  }

  async function convertPiToTi(id: string) {
    setMsg("");
    const res = await fetch("/api/billing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CONVERT_PI_TO_TI", id }),
    });
    const out = await res.json();
    if (!res.ok) {
      setMsg(out.error || "Failed to convert PI to TI");
      return;
    }
    setMsg(`Converted Proforma Invoice to Tax Invoice ${out.record.docNo}!`);
    await load();
  }

  return (
    <AppShell
      title="Billing & Version-Controlled Ledger"
      subtitle="GST Invoice, Without GST, RA Bill, BOQ Bill, TA Bill, PI, TI, CN (deducts from Invoice), DN"
    >
      <div className="space-y-4">
        {/* Create / Edit Multi-Line Billing Form */}
        <div className="no-print bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Plus className="w-4 h-4 text-amber-500" />
              {form.id ? "Edit Billing Document (Creates Next Version)" : "Generate New Bill / Invoice / CN / DN"}
            </h3>
            {form.id && (
              <button
                type="button"
                onClick={() => {
                  setForm({ ...form, id: "", changeNote: "" });
                  setItems([{ ...DEFAULT_LINE }]);
                }}
                className="text-xs px-2.5 py-1 rounded bg-slate-100 font-semibold"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <select
                value={form.docCategory}
                disabled={Boolean(form.id)}
                onChange={(e) => setForm({ ...form, docCategory: e.target.value })}
                className="border rounded px-2.5 py-2 font-semibold"
              >
                <option value="TI">TI (Tax Invoice / GST)</option>
                <option value="GST_INVOICE">GST Invoice</option>
                <option value="WITHOUT_GST">Invoice Without GST</option>
                <option value="RA_BILL">RA Bill</option>
                <option value="BOQ_BILL">BOQ Bill</option>
                <option value="TA_BILL">TA Bill</option>
                <option value="PI">PI (Proforma Invoice)</option>
                <option value="CN">CN (Credit Note — Deducts from Invoice)</option>
                <option value="DN">DN (Debit Note)</option>
              </select>

              <select
                required
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                className="border rounded px-2.5 py-2"
              >
                <option value="">Select Client...</option>
                {data?.clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>

              <select
                required
                value={form.siteId}
                onChange={(e) => setForm({ ...form, siteId: e.target.value })}
                className="border rounded px-2.5 py-2"
              >
                <option value="">Select Site...</option>
                {data?.sites.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>

              <select
                required={form.docCategory === "CN"}
                value={form.linkedInvoiceId}
                onChange={(e) => setForm({ ...form, linkedInvoiceId: e.target.value })}
                className={`border rounded px-2.5 py-2 ${
                  form.docCategory === "CN" ? "border-rose-400 bg-rose-50 font-semibold" : ""
                }`}
              >
                <option value="">
                  {form.docCategory === "CN"
                    ? "REQUIRED: Select Target Invoice for CN..."
                    : "Linked Invoice / WO (Optional)"}
                </option>
                {existingInvoicesForCN.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.docNo} ({inv.client.name} — Net {formatINR(inv.netEffectiveValue)})
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={form.docDate}
                onChange={(e) => setForm({ ...form, docDate: e.target.value })}
                className="border rounded px-2.5 py-2"
              />

              <select
                value={form.workOrderId}
                onChange={(e) => setForm({ ...form, workOrderId: e.target.value })}
                className="border rounded px-2.5 py-2"
              >
                <option value="">Work Order (Optional)</option>
                {data?.workOrders.map((wo) => (
                  <option key={wo.id} value={wo.id}>{wo.woNo}</option>
                ))}
              </select>
            </div>

            {/* Multi-line Items */}
            <div className="space-y-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-700">Line Items ({items.length})</span>
                <button
                  type="button"
                  onClick={() => setItems([...items, { ...DEFAULT_LINE, description: "" }])}
                  className="px-2.5 py-1 rounded bg-slate-900 text-white font-semibold flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Add Line Item
                </button>
              </div>
              {items.map((it, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <input
                    required
                    placeholder="Line Item Description"
                    value={it.description}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], description: e.target.value };
                      setItems(next);
                    }}
                    className="sm:col-span-5 border rounded px-2.5 py-1.5"
                  />
                  <input
                    placeholder="Unit"
                    value={it.unit}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], unit: e.target.value };
                      setItems(next);
                    }}
                    className="sm:col-span-1 border rounded px-2 py-1.5"
                  />
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    placeholder="Qty"
                    value={it.qty}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], qty: Number(e.target.value) };
                      setItems(next);
                    }}
                    className="sm:col-span-2 border rounded px-2 py-1.5"
                  />
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    placeholder="Rate ₹"
                    value={it.rate}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], rate: Number(e.target.value) };
                      setItems(next);
                    }}
                    className="sm:col-span-2 border rounded px-2 py-1.5"
                  />
                  <input
                    type="number"
                    placeholder="GST %"
                    disabled={form.docCategory === "WITHOUT_GST"}
                    value={form.docCategory === "WITHOUT_GST" ? 0 : it.gstRate}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], gstRate: Number(e.target.value) };
                      setItems(next);
                    }}
                    className="sm:col-span-1 border rounded px-2 py-1.5"
                  />
                  <div className="sm:col-span-1 flex justify-end">
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setItems(items.filter((_, i) => i !== idx))}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                        title="Remove line"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
              <input
                placeholder="Notes / Terms (Optional)"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="sm:col-span-4 border rounded px-2.5 py-2"
              />
              {form.id && (
                <input
                  required
                  placeholder="Reason for edit (recorded in Version Control)..."
                  value={form.changeNote}
                  onChange={(e) => setForm({ ...form, changeNote: e.target.value })}
                  className="sm:col-span-4 border border-amber-300 bg-amber-50 rounded px-2.5 py-2"
                />
              )}
              <button
                type="submit"
                className="sm:col-span-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg px-3 py-2"
              >
                {form.id ? "Save New Version" : "Issue & Log in Ledger"}
              </button>
            </div>
          </form>
        </div>

        {msg && (
          <div className="no-print p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900">
            {msg}
          </div>
        )}

        {/* Filter Chips */}
        <div className="no-print flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setFilterCat(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                filterCat === cat ? "bg-slate-900 text-white" : "bg-white border border-slate-200 text-slate-600"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Billing Ledger Table */}
        <div className="no-print bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
          <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
            <ReceiptIndianRupee className="w-4 h-4 text-amber-500" />
            Sales Invoice Generated Ledger ({filteredDocs.length})
          </h3>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 uppercase border-y">
              <tr>
                <th className="py-2 px-2">Doc No / Date</th>
                <th className="py-2 px-2">Type</th>
                <th className="py-2 px-2">Ver</th>
                <th className="py-2 px-2">Client / Site</th>
                <th className="py-2 px-2">Gross (₹)</th>
                <th className="py-2 px-2">CN Minus</th>
                <th className="py-2 px-2">Net Value</th>
                <th className="py-2 px-2">TDS + Ret</th>
                <th className="py-2 px-2">Balance</th>
                <th className="py-2 px-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredDocs.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50">
                  <td className="py-2 px-2">
                    <div className="font-mono font-bold text-slate-900">{d.docNo}</div>
                    <div className="text-[10px] text-slate-500">{d.docDate}</div>
                  </td>
                  <td className="py-2 px-2">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      d.docCategory === "CN" ? "bg-rose-100 text-rose-800" :
                      d.docCategory === "PI" ? "bg-blue-100 text-blue-800" : "bg-slate-100 text-slate-800"
                    }`}>
                      {d.docCategory}
                    </span>
                  </td>
                  <td className="py-2 px-2 font-mono font-bold">v{d.currentVersion}</td>
                  <td className="py-2 px-2">
                    <div className="font-semibold">{d.client.name}</div>
                    <div className="text-[10px] text-slate-500">{d.site.name}</div>
                  </td>
                  <td className="py-2 px-2 tabular-nums">{formatINR(d.grossTotal)}</td>
                  <td className="py-2 px-2 tabular-nums text-rose-700 font-semibold">
                    {d.cnAppliedDeduction > 0 ? `- ${formatINR(d.cnAppliedDeduction)}` : "-"}
                  </td>
                  <td className="py-2 px-2 font-bold tabular-nums">{formatINR(d.netEffectiveValue)}</td>
                  <td className="py-2 px-2 text-[11px] tabular-nums">
                    TDS {formatINR(d.tdsDeducted)} / Ret {formatINR(d.retentionHeld)}
                  </td>
                  <td className="py-2 px-2 font-bold text-amber-800 tabular-nums">
                    {formatINR(d.balanceOutstanding)}
                  </td>
                  <td className="py-2 px-2">
                    <div className="flex flex-wrap gap-1">
                      <button
                        onClick={() => setPrintDoc(d)}
                        className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 flex items-center gap-1"
                        title="Print / PDF"
                      >
                        <Printer className="w-3 h-3" /> Print
                      </button>
                      <button
                        onClick={() => openHistory(d)}
                        className="px-2 py-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 flex items-center gap-1"
                      >
                        <History className="w-3 h-3" /> Audit
                      </button>
                      {d.docCategory !== "CN" && d.status !== "CONVERTED" && (
                        <button
                          onClick={() => {
                            const parsed: LineItem[] = JSON.parse(d.itemsJson || "[]");
                            setForm({
                              id: d.id,
                              docCategory: d.docCategory,
                              clientId: d.client.id,
                              siteId: d.site.id,
                              workOrderId: "",
                              linkedInvoiceId: d.linkedInvoiceId || "",
                              docDate: d.docDate,
                              notes: d.notes || "",
                              changeNote: "",
                            });
                            setItems(
                              parsed.length > 0
                                ? parsed.map((p) => ({
                                    description: p.description || "",
                                    hsnSac: p.hsnSac || "9954",
                                    unit: p.unit || "NOS",
                                    qty: Number(p.qty || 1),
                                    rate: Number(p.rate || 0),
                                    gstRate: Number(p.gstRate ?? 18),
                                  }))
                                : [{ ...DEFAULT_LINE }]
                            );
                          }}
                          className="px-2 py-1 rounded bg-blue-50 text-blue-700 flex items-center gap-1"
                        >
                          <Edit3 className="w-3 h-3" /> Edit
                        </button>
                      )}
                      {d.docCategory === "PI" && d.status !== "CONVERTED" && (
                        <button
                          onClick={() => convertPiToTi(d.id)}
                          className="px-2 py-1 rounded bg-emerald-600 text-white flex items-center gap-1 font-semibold"
                        >
                          <ArrowRightLeft className="w-3 h-3" /> To TI
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Printable A4 Invoice Sheet */}
        {printDoc && (
          <div className="print-sheet bg-white border-2 border-slate-300 rounded-xl p-6 shadow-lg space-y-4">
            <div className="no-print flex justify-between items-center border-b pb-3">
              <span className="text-xs font-bold uppercase text-slate-500">A4 Print / Save as PDF Preview</span>
              <div className="flex gap-2">
                <button onClick={() => window.print()} className="px-3 py-1.5 rounded bg-slate-900 text-white text-xs font-bold">Print / PDF</button>
                <button onClick={() => setPrintDoc(null)} className="px-3 py-1.5 rounded bg-slate-100 text-xs">Close</button>
              </div>
            </div>

            <div className="flex justify-between border-b pb-4">
              <div>
                <h2 className="text-xl font-black text-slate-900">{data?.company?.name}</h2>
                <p className="text-xs text-slate-600">{data?.company?.address}</p>
                <p className="text-xs font-mono font-bold mt-1">GSTIN: {data?.company?.gstin}</p>
              </div>
              <div className="text-right">
                <div className="text-lg font-extrabold uppercase text-amber-700">{printDoc.docCategory}</div>
                <div className="text-sm font-mono font-bold">{printDoc.docNo} (v{printDoc.currentVersion})</div>
                <div className="text-xs text-slate-600">Date: {printDoc.docDate}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-3 rounded border">
              <div>
                <div className="font-bold text-slate-500 uppercase">Billed To</div>
                <div className="font-bold text-sm">{printDoc.client.name}</div>
                <div>{printDoc.client.billingAddress}</div>
                <div className="font-mono">GSTIN: {printDoc.client.gstin}</div>
              </div>
              <div>
                <div className="font-bold text-slate-500 uppercase">Project Site</div>
                <div className="font-bold text-sm">{printDoc.site.name}</div>
                <div>{printDoc.site.location}</div>
              </div>
            </div>

            <table className="w-full text-xs border-collapse border">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="p-2 border text-left">Description</th>
                  <th className="p-2 border">HSN/SAC</th>
                  <th className="p-2 border">Qty</th>
                  <th className="p-2 border">Unit</th>
                  <th className="p-2 border text-right">Rate</th>
                  <th className="p-2 border text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {(JSON.parse(printDoc.itemsJson || "[]") as Array<{ description: string; hsnSac?: string; qty: number; unit: string; rate: number; amount?: number }>).map(
                  (it, i) => (
                    <tr key={i}>
                      <td className="p-2 border">{it.description}</td>
                      <td className="p-2 border text-center">{it.hsnSac || "9954"}</td>
                      <td className="p-2 border text-center">{it.qty}</td>
                      <td className="p-2 border text-center">{it.unit}</td>
                      <td className="p-2 border text-right">{formatINR(it.rate)}</td>
                      <td className="p-2 border text-right font-semibold">
                        {formatINR(it.amount || it.qty * it.rate)}
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>

            <div className="flex justify-between items-end pt-3 text-xs">
              <div>
                <div className="font-bold">Bank Details:</div>
                <div>{data?.company?.bankName} • A/C: {data?.company?.accountNo} • IFSC: {data?.company?.ifsc}</div>
              </div>
              <div className="w-64 space-y-1 text-right">
                <div>Taxable: <strong>{formatINR(printDoc.taxableSubtotal)}</strong></div>
                <div>CGST + SGST + IGST: <strong>{formatINR(printDoc.cgst + printDoc.sgst + printDoc.igst)}</strong></div>
                <div>Gross Total: <strong>{formatINR(printDoc.grossTotal)}</strong></div>
                {printDoc.cnAppliedDeduction > 0 && (
                  <div className="text-rose-700">Less CN Applied: <strong>- {formatINR(printDoc.cnAppliedDeduction)}</strong></div>
                )}
                <div className="text-sm font-black border-t pt-1">Net Effective Value: {formatINR(printDoc.netEffectiveValue)}</div>
              </div>
            </div>
          </div>
        )}

        {/* Version Control & Editor Audit Modal */}
        {versionModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl max-w-xl w-full p-5 shadow-2xl space-y-4">
              <div className="flex justify-between items-center border-b pb-2">
                <h3 className="font-bold text-sm">Version Control & Edit History — {versionModal.docNo}</h3>
                <button onClick={() => setVersionModal(null)} className="px-2 py-1 text-xs bg-slate-100 rounded">Close</button>
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto text-xs">
                <div className="font-bold text-slate-600 uppercase text-[11px]">Version Snapshots</div>
                {versionModal.versions.map((v) => (
                  <div key={v.versionNo} className="p-2.5 rounded border bg-slate-50">
                    <div className="flex justify-between font-bold">
                      <span>v{v.versionNo}</span>
                      <span>Edited by: {v.editedByName}</span>
                    </div>
                    <div className="text-slate-600">{v.changeNote}</div>
                    <div className="text-[10px] text-slate-400">{new Date(v.createdAt).toLocaleString()}</div>
                  </div>
                ))}
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs border-t pt-2">
                <div className="font-bold text-slate-600 uppercase text-[11px]">Audit Trail</div>
                {versionModal.logs.map((l, idx) => (
                  <div key={idx} className="flex justify-between text-slate-700">
                    <span><strong>{l.action}</strong>: {l.summary}</span>
                    <span className="text-slate-400">{l.userName}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
