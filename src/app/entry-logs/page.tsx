"use client";

import React, { useEffect, useState, useCallback } from "react";
import { AppShell } from "@/components/AppShell";
import { WORK_TYPES, formatINR } from "@/lib/domain";
import {
  Camera,
  FileText,
  IndianRupee,
  Landmark,
  FileDiff,
  Wrench,
  Check,
  X,
  History,
  MapPin,
} from "lucide-react";

type EntryTab = "approvals" | "purchase-45" | "cash" | "cheque" | "wo-variation" | "repair-esc";

interface EntryLogsPayload {
  purchaseBills: Array<{
    id: string;
    billNo: string;
    billDate: string;
    dueDate: string;
    category: string;
    totalAmount: number;
    paidAmount: number;
    reconcileStatus: string;
    daysLeft: number;
    vendor: { name: string };
  }>;
  cashReceipts: Array<{
    id: string;
    receiptNo: string;
    date: string;
    amount: number;
    receivedBy?: string;
    reconciled: boolean;
    billingDocument: { docNo: string; client: { name: string } };
  }>;
  chequeReceipts: Array<{
    id: string;
    chequeNo: string;
    bankName: string;
    chequeDate: string;
    amount: number;
    claimStatus: string;
    reconciled: boolean;
    daysLeft: number;
    billingDocument: { docNo: string; client: { name: string } };
  }>;
  quotations: Array<{
    id: string;
    quoteNo: string;
    quoteDate: string;
    title: string;
    totalAmount: number;
    currentVersion: number;
    status: string;
    client: { name: string };
  }>;
  workOrders: Array<{
    id: string;
    woNo: string;
    woDate: string;
    title: string;
    contractValue: number;
    currentVersion: number;
    status: string;
    client: { name: string };
    site: { name: string };
  }>;
  variationSheets: Array<{
    id: string;
    variationNo: string;
    date: string;
    reason: string;
    netDeltaAmount: number;
    createdVersionNo: number;
    workOrder: { woNo: string };
  }>;
  escalations: Array<{
    id: string;
    type: string;
    date: string;
    challanRef?: string;
    description: string;
    escalatedAmount: number;
    status: string;
  }>;
  repairs: Array<{
    id: string;
    date: string;
    issueDescription: string;
    sparesCost: number;
    laborCharge: number;
    totalRepairCost: number;
    machine: { assetCode: string; name: string };
  }>;
  billingDocs: Array<{
    id: string;
    docNo: string;
    balanceOutstanding: number;
    client: { name: string };
  }>;
  clients: Array<{ id: string; name: string }>;
  sites: Array<{ id: string; name: string; clientId: string }>;
  machines: Array<{ id: string; assetCode: string; name: string }>;
  products: Array<{ id: string; name: string; avgCost: number }>;
}

interface OperatorInputItem {
  id: string;
  date: string;
  loginTime: string;
  logoutTime?: string;
  loginGpsLatLng?: string;
  loginAddress?: string;
  photoDataUrl?: string;
  workType: string;
  notes?: string;
  approvalStatus: string;
  approvedByName?: string;
  worker: { id: string; fullName: string };
  siteId: string;
}

