"use client";

import React, { useEffect, useState, useCallback } from "react";
import { AppShell } from "@/components/AppShell";
import { formatINR } from "@/lib/domain";
import { BookOpen, ShieldAlert, TrendingUp, Percent, GitCompareArrows, Lock, CheckCircle2, Send } from "lucide-react";

type FinTab = "payables" | "ledgers" | "receivables" | "taxes" | "reconcile";

interface FinPayload {
  billingDocs: Array<{
    id: string;
    docNo: string;
    docCategory: string;
    docDate: string;
    grossTotal: number;
    cnAppliedDeduction: number;
    netEffectiveValue: number;
    amountCollected: number;
    balanceOutstanding: number;
    client: { name: string };
    site: { name: string };
  }>;
  purchaseBills: Array<{
    id: string;
    billNo: string;
    billDate: string;
    dueDate: string;
    daysLeft: number;
    totalAmount: number;
    paidAmount: number;
    reconcileStatus: string;
    vendor: { name: string };
  }>;
  deliveryChallans: Array<{ id: string; dcNo: string; date: string; direction: string; status: string; site?: { name: string } | null }>;
  pettyCash: Array<{
    id: string;
    date: string;
    type: string;
    category: string;
    amount: number;
    description: string;
    approvalStatus: string;
    paidStatus: string;
    user: { id: string; name: string; role: string };
  }>;
  payables: Array<{
    id: string;
    payableType: string;
    referenceNo?: string | null;
    partyName: string;
    amount: number;
    dueDate?: string | null;
    description: string;
    approvalStatus: string;
    approvedByName?: string | null;
    paymentStatus: string;
    paymentSharedDetails?: string | null;
  }>;
  clientOutstanding: Array<{
    client: { id: string; name: string };
    invoiceCount: number;
    grossBilled: number;
    cnDeducted: number;
    collected: number;
    tds: number;
    retention: number;
    outstanding: number;
  }>;
  siteOutstanding: Array<{
    site: { id: string; name: string };
    grossBilled: number;
    cnDeducted: number;
    collected: number;
    retention: number;
    outstanding: number;
  }>;
  retentionRecords: Array<{
    id: string;
    docNo: string;
    docDate: string;
    clientName: string;
    siteName: string;
    taxableSubtotal: number;
    gstTotal: number;
    tdsPercent: number;
    tdsDeducted: number;
    retentionPercent: number;
    retentionHeld: number;
  }>;
  workerReconcile: Array<{
    worker: { id: string; fullName: string; empCode: string };
    totalShifts: number;
    earnedWage: number;
    totalAdvances: number;
    netBalance: number;
  }>;
  multiCompanyReconcile: Array<{
    company: { id: string; code: string; name: string; gstin?: string };
    salesTotal: number;
    salesCollected: number;
    salesOutstanding: number;
    purchaseTotal: number;
    purchasePaid: number;
  }>;
}