export default function EntryLogsPage() {
  const [tab, setTab] = useState<EntryTab>("approvals");
  const [data, setData] = useState<EntryLogsPayload | null>(null);
  const [inputs, setInputs] = useState<OperatorInputItem[]>([]);
  const [workers, setWorkers] = useState<Array<{ id: string; fullName: string }>>([]);
  const [msg, setMsg] = useState("");
  const [versionModal, setVersionModal] = useState<{
    title: string;
    versions: Array<{ versionNo: number; changeNote?: string; editedByName: string; createdAt: string }>;
  } | null>(null);

  // Forms
  const [gpsForm, setGpsForm] = useState({
    workerId: "",
    siteId: "",
    date: new Date().toISOString().slice(0, 10),
    loginTime: "09:00",
    logoutTime: "18:00",
    loginGpsLatLng: "19.0652, 72.8685",
    loginAddress: "BKC Metro Site Gate 2",
    workType: "Core Cutting",
    photoDataUrl: "",
    notes: "",
  });

  const [cashForm, setCashForm] = useState({
    billingDocumentId: "",
    date: new Date().toISOString().slice(0, 10),
    amount: 10000,
    remarks: "",
  });

  const [chequeForm, setChequeForm] = useState({
    billingDocumentId: "",
    chequeNo: "",
    bankName: "HDFC Bank",
    chequeDate: new Date().toISOString().slice(0, 10),
    amount: 25000,
    remarks: "",
  });

  const [woForm, setWoForm] = useState({
    clientId: "",
    siteId: "",
    title: "",
    woDate: new Date().toISOString().slice(0, 10),
    itemDesc: "110mm RCC Core Cutting",
    qty: 100,
    rate: 850,
  });

  const [quoteForm, setQuoteForm] = useState({
    clientId: "",
    siteId: "",
    title: "",
    itemDesc: "Core Cutting / Hilti Anchoring Quote",
    qty: 100,
    rate: 850,
  });

  const [varForm, setVarForm] = useState({
    workOrderId: "",
    reason: "",
    itemDesc: "Additional Core Cutting / Drilling",
    qty: 20,
    rate: 1000,
  });

  const [repairForm, setRepairForm] = useState({
    machineId: "",
    productId: "",
    qty: 1,
    issueDescription: "",
    laborCharge: 500,
  });

  const load = useCallback(async () => {
    const [elRes, schRes] = await Promise.all([
      fetch("/api/entry-logs"),
      fetch("/api/schedule"),
    ]);
    if (elRes.ok) setData(await elRes.json());
    if (schRes.ok) {
      const sData = await schRes.json();
      setInputs(sData.operatorInputs || []);
      setWorkers(sData.workers || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function postEntryLog(payload: Record<string, unknown>, okMsg: string) {
    setMsg("");
    const res = await fetch("/api/entry-logs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const out = await res.json();
    if (!res.ok) {
      setMsg(out.error || "Failed");
      return;
    }
    setMsg(okMsg);
    await load();
  }

  async function postScheduleAction(payload: Record<string, unknown>, okMsg: string) {
    setMsg("");
    const res = await fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const out = await res.json();
    if (!res.ok) {
      setMsg(out.error || "Failed");
      return;
    }
    setMsg(okMsg);
    await load();
  }

  async function viewVersions(entityType: string, entityId: string, title: string) {
    const res = await fetch(`/api/billing?versions=${entityType}:${entityId}`);
    if (res.ok) {
      const json = await res.json();
      setVersionModal({ title, versions: json.versions || [] });
    }
  }

  return (
    <AppShell
      title="Entry Logs & Field Approvals"
      subtitle="GPS Photo Inputs, 45-Day Purchase Bills, Cash/Cheque Countdown & Reconcile, Work Orders & Variation Sheets"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5 bg-white p-2 rounded-xl border border-slate-200 shadow-sm">
          {[
            { id: "approvals", label: "Operator Inputs Approvals (GPS)", icon: Camera },
            { id: "purchase-45", label: "Sales Invoice Received (45d)", icon: FileText },
            { id: "cash", label: "Cash Received", icon: IndianRupee },
            { id: "cheque", label: "Cheque Received (Countdown)", icon: Landmark },
            { id: "wo-variation", label: "Work Order / Variation Sheet", icon: FileDiff },
            { id: "repair-esc", label: "Escalation & Repairing Log", icon: Wrench },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as EntryTab)}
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

        {/* TAB 1: OPERATOR GPS INPUT APPROVALS */}
        {tab === "approvals" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                Upload Operator GPS Camera Input
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await postScheduleAction(
                    { action: "SUBMIT_OPERATOR_INPUT", ...gpsForm },
                    "GPS photo login/logout submitted for Supervisor Approval!"
                  );
                }}
                className="space-y-2.5 text-xs"
              >
                <select required value={gpsForm.workerId} onChange={(e) => setGpsForm({ ...gpsForm, workerId: e.target.value })} className="w-full border rounded px-2.5 py-2">
                  <option value="">Select Operator...</option>
                  {workers.map((w) => (
                    <option key={w.id} value={w.id}>{w.fullName}</option>
                  ))}
                </select>
                <select required value={gpsForm.siteId} onChange={(e) => setGpsForm({ ...gpsForm, siteId: e.target.value })} className="w-full border rounded px-2.5 py-2">
                  <option value="">Select Site...</option>
                  {data?.sites.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <input type="date" value={gpsForm.date} onChange={(e) => setGpsForm({ ...gpsForm, date: e.target.value })} className="border rounded px-2 py-2" />
                  <input type="time" value={gpsForm.loginTime} onChange={(e) => setGpsForm({ ...gpsForm, loginTime: e.target.value })} className="border rounded px-2 py-2" />
                  <input type="time" value={gpsForm.logoutTime} onChange={(e) => setGpsForm({ ...gpsForm, logoutTime: e.target.value })} className="border rounded px-2 py-2" />
                </div>
                <select value={gpsForm.workType} onChange={(e) => setGpsForm({ ...gpsForm, workType: e.target.value })} className="w-full border rounded px-2.5 py-2">
                  {WORK_TYPES.map((w) => <option key={w} value={w}>{w}</option>)}
                </select>
                <input placeholder="GPS Lat,Lng" value={gpsForm.loginGpsLatLng} onChange={(e) => setGpsForm({ ...gpsForm, loginGpsLatLng: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <input placeholder="GPS Camera Address" value={gpsForm.loginAddress} onChange={(e) => setGpsForm({ ...gpsForm, loginAddress: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">GPS Camera Photo (optional file)</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => setGpsForm((f) => ({ ...f, photoDataUrl: String(reader.result || "") }));
                      reader.readAsDataURL(file);
                    }}
                    className="w-full text-[11px]"
                  />
                </div>
                <button type="submit" className="w-full bg-amber-500 text-slate-950 font-bold py-2 rounded-lg">
                  Submit GPS Input
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 space-y-3">
              {inputs.map((inp) => (
                <div key={inp.id} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">{inp.worker.fullName}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        inp.approvalStatus === "APPROVED" ? "bg-emerald-100 text-emerald-800" :
                        inp.approvalStatus === "REJECTED" ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-800"
                      }`}>
                        {inp.approvalStatus}
                      </span>
                    </div>
                    <div className="text-slate-600">
                      Date: <strong>{inp.date}</strong> • Login: <strong>{inp.loginTime}</strong> • Logout: <strong>{inp.logoutTime || "Active"}</strong> • {inp.workType}
                    </div>
                    <div className="text-slate-500 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-rose-500" />
                      {inp.loginAddress} ({inp.loginGpsLatLng})
                    </div>
                    {inp.notes && <div className="text-slate-500 italic">{inp.notes}</div>}
                    {inp.approvedByName && <div className="text-[11px] text-emerald-700">Approved by {inp.approvedByName} → Pushed to Today Entry</div>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {inp.photoDataUrl && (
                      <img src={inp.photoDataUrl} alt="GPS Proof" className="w-16 h-16 object-cover rounded-lg border" />
                    )}
                    {inp.approvalStatus === "PENDING" && (
                      <>
                        <button
                          onClick={() =>
                            postScheduleAction(
                              { action: "APPROVE_OPERATOR_INPUT", id: inp.id },
                              "Approved! Operator login/logout pushed to Today Entry & Work Done queue."
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" /> Approve & Push
                        </button>
                        <button
                          onClick={() =>
                            postScheduleAction(
                              { action: "REJECT_OPERATOR_INPUT", id: inp.id },
                              "Submission rejected."
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-rose-100 text-rose-700 font-bold"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2: SALES INVOICE RECEIVED (45 DAYS COUNTDOWN) */}
        {tab === "purchase-45" && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
            <h3 className="text-sm font-bold text-slate-900 mb-3">
              Sales Invoice Received (Vendor Bills — 45 Days Follow-Up Countdown)
            </h3>
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 uppercase border-y">
                <tr>
                  <th className="py-2 px-2">Bill No</th>
                  <th className="py-2 px-2">Vendor</th>
                  <th className="py-2 px-2">Category</th>
                  <th className="py-2 px-2">Bill Date</th>
                  <th className="py-2 px-2">45-Day Due Date</th>
                  <th className="py-2 px-2">Countdown</th>
                  <th className="py-2 px-2">Total (₹)</th>
                  <th className="py-2 px-2">Reconcile</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data?.purchaseBills.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2 px-2 font-mono font-semibold">{b.billNo}</td>
                    <td className="py-2 px-2">{b.vendor.name}</td>
                    <td className="py-2 px-2">{b.category}</td>
                    <td className="py-2 px-2">{b.billDate}</td>
                    <td className="py-2 px-2">{b.dueDate}</td>
                    <td className="py-2 px-2">
                      <span className={`px-2 py-0.5 rounded font-bold ${
                        b.daysLeft < 0 ? "bg-rose-600 text-white" :
                        b.daysLeft <= 10 ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-800"
                      }`}>
                        {b.daysLeft < 0 ? `${Math.abs(b.daysLeft)}d OVERDUE` : `${b.daysLeft} days left`}
                      </span>
                    </td>
                    <td className="py-2 px-2 font-bold tabular-nums">{formatINR(b.totalAmount)}</td>
                    <td className="py-2 px-2">{b.reconcileStatus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 3: CASH RECEIVED */}
        {tab === "cash" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Record Cash Received & Reconcile Invoice</h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await postEntryLog(
                    { action: "RECORD_CASH_RECEIPT", ...cashForm },
                    "Cash receipt logged & reconciled with invoice!"
                  );
                }}
                className="space-y-2.5 text-xs"
              >
                <select required value={cashForm.billingDocumentId} onChange={(e) => setCashForm({ ...cashForm, billingDocumentId: e.target.value })} className="w-full border rounded px-2.5 py-2">
                  <option value="">Select Invoice to Reconcile...</option>
                  {data?.billingDocs.map((d) => (
                    <option key={d.id} value={d.id}>{d.docNo} — {d.client.name} (Bal: {formatINR(d.balanceOutstanding)})</option>
                  ))}
                </select>
                <input type="date" value={cashForm.date} onChange={(e) => setCashForm({ ...cashForm, date: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <input type="number" required placeholder="Amount ₹" value={cashForm.amount} onChange={(e) => setCashForm({ ...cashForm, amount: Number(e.target.value) })} className="w-full border rounded px-2.5 py-2" />
                <input placeholder="Remarks" value={cashForm.remarks} onChange={(e) => setCashForm({ ...cashForm, remarks: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <button type="submit" className="w-full bg-emerald-600 text-white font-bold py-2 rounded-lg">
                  Receive & Reconcile Cash
                </button>
              </form>
            </div>
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Cash Receipt Registry</h3>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 uppercase border-y">
                  <tr>
                    <th className="py-2 px-2">Receipt No</th>
                    <th className="py-2 px-2">Date</th>
                    <th className="py-2 px-2">Invoice</th>
                    <th className="py-2 px-2">Client</th>
                    <th className="py-2 px-2">Amount</th>
                    <th className="py-2 px-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data?.cashReceipts.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 px-2 font-mono font-semibold">{r.receiptNo}</td>
                      <td className="py-2 px-2">{r.date}</td>
                      <td className="py-2 px-2 font-mono">{r.billingDocument.docNo}</td>
                      <td className="py-2 px-2">{r.billingDocument.client.name}</td>
                      <td className="py-2 px-2 font-bold text-emerald-700 tabular-nums">{formatINR(r.amount)}</td>
                      <td className="py-2 px-2"><span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">RECONCILED</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: CHEQUE RECEIVED */}
        {tab === "cheque" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Log Cheque Received</h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await postEntryLog(
                    { action: "RECORD_CHEQUE_RECEIPT", ...chequeForm },
                    "Cheque logged with maturity countdown!"
                  );
                }}
                className="space-y-2.5 text-xs"
              >
                <select required value={chequeForm.billingDocumentId} onChange={(e) => setChequeForm({ ...chequeForm, billingDocumentId: e.target.value })} className="w-full border rounded px-2.5 py-2">
                  <option value="">Select Client Invoice...</option>
                  {data?.billingDocs.map((d) => (
                    <option key={d.id} value={d.id}>{d.docNo} — {d.client.name} (Bal: {formatINR(d.balanceOutstanding)})</option>
                  ))}
                </select>
                <input required placeholder="Cheque No" value={chequeForm.chequeNo} onChange={(e) => setChequeForm({ ...chequeForm, chequeNo: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <input required placeholder="Bank Name" value={chequeForm.bankName} onChange={(e) => setChequeForm({ ...chequeForm, bankName: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <input type="date" value={chequeForm.chequeDate} onChange={(e) => setChequeForm({ ...chequeForm, chequeDate: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <input type="number" required placeholder="Amount ₹" value={chequeForm.amount} onChange={(e) => setChequeForm({ ...chequeForm, amount: Number(e.target.value) })} className="w-full border rounded px-2.5 py-2" />
                <button type="submit" className="w-full bg-amber-500 text-slate-950 font-bold py-2 rounded-lg">
                  Save Cheque Entry
                </button>
              </form>
            </div>
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Cheque Countdown & Claim Registry</h3>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 uppercase border-y">
                  <tr>
                    <th className="py-2 px-2">Cheque No</th>
                    <th className="py-2 px-2">Invoice / Client</th>
                    <th className="py-2 px-2">Cheque Date</th>
                    <th className="py-2 px-2">Countdown</th>
                    <th className="py-2 px-2">Amount</th>
                    <th className="py-2 px-2">Claim Status / Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data?.chequeReceipts.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2 px-2 font-mono font-semibold">{c.chequeNo}<div className="text-[10px] text-slate-500">{c.bankName}</div></td>
                      <td className="py-2 px-2">{c.billingDocument.docNo}<div className="text-[10px] text-slate-500">{c.billingDocument.client.name}</div></td>
                      <td className="py-2 px-2">{c.chequeDate}</td>
                      <td className="py-2 px-2">
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">
                          {c.daysLeft >= 0 ? `${c.daysLeft}d to date` : `${Math.abs(c.daysLeft)}d past`}
                        </span>
                      </td>
                      <td className="py-2 px-2 font-bold tabular-nums">{formatINR(c.amount)}</td>
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            c.claimStatus === "CLAIMED_CLEARED" ? "bg-emerald-100 text-emerald-800" :
                            c.claimStatus === "BOUNCED" ? "bg-rose-100 text-rose-800" : "bg-blue-100 text-blue-800"
                          }`}>
                            {c.claimStatus}
                          </span>
                          {c.claimStatus !== "CLAIMED_CLEARED" && (
                            <button
                              onClick={() =>
                                postEntryLog(
                                  { action: "UPDATE_CHEQUE_STATUS", id: c.id, claimStatus: "CLAIMED_CLEARED" },
                                  `Cheque ${c.chequeNo} marked Claimed & Cleared — Invoice Reconciled!`
                                )
                              }
                              className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold"
                            >
                              Claim & Reconcile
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

        {/* TAB 5: WORK ORDER & VARIATION SHEET */}
        {tab === "wo-variation" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                <h3 className="text-sm font-bold text-slate-900 mb-3">Create Work Order (v1)</h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await postEntryLog(
                      {
                        action: "CREATE_WORK_ORDER",
                        clientId: woForm.clientId,
                        siteId: woForm.siteId,
                        title: woForm.title,
                        woDate: woForm.woDate,
                        items: [{ description: woForm.itemDesc, unit: "NOS", qty: woForm.qty, rate: woForm.rate, amount: woForm.qty * woForm.rate }],
                      },
                      "Work Order created with Version Control (v1)!"
                    );
                  }}
                  className="grid grid-cols-2 gap-2 text-xs"
                >
                  <select required value={woForm.clientId} onChange={(e) => setWoForm({ ...woForm, clientId: e.target.value })} className="border rounded px-2 py-2">
                    <option value="">Client...</option>
                    {data?.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <select required value={woForm.siteId} onChange={(e) => setWoForm({ ...woForm, siteId: e.target.value })} className="border rounded px-2 py-2">
                    <option value="">Site...</option>
                    {data?.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <input required placeholder="Work Order Title" value={woForm.title} onChange={(e) => setWoForm({ ...woForm, title: e.target.value })} className="col-span-2 border rounded px-2 py-2" />
                  <input required placeholder="BOQ Item" value={woForm.itemDesc} onChange={(e) => setWoForm({ ...woForm, itemDesc: e.target.value })} className="col-span-2 border rounded px-2 py-2" />
                  <input type="number" placeholder="Qty" value={woForm.qty} onChange={(e) => setWoForm({ ...woForm, qty: Number(e.target.value) })} className="border rounded px-2 py-2" />
                  <input type="number" placeholder="Rate ₹" value={woForm.rate} onChange={(e) => setWoForm({ ...woForm, rate: Number(e.target.value) })} className="border rounded px-2 py-2" />
                  <button type="submit" className="col-span-2 bg-slate-900 text-white font-bold py-2 rounded-lg">
                    Issue Work Order
                  </button>
                </form>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                <h3 className="text-sm font-bold text-slate-900 mb-1">
                  Amend Work Order via Variation Sheet
                </h3>
                <p className="text-[11px] text-amber-800 mb-3">
                  Rule: A Variation Sheet requires an already-issued Work Order and automatically creates a new Work Order version.
                </p>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await postEntryLog(
                      {
                        action: "CREATE_VARIATION_SHEET",
                        workOrderId: varForm.workOrderId,
                        reason: varForm.reason,
                        items: [{ description: varForm.itemDesc, unit: "NOS", qty: varForm.qty, rate: varForm.rate, amount: varForm.qty * varForm.rate }],
                      },
                      "Variation Sheet saved & Work Order version incremented!"
                    );
                  }}
                  className="grid grid-cols-2 gap-2 text-xs"
                >
                  <select required value={varForm.workOrderId} onChange={(e) => setVarForm({ ...varForm, workOrderId: e.target.value })} className="col-span-2 border rounded px-2 py-2">
                    <option value="">Select Issued Work Order...</option>
                    {data?.workOrders.map((w) => (
                      <option key={w.id} value={w.id}>{w.woNo} (v{w.currentVersion}) — {w.site.name}</option>
                    ))}
                  </select>
                  <input required placeholder="Variation Reason" value={varForm.reason} onChange={(e) => setVarForm({ ...varForm, reason: e.target.value })} className="col-span-2 border rounded px-2 py-2" />
                  <input required placeholder="Extra Item Description" value={varForm.itemDesc} onChange={(e) => setVarForm({ ...varForm, itemDesc: e.target.value })} className="col-span-2 border rounded px-2 py-2" />
                  <input type="number" placeholder="Qty" value={varForm.qty} onChange={(e) => setVarForm({ ...varForm, qty: Number(e.target.value) })} className="border rounded px-2 py-2" />
                  <input type="number" placeholder="Rate ₹" value={varForm.rate} onChange={(e) => setVarForm({ ...varForm, rate: Number(e.target.value) })} className="border rounded px-2 py-2" />
                  <button type="submit" className="col-span-2 bg-amber-500 text-slate-950 font-bold py-2 rounded-lg">
                    Issue Variation Sheet & Amend WO
                  </button>
                </form>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Work Orders & Version Control</h3>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 uppercase border-y">
                  <tr>
                    <th className="py-2 px-2">WO No</th>
                    <th className="py-2 px-2">Version</th>
                    <th className="py-2 px-2">Client / Site</th>
                    <th className="py-2 px-2">Title</th>
                    <th className="py-2 px-2">Value</th>
                    <th className="py-2 px-2">Status</th>
                    <th className="py-2 px-2">History</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data?.workOrders.map((wo) => (
                    <tr key={wo.id}>
                      <td className="py-2 px-2 font-mono font-bold">{wo.woNo}</td>
                      <td className="py-2 px-2"><span className="px-2 py-0.5 rounded bg-slate-900 text-white font-bold">v{wo.currentVersion}</span></td>
                      <td className="py-2 px-2">{wo.client.name}<div className="text-[10px] text-slate-500">{wo.site.name}</div></td>
                      <td className="py-2 px-2">{wo.title}</td>
                      <td className="py-2 px-2 font-bold tabular-nums">{formatINR(wo.contractValue)}</td>
                      <td className="py-2 px-2">{wo.status}</td>
                      <td className="py-2 px-2">
                        <button onClick={() => viewVersions("WORK_ORDER", wo.id, wo.woNo)} className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 flex items-center gap-1 font-semibold">
                          <History className="w-3 h-3" /> Versions
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                <h3 className="text-sm font-bold text-slate-900 mb-3">Create Quotation (Versioned)</h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await postEntryLog(
                      {
                        action: "CREATE_QUOTATION",
                        clientId: quoteForm.clientId,
                        siteId: quoteForm.siteId || null,
                        title: quoteForm.title,
                        items: [
                          {
                            description: quoteForm.itemDesc,
                            unit: "NOS",
                            qty: quoteForm.qty,
                            rate: quoteForm.rate,
                            amount: quoteForm.qty * quoteForm.rate,
                          },
                        ],
                      },
                      "Quotation created with Version Control (v1)!"
                    );
                  }}
                  className="grid grid-cols-2 gap-2 text-xs"
                >
                  <select required value={quoteForm.clientId} onChange={(e) => setQuoteForm({ ...quoteForm, clientId: e.target.value })} className="border rounded px-2 py-2">
                    <option value="">Client...</option>
                    {data?.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <select value={quoteForm.siteId} onChange={(e) => setQuoteForm({ ...quoteForm, siteId: e.target.value })} className="border rounded px-2 py-2">
                    <option value="">Site (Optional)...</option>
                    {data?.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <input required placeholder="Quotation Title" value={quoteForm.title} onChange={(e) => setQuoteForm({ ...quoteForm, title: e.target.value })} className="col-span-2 border rounded px-2 py-2" />
                  <input required placeholder="Scope / Line Item" value={quoteForm.itemDesc} onChange={(e) => setQuoteForm({ ...quoteForm, itemDesc: e.target.value })} className="col-span-2 border rounded px-2 py-2" />
                  <input type="number" placeholder="Qty" value={quoteForm.qty} onChange={(e) => setQuoteForm({ ...quoteForm, qty: Number(e.target.value) })} className="border rounded px-2 py-2" />
                  <input type="number" placeholder="Rate ₹" value={quoteForm.rate} onChange={(e) => setQuoteForm({ ...quoteForm, rate: Number(e.target.value) })} className="border rounded px-2 py-2" />
                  <button type="submit" className="col-span-2 bg-slate-900 text-white font-bold py-2 rounded-lg">
                    Save Quotation (v1)
                  </button>
                </form>
              </div>
              <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
                <h3 className="text-sm font-bold text-slate-900 mb-3">Quotations & Version Control</h3>
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 uppercase border-y">
                    <tr>
                      <th className="py-2 px-2">Quote No</th>
                      <th className="py-2 px-2">Ver</th>
                      <th className="py-2 px-2">Client</th>
                      <th className="py-2 px-2">Title</th>
                      <th className="py-2 px-2">Value</th>
                      <th className="py-2 px-2">Status</th>
                      <th className="py-2 px-2">History</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data?.quotations.map((q) => (
                      <tr key={q.id}>
                        <td className="py-2 px-2 font-mono font-bold">{q.quoteNo}</td>
                        <td className="py-2 px-2"><span className="px-2 py-0.5 rounded bg-slate-900 text-white font-bold">v{q.currentVersion}</span></td>
                        <td className="py-2 px-2">{q.client.name}</td>
                        <td className="py-2 px-2">{q.title}</td>
                        <td className="py-2 px-2 font-bold tabular-nums">{formatINR(q.totalAmount)}</td>
                        <td className="py-2 px-2">{q.status}</td>
                        <td className="py-2 px-2">
                          <button onClick={() => viewVersions("QUOTATION", q.id, q.quoteNo)} className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 flex items-center gap-1 font-semibold">
                            <History className="w-3 h-3" /> Versions
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: REPAIRING UTILIZATION & ESCALATION LOG */}
        {tab === "repair-esc" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Log Repairing Utilization (Spares + Cost)</h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const prod = data?.products.find((p) => p.id === repairForm.productId);
                  const res = await fetch("/api/procurement", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      action: "CREATE_REPAIR",
                      machineId: repairForm.machineId,
                      issueDescription: repairForm.issueDescription,
                      laborCharge: repairForm.laborCharge,
                      spareParts: prod
                        ? [{ productId: prod.id, name: prod.name, qty: repairForm.qty, unitCost: prod.avgCost, amount: prod.avgCost * repairForm.qty }]
                        : [],
                    }),
                  });
                  if (res.ok) {
                    setMsg("Repairing utilization logged & spare parts deducted from stock!");
                    await load();
                  }
                }}
                className="space-y-2.5 text-xs"
              >
                <select required value={repairForm.machineId} onChange={(e) => setRepairForm({ ...repairForm, machineId: e.target.value })} className="w-full border rounded px-2.5 py-2">
                  <option value="">Select Machine...</option>
                  {data?.machines.map((m) => <option key={m.id} value={m.id}>{m.assetCode} - {m.name}</option>)}
                </select>
                <input required placeholder="Repair Issue Description" value={repairForm.issueDescription} onChange={(e) => setRepairForm({ ...repairForm, issueDescription: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <select value={repairForm.productId} onChange={(e) => setRepairForm({ ...repairForm, productId: e.target.value })} className="w-full border rounded px-2.5 py-2">
                  <option value="">Spare Part Used (Optional)...</option>
                  {data?.products.map((p) => <option key={p.id} value={p.id}>{p.name} ({formatINR(p.avgCost)})</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" placeholder="Spare Qty" value={repairForm.qty} onChange={(e) => setRepairForm({ ...repairForm, qty: Number(e.target.value) })} className="border rounded px-2.5 py-2" />
                  <input type="number" placeholder="Labor Charge ₹" value={repairForm.laborCharge} onChange={(e) => setRepairForm({ ...repairForm, laborCharge: Number(e.target.value) })} className="border rounded px-2.5 py-2" />
                </div>
                <button type="submit" className="w-full bg-amber-500 text-slate-950 font-bold py-2 rounded-lg">
                  Log Repair Utilization
                </button>
              </form>
            </div>
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Repairing Utilization & Escalation History</h3>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 uppercase border-y">
                  <tr>
                    <th className="py-2 px-2">Date</th>
                    <th className="py-2 px-2">Machine</th>
                    <th className="py-2 px-2">Issue</th>
                    <th className="py-2 px-2">Spares</th>
                    <th className="py-2 px-2">Labor</th>
                    <th className="py-2 px-2">Total Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data?.repairs.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 px-2">{r.date}</td>
                      <td className="py-2 px-2 font-semibold">{r.machine.assetCode} - {r.machine.name}</td>
                      <td className="py-2 px-2">{r.issueDescription}</td>
                      <td className="py-2 px-2 tabular-nums">{formatINR(r.sparesCost)}</td>
                      <td className="py-2 px-2 tabular-nums">{formatINR(r.laborCharge)}</td>
                      <td className="py-2 px-2 font-bold text-rose-700 tabular-nums">{formatINR(r.totalRepairCost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Version History Modal */}
        {versionModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl max-w-lg w-full p-5 shadow-2xl space-y-3">
              <div className="flex items-center justify-between border-b pb-2">
                <h3 className="font-bold text-sm text-slate-900">Version History — {versionModal.title}</h3>
                <button onClick={() => setVersionModal(null)} className="text-xs px-2 py-1 bg-slate-100 rounded">Close</button>
              </div>
              <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
                {versionModal.versions.map((v) => (
                  <div key={v.versionNo} className="p-2.5 rounded-lg border bg-slate-50">
                    <div className="flex justify-between font-bold">
                      <span>Version v{v.versionNo}</span>
                      <span className="text-slate-500">{v.editedByName}</span>
                    </div>
                    <div className="text-slate-700 mt-1">{v.changeNote}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{new Date(v.createdAt).toLocaleString()}</div>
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