export default function FinancialsPage() {
  const [tab, setTab] = useState<FinTab>("payables");
  const [data, setData] = useState<FinPayload | null>(null);
  const [msg, setMsg] = useState("");
  const [payModal, setPayModal] = useState<{ id: string; partyName: string; amount: number } | null>(null);
  const [payRef, setPayRef] = useState("");
  const [payMode, setPayMode] = useState("NEFT");

  const [newPayable, setNewPayable] = useState({
    payableType: "UTILITY_BILL",
    partyName: "",
    referenceNo: "",
    amount: 2500,
    description: "",
  });

  const [pettyForm, setPettyForm] = useState({
    type: "EXPENSE",
    category: "SITE_EXPENSE",
    amount: 500,
    description: "",
  });

  const load = useCallback(async () => {
    const res = await fetch("/api/financials");
    if (res.ok) setData(await res.json());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function postFin(payload: Record<string, unknown>, okMsg: string) {
    setMsg("");
    const res = await fetch("/api/financials", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const out = await res.json();
    if (!res.ok) {
      setMsg(out.error || "Operation blocked");
      return false;
    }
    setMsg(okMsg);
    await load();
    return true;
  }

  return (
    <AppShell
      title="Financials, Ledgers & Reconciliation"
      subtitle="Admin Approval-Gated Payables, Client/Site/User Petty Cash Ledgers, Retention & Multi-Company Reconcile"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5 bg-white p-2 rounded-xl border border-slate-200 shadow-sm">
          {[
            { id: "payables", label: "Payables (Admin Approval-Gated)", icon: ShieldAlert },
            { id: "ledgers", label: "Ledgers (Client / Site / Petty Cash)", icon: BookOpen },
            { id: "receivables", label: "Receivables & Outstanding", icon: TrendingUp },
            { id: "taxes", label: "Retention & Tax Records", icon: Percent },
            { id: "reconcile", label: "Reconcile (Multi-Co / Wages / Bills)", icon: GitCompareArrows },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as FinTab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
                  tab === t.id ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {msg && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900">
            {msg}
          </div>
        )}

        {/* TAB 1: PAYABLES (ADMIN APPROVAL GATED) */}
        {tab === "payables" && (
          <div className="space-y-4">
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-950 flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0 text-amber-700" />
              <span>
                <strong>Payable Governance Rule:</strong> Utility Bills, Operator Advances/Salaries, Material Purchases, and Petty Cash/Suspense MUST be <strong>Approved by Admin</strong> before payment details can be executed & shared.
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Submit New Payable Request</h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await postFin(
                    { action: "CREATE_PAYABLE", ...newPayable },
                    "Payable request submitted — awaiting Admin Approval."
                  );
                }}
                className="grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs"
              >
                <select value={newPayable.payableType} onChange={(e) => setNewPayable({ ...newPayable, payableType: e.target.value })} className="border rounded px-2.5 py-2">
                  <option value="UTILITY_BILL">Utility Bills Payment</option>
                  <option value="SALARY_ADVANCE">Advance / Salary Operator</option>
                  <option value="MATERIAL_PURCHASE">Materials Purchase</option>
                  <option value="PETTY_SUSPENSE">Petty Cash / Suspense</option>
                </select>
                <input required placeholder="Vendor / Operator / Utility" value={newPayable.partyName} onChange={(e) => setNewPayable({ ...newPayable, partyName: e.target.value })} className="border rounded px-2.5 py-2" />
                <input placeholder="Ref / Bill No" value={newPayable.referenceNo} onChange={(e) => setNewPayable({ ...newPayable, referenceNo: e.target.value })} className="border rounded px-2.5 py-2" />
                <input type="number" required placeholder="Amount ₹" value={newPayable.amount} onChange={(e) => setNewPayable({ ...newPayable, amount: Number(e.target.value) })} className="border rounded px-2.5 py-2" />
                <input required placeholder="Description" value={newPayable.description} onChange={(e) => setNewPayable({ ...newPayable, description: e.target.value })} className="border rounded px-2.5 py-2" />
                <button type="submit" className="bg-slate-900 text-white font-bold rounded-lg px-3 py-2">Request Approval</button>
              </form>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Payable Queue & Admin Approvals</h3>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 uppercase border-y">
                  <tr>
                    <th className="py-2 px-2">Type</th>
                    <th className="py-2 px-2">Party / Ref</th>
                    <th className="py-2 px-2">Description</th>
                    <th className="py-2 px-2">Amount</th>
                    <th className="py-2 px-2">Admin Approval</th>
                    <th className="py-2 px-2">Payment Status / Shared Details</th>
                    <th className="py-2 px-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data?.payables.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 px-2 font-semibold">{p.payableType}</td>
                      <td className="py-2 px-2">
                        <div className="font-bold">{p.partyName}</div>
                        <div className="text-[10px] text-slate-500">{p.referenceNo || "-"}</div>
                      </td>
                      <td className="py-2 px-2">{p.description}</td>
                      <td className="py-2 px-2 font-bold tabular-nums">{formatINR(p.amount)}</td>
                      <td className="py-2 px-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          p.approvalStatus === "APPROVED" ? "bg-emerald-100 text-emerald-800" :
                          p.approvalStatus === "REJECTED" ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-800"
                        }`}>
                          {p.approvalStatus}
                        </span>
                        {p.approvedByName && <div className="text-[10px] text-slate-500">by {p.approvedByName}</div>}
                      </td>
                      <td className="py-2 px-2 text-[11px]">
                        {p.paymentStatus === "LOCKED_UNTIL_APPROVED" && (
                          <span className="text-rose-600 font-semibold flex items-center gap-1">
                            <Lock className="w-3 h-3" /> Locked (Needs Admin Approval)
                          </span>
                        )}
                        {p.paymentStatus === "READY_TO_PAY" && (
                          <span className="text-blue-700 font-semibold">Unlocked — Ready to Pay</span>
                        )}
                        {p.paymentStatus === "PAID" && (
                          <span className="text-emerald-700 font-semibold">{p.paymentSharedDetails}</span>
                        )}
                      </td>
                      <td className="py-2 px-2">
                        <div className="flex gap-1.5">
                          {p.approvalStatus === "PENDING_ADMIN" && (
                            <>
                              <button
                                onClick={() => postFin({ action: "APPROVE_PAYABLE", id: p.id }, "Approved by Admin! Payment unlocked.")}
                                className="px-2 py-1 rounded bg-emerald-600 text-white font-bold flex items-center gap-1"
                              >
                                <CheckCircle2 className="w-3 h-3" /> Approve
                              </button>
                              <button
                                onClick={() => postFin({ action: "REJECT_PAYABLE", id: p.id }, "Rejected payable request.")}
                                className="px-2 py-1 rounded bg-rose-100 text-rose-700 font-bold"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {p.approvalStatus === "APPROVED" && p.paymentStatus !== "PAID" && (
                            <button
                              onClick={() => setPayModal({ id: p.id, partyName: p.partyName, amount: p.amount })}
                              className="px-2 py-1 rounded bg-slate-900 text-white font-bold flex items-center gap-1"
                            >
                              <Send className="w-3 h-3" /> Pay & Share Details
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: LEDGERS (CLIENT / SITE / PETTY CASH USER-WISE / SALES RECEIVED / SALES GENERATED / DC) */}
        {tab === "ledgers" && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                <h3 className="text-sm font-bold text-slate-900 mb-3">Log Petty Cash / Suspense Entry (User-Wise)</h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await postFin({ action: "CREATE_PETTY_CASH", ...pettyForm }, "Petty cash entry logged!");
                  }}
                  className="space-y-2 text-xs"
                >
                  <select value={pettyForm.type} onChange={(e) => setPettyForm({ ...pettyForm, type: e.target.value })} className="w-full border rounded px-2.5 py-2">
                    <option value="EXPENSE">Petty Cash Expense</option>
                    <option value="SUSPENSE">Suspense Expense</option>
                    <option value="ALLOCATED">Petty Cash Allocated</option>
                  </select>
                  <input type="number" required placeholder="Amount ₹" value={pettyForm.amount} onChange={(e) => setPettyForm({ ...pettyForm, amount: Number(e.target.value) })} className="w-full border rounded px-2.5 py-2" />
                  <input required placeholder="Description" value={pettyForm.description} onChange={(e) => setPettyForm({ ...pettyForm, description: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                  <button type="submit" className="w-full bg-amber-500 text-slate-950 font-bold py-2 rounded-lg">Add Petty Cash Entry</button>
                </form>
              </div>
              <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
                <h3 className="text-sm font-bold text-slate-900 mb-3">User-Wise Petty Cash & Suspense Ledger</h3>
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 uppercase border-y">
                    <tr>
                      <th className="py-2 px-2">Date</th>
                      <th className="py-2 px-2">User</th>
                      <th className="py-2 px-2">Type</th>
                      <th className="py-2 px-2">Description</th>
                      <th className="py-2 px-2">Amount</th>
                      <th className="py-2 px-2">Approval</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data?.pettyCash.map((pc) => (
                      <tr key={pc.id}>
                        <td className="py-2 px-2">{pc.date}</td>
                        <td className="py-2 px-2 font-semibold">{pc.user.name} ({pc.user.role})</td>
                        <td className="py-2 px-2">{pc.type}</td>
                        <td className="py-2 px-2">{pc.description}</td>
                        <td className="py-2 px-2 font-bold tabular-nums">{formatINR(pc.amount)}</td>
                        <td className="py-2 px-2">{pc.approvalStatus}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
                <h3 className="text-sm font-bold text-slate-900 mb-3">Sales Invoice Generated Ledger</h3>
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 uppercase border-y">
                    <tr>
                      <th className="py-2 px-2">Doc No</th>
                      <th className="py-2 px-2">Type</th>
                      <th className="py-2 px-2">Client</th>
                      <th className="py-2 px-2">Net Value</th>
                      <th className="py-2 px-2">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data?.billingDocs.map((d) => (
                      <tr key={d.id}>
                        <td className="py-2 px-2 font-mono font-bold">{d.docNo}</td>
                        <td className="py-2 px-2">{d.docCategory}</td>
                        <td className="py-2 px-2">{d.client.name}</td>
                        <td className="py-2 px-2 font-semibold tabular-nums">{formatINR(d.netEffectiveValue)}</td>
                        <td className="py-2 px-2 font-bold text-amber-800 tabular-nums">{formatINR(d.balanceOutstanding)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
                <h3 className="text-sm font-bold text-slate-900 mb-3">Sales Invoice Received Ledger (Vendor Bills) & DCs</h3>
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 uppercase border-y">
                    <tr>
                      <th className="py-2 px-2">Bill / DC</th>
                      <th className="py-2 px-2">Party / Site</th>
                      <th className="py-2 px-2">Amount / Direction</th>
                      <th className="py-2 px-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data?.purchaseBills.map((pb) => (
                      <tr key={pb.id}>
                        <td className="py-2 px-2 font-mono font-bold">{pb.billNo}</td>
                        <td className="py-2 px-2">{pb.vendor.name}</td>
                        <td className="py-2 px-2 tabular-nums">{formatINR(pb.totalAmount)} ({pb.daysLeft}d)</td>
                        <td className="py-2 px-2">{pb.reconcileStatus}</td>
                      </tr>
                    ))}
                    {data?.deliveryChallans.map((dc) => (
                      <tr key={dc.id} className="bg-slate-50/60">
                        <td className="py-2 px-2 font-mono">{dc.dcNo}</td>
                        <td className="py-2 px-2">{dc.site?.name || "Office"}</td>
                        <td className="py-2 px-2">{dc.direction}</td>
                        <td className="py-2 px-2">{dc.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: RECEIVABLES & OUTSTANDING */}
        {tab === "receivables" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Client-Wise Outstanding</h3>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 uppercase border-y">
                  <tr>
                    <th className="py-2 px-2">Client</th>
                    <th className="py-2 px-2">Billed</th>
                    <th className="py-2 px-2">CN Minus</th>
                    <th className="py-2 px-2">Collected</th>
                    <th className="py-2 px-2">Retention</th>
                    <th className="py-2 px-2">Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data?.clientOutstanding.map((c) => (
                    <tr key={c.client.id}>
                      <td className="py-2 px-2 font-semibold">{c.client.name}</td>
                      <td className="py-2 px-2 tabular-nums">{formatINR(c.grossBilled)}</td>
                      <td className="py-2 px-2 text-rose-700 tabular-nums">{formatINR(c.cnDeducted)}</td>
                      <td className="py-2 px-2 text-emerald-700 tabular-nums">{formatINR(c.collected)}</td>
                      <td className="py-2 px-2 tabular-nums">{formatINR(c.retention)}</td>
                      <td className="py-2 px-2 font-bold text-amber-800 tabular-nums">{formatINR(c.outstanding)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Site-Wise Outstanding</h3>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 uppercase border-y">
                  <tr>
                    <th className="py-2 px-2">Site</th>
                    <th className="py-2 px-2">Billed</th>
                    <th className="py-2 px-2">Collected</th>
                    <th className="py-2 px-2">Retention</th>
                    <th className="py-2 px-2">Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data?.siteOutstanding.map((s) => (
                    <tr key={s.site.id}>
                      <td className="py-2 px-2 font-semibold">{s.site.name}</td>
                      <td className="py-2 px-2 tabular-nums">{formatINR(s.grossBilled)}</td>
                      <td className="py-2 px-2 text-emerald-700 tabular-nums">{formatINR(s.collected)}</td>
                      <td className="py-2 px-2 tabular-nums">{formatINR(s.retention)}</td>
                      <td className="py-2 px-2 font-bold text-amber-800 tabular-nums">{formatINR(s.outstanding)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: RETENTION & TAX RECORDS */}
        {tab === "taxes" && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Retention Amount, TDS (194C) & GST Record</h3>
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 uppercase border-y">
                <tr>
                  <th className="py-2 px-2">Invoice</th>
                  <th className="py-2 px-2">Client / Site</th>
                  <th className="py-2 px-2">Taxable</th>
                  <th className="py-2 px-2">GST</th>
                  <th className="py-2 px-2">TDS Deducted</th>
                  <th className="py-2 px-2">Retention Held</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data?.retentionRecords.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 px-2 font-mono font-bold">{r.docNo}</td>
                    <td className="py-2 px-2">{r.clientName}<div className="text-[10px] text-slate-500">{r.siteName}</div></td>
                    <td className="py-2 px-2 tabular-nums">{formatINR(r.taxableSubtotal)}</td>
                    <td className="py-2 px-2 tabular-nums">{formatINR(r.gstTotal)}</td>
                    <td className="py-2 px-2 tabular-nums">{formatINR(r.tdsDeducted)} ({r.tdsPercent}%)</td>
                    <td className="py-2 px-2 font-bold text-amber-800 tabular-nums">{formatINR(r.retentionHeld)} ({r.retentionPercent}%)</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 5: RECONCILE */}
        {tab === "reconcile" && (
          <div className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Multi-Company GSTIN Reconciliation</h3>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 uppercase border-y">
                  <tr>
                    <th className="py-2 px-2">Company</th>
                    <th className="py-2 px-2">GSTIN</th>
                    <th className="py-2 px-2">Sales Net</th>
                    <th className="py-2 px-2">Sales Collected</th>
                    <th className="py-2 px-2">Sales Outstanding</th>
                    <th className="py-2 px-2">Purchase Total</th>
                    <th className="py-2 px-2">Purchase Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data?.multiCompanyReconcile.map((mc) => (
                    <tr key={mc.company.id}>
                      <td className="py-2 px-2 font-bold">{mc.company.name}</td>
                      <td className="py-2 px-2 font-mono">{mc.company.gstin || "-"}</td>
                      <td className="py-2 px-2 tabular-nums">{formatINR(mc.salesTotal)}</td>
                      <td className="py-2 px-2 text-emerald-700 tabular-nums">{formatINR(mc.salesCollected)}</td>
                      <td className="py-2 px-2 text-amber-800 font-bold tabular-nums">{formatINR(mc.salesOutstanding)}</td>
                      <td className="py-2 px-2 tabular-nums">{formatINR(mc.purchaseTotal)}</td>
                      <td className="py-2 px-2 tabular-nums">{formatINR(mc.purchasePaid)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Operator Wages vs Advances Reconciliation</h3>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 uppercase border-y">
                  <tr>
                    <th className="py-2 px-2">Code</th>
                    <th className="py-2 px-2">Operator / Helper</th>
                    <th className="py-2 px-2">Total Shifts</th>
                    <th className="py-2 px-2">Earned Wage</th>
                    <th className="py-2 px-2">Advances Taken</th>
                    <th className="py-2 px-2">Net Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data?.workerReconcile.map((w) => (
                    <tr key={w.worker.id}>
                      <td className="py-2 px-2 font-mono">{w.worker.empCode}</td>
                      <td className="py-2 px-2 font-semibold">{w.worker.fullName}</td>
                      <td className="py-2 px-2 tabular-nums">{w.totalShifts}</td>
                      <td className="py-2 px-2 tabular-nums">{formatINR(w.earnedWage)}</td>
                      <td className="py-2 px-2 text-rose-700 tabular-nums">{formatINR(w.totalAdvances)}</td>
                      <td className={`py-2 px-2 font-bold tabular-nums ${w.netBalance >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                        {formatINR(w.netBalance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Pay & Share Modal */}
        {payModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-2xl space-y-3 text-xs">
              <h3 className="font-bold text-sm">Execute & Share Payment Details — {payModal.partyName}</h3>
              <div>Amount Approved: <strong>{formatINR(payModal.amount)}</strong></div>
              <select value={payMode} onChange={(e) => setPayMode(e.target.value)} className="w-full border rounded px-2.5 py-2">
                <option value="NEFT">NEFT / RTGS</option>
                <option value="UPI">UPI</option>
                <option value="CHEQUE">Cheque</option>
                <option value="CASH">Cash</option>
              </select>
              <input required placeholder="UTR / Transaction Ref No." value={payRef} onChange={(e) => setPayRef(e.target.value)} className="w-full border rounded px-2.5 py-2" />
              <div className="flex justify-end gap-2 pt-2">
                <button onClick={() => setPayModal(null)} className="px-3 py-1.5 rounded bg-slate-100">Cancel</button>
                <button
                  onClick={async () => {
                    const ok = await postFin(
                      { action: "SHARE_PAYMENT_DETAILS", id: payModal.id, paymentMode: payMode, paymentRef: payRef },
                      "Payment executed & details shared!"
                    );
                    if (ok) {
                      setPayModal(null);
                      setPayRef("");
                    }
                  }}
                  className="px-3 py-1.5 rounded bg-emerald-600 text-white font-bold"
                >
                  Confirm & Share Payment
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
