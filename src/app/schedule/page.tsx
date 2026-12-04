"use client";

import React, { useEffect, useState, useCallback } from "react";
import { AppShell } from "@/components/AppShell";
import {
  WORK_TYPES,
  WORK_STATUSES,
  LOGISTICS_STATUSES,
  WORK_FORMAT_TEMPLATES,
  computeShiftFactor,
  formatINR,
} from "@/lib/domain";
import {
  Calendar,
  Clock,
  CheckSquare,
  FileCheck2,
  Grid3X3,
  Wallet,
  Plus,
  Trash2,
  MessageSquareShare,
  Users,
} from "lucide-react";

type ScheduleTab =
  | "today"
  | "yesterday"
  | "work-done"
  | "work-summary"
  | "monthly-matrix"
  | "advances";

interface Worker {
  id: string;
  empCode: string;
  fullName: string;
  roleType: string;
  baseShiftWage: number;
}
interface Site {
  id: string;
  name: string;
  code: string;
  client: { name: string };
}
interface WorkOrder {
  id: string;
  woNo: string;
  title: string;
  siteId: string;
}
interface Machine {
  id: string;
  assetCode: string;
  name: string;
}
interface ScheduleEntry {
  id: string;
  date: string;
  workerId: string;
  siteId: string;
  workOrderId?: string | null;
  shiftSlot: string;
  attendance: string;
  startTime: string;
  endTime: string;
  shiftFactor: number;
  typeOfWork: string;
  workFormatJson: string;
  additionalCost: number;
  workStatus: string;
  logisticsStatus: string;
  challanJmrRef?: string | null;
  remarks?: string | null;
  worker: Worker;
  site: Site;
  workOrder?: WorkOrder | null;
}
interface WorkDoneItem {
  id: string;
  date: string;
  siteId: string;
  workOrderId?: string | null;
  operatorId: string;
  pairedHelperIdsJson: string;
  typeOfWork: string;
  workDetailsJson: string;
  quantityDone: number;
  unit: string;
  rateApplied: number;
  computedRevenue: number;
  challanJmrNo?: string | null;
  remarks?: string | null;
  savedByName?: string | null;
  operator: Worker;
  site: Site;
}

interface SchedulePayload {
  date: string;
  yesterdayDate: string;
  month: string;
  workers: Worker[];
  sites: Site[];
  workOrders: WorkOrder[];
  machines: Machine[];
  todayEntries: ScheduleEntry[];
  yesterdayEntries: ScheduleEntry[];
  pendingWorkDone: WorkDoneItem[];
  workDoneSummary: WorkDoneItem[];
  monthlyMatrix: Array<{
    worker: Worker;
    days: Record<number, { code: string; shifts: number; entries: ScheduleEntry[] }>;
    totalShifts: number;
    pCount: number;
    otCount: number;
    aCount: number;
    estWage: number;
  }>;
  advancesMatrix: Array<{
    worker: Worker;
    days: Record<number, number>;
    totalAdvance: number;
  }>;
}

export default function SchedulePage() {
  const [tab, setTab] = useState<ScheduleTab>("today");
  const [data, setData] = useState<SchedulePayload | null>(null);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [msg, setMsg] = useState("");

  // Today Entry Add/Edit Modal/Form
  const [entryForm, setEntryForm] = useState({
    id: "",
    date: new Date().toISOString().slice(0, 10),
    workerId: "",
    siteId: "",
    workOrderId: "",
    shiftSlot: "SHIFT_1",
    attendance: "PRESENT",
    startTime: "09:00",
    endTime: "18:00",
    typeOfWork: "Core Cutting",
    workFormat: {} as Record<string, string>,
    additionalCost: 0,
    workStatus: "WORK_STARTED",
    logisticsStatus: "SEND_TO_SITE",
    challanJmrRef: "",
    remarks: "",
  });

  // Work Done form state per pending item
  const [wdDrafts, setWdDrafts] = useState<
    Record<
      string,
      {
        pairedHelperIds: string[];
        quantityDone: number;
        unit: string;
        rateApplied: number;
        machineId: string;
        challanJmrNo: string;
        remarks: string;
        details: Record<string, string>;
      }
    >
  >({});

  // Advance form
  const [advForm, setAdvForm] = useState({
    workerId: "",
    siteId: "",
    date: new Date().toISOString().slice(0, 10),
    amount: 2000,
    paymentMode: "UPI",
    reason: "Site expense / advance",
  });

  // Matrix cell detail popup
  const [selectedCell, setSelectedCell] = useState<{
    workerName: string;
    day: number;
    entries: ScheduleEntry[];
  } | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/schedule?date=${date}&month=${month}`);
    if (res.ok) {
      const json: SchedulePayload = await res.json();
      setData(json);
      // Init drafts for pending work done
      setWdDrafts((prev) => {
        const next = { ...prev };
        for (const item of json.pendingWorkDone) {
          if (!next[item.id]) {
            next[item.id] = {
              pairedHelperIds: JSON.parse(item.pairedHelperIdsJson || "[]"),
              quantityDone: item.quantityDone || 10,
              unit: item.unit || "NOS",
              rateApplied: item.rateApplied || 850,
              machineId: "",
              challanJmrNo: item.challanJmrNo || "",
              remarks: item.remarks || "",
              details: JSON.parse(item.workDetailsJson || "{}"),
            };
          }
        }
        return next;
      });
    }
  }, [date, month]);

  useEffect(() => {
    load();
  }, [load]);

  const operators = (data?.workers || []).filter((w) => w.roleType !== "HELPER");
  const helpers = (data?.workers || []).filter((w) => w.roleType === "HELPER");
  const computedFactor = computeShiftFactor(
    entryForm.startTime,
    entryForm.endTime,
    entryForm.attendance
  );

  async function postAction(payload: Record<string, unknown>, successText: string) {
    setMsg("");
    const res = await fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const out = await res.json();
    if (!res.ok) {
      setMsg(out.error || "Operation failed");
      return false;
    }
    setMsg(successText);
    await load();
    return true;
  }

  function copyWhatsAppSchedule() {
    if (!data) return;
    const lines = [
      `*CEOS — Chanarma Enterprises Daily Schedule (${data.date})*`,
      ...data.todayEntries.map(
        (e, i) =>
          `${i + 1}. *${e.worker.fullName}* | ${e.site.name} | ${e.typeOfWork} | ${e.startTime}-${e.endTime} (${e.shiftFactor}x) | ${e.workStatus} | Logistics: ${e.logisticsStatus}`
      ),
    ];
    navigator.clipboard.writeText(lines.join("\n"));
    setMsg("Copied WhatsApp Operator Schedule summary to clipboard!");
  }

  const days31 = Array.from({ length: 31 }, (_, i) => i + 1);

  return (
    <AppShell
      title="Site / Operator Schedule & Work Done"
      subtitle="Today Entry (1x/1.5x/2x), Yesterday Multi-Site OT, Helper-Paired Work Done, Monthly Matrix & Advances"
    >
      <div className="space-y-4">
        {/* Sub-navigation tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-2.5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "today", label: "Today Entry", icon: Calendar },
              { id: "yesterday", label: "Yesterday OT / Other Site", icon: Clock },
              {
                id: "work-done",
                label: `Daily Work Done (${data?.pendingWorkDone.length || 0})`,
                icon: CheckSquare,
              },
              { id: "work-summary", label: "Work Done Summary (Date)", icon: FileCheck2 },
              { id: "monthly-matrix", label: "Monthly Schedule Matrix", icon: Grid3X3 },
              { id: "advances", label: "Advances Matrix", icon: Wallet },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id as ScheduleTab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
                    tab === t.id
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <input
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setEntryForm((f) => ({ ...f, date: e.target.value }));
              }}
              className="border border-slate-200 rounded-lg px-2 py-1.5"
            />
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="border border-slate-200 rounded-lg px-2 py-1.5"
            />
            <button
              onClick={copyWhatsAppSchedule}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold flex items-center gap-1 hover:bg-emerald-500"
            >
              <MessageSquareShare className="w-3.5 h-3.5" /> WhatsApp
            </button>
          </div>
        </div>

        {msg && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900">
            {msg}
          </div>
        )}

        {/* TAB 1: TODAY ENTRY */}
        {(tab === "today" || tab === "yesterday") && (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
                <Plus className="w-4 h-4 text-amber-500" />
                {tab === "yesterday"
                  ? `Add / Edit Multi-Site or OT Entry (${data?.yesterdayDate})`
                  : `Add / Update Today Site Entry (${date}) — Auto Shift Multiplier: ${computedFactor}x`}
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const targetDate = tab === "yesterday" ? data?.yesterdayDate || date : date;
                  const ok = await postAction(
                    {
                      action: "UPSERT_SCHEDULE_ENTRY",
                      ...entryForm,
                      date: targetDate,
                      shiftSlot: tab === "yesterday" ? entryForm.shiftSlot || "SHIFT_2" : entryForm.shiftSlot,
                    },
                    "Schedule entry saved & queued for Daily Work Done!"
                  );
                  if (ok) {
                    setEntryForm({
                      ...entryForm,
                      id: "",
                      challanJmrRef: "",
                      remarks: "",
                      additionalCost: 0,
                      workFormat: {},
                    });
                  }
                }}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs"
              >
                <select
                  required
                  value={entryForm.workerId}
                  onChange={(e) => setEntryForm({ ...entryForm, workerId: e.target.value })}
                  className="border border-slate-200 rounded px-2.5 py-2"
                >
                  <option value="">Operator / Helper...</option>
                  {data?.workers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.fullName} ({w.roleType})
                    </option>
                  ))}
                </select>

                <select
                  required
                  value={entryForm.siteId}
                  onChange={(e) => setEntryForm({ ...entryForm, siteId: e.target.value })}
                  className="border border-slate-200 rounded px-2.5 py-2"
                >
                  <option value="">Site / Client...</option>
                  {data?.sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>

                <select
                  value={entryForm.workOrderId}
                  onChange={(e) => setEntryForm({ ...entryForm, workOrderId: e.target.value })}
                  className="border border-slate-200 rounded px-2.5 py-2"
                >
                  <option value="">Work Order (Optional)</option>
                  {data?.workOrders.map((wo) => (
                    <option key={wo.id} value={wo.id}>
                      {wo.woNo}
                    </option>
                  ))}
                </select>

                <select
                  value={entryForm.attendance}
                  onChange={(e) => setEntryForm({ ...entryForm, attendance: e.target.value })}
                  className="border border-slate-200 rounded px-2.5 py-2"
                >
                  <option value="PRESENT">Present</option>
                  <option value="HALF_DAY">Half Day (0.5x)</option>
                  <option value="ABSENT">Absent (0x)</option>
                </select>

                <div className="flex items-center gap-1">
                  <input
                    type="time"
                    value={entryForm.startTime}
                    onChange={(e) => setEntryForm({ ...entryForm, startTime: e.target.value })}
                    className="w-1/2 border border-slate-200 rounded px-1.5 py-2"
                  />
                  <input
                    type="time"
                    value={entryForm.endTime}
                    onChange={(e) => setEntryForm({ ...entryForm, endTime: e.target.value })}
                    className="w-1/2 border border-slate-200 rounded px-1.5 py-2"
                  />
                </div>

                <select
                  value={entryForm.typeOfWork}
                  onChange={(e) =>
                    setEntryForm({ ...entryForm, typeOfWork: e.target.value, workFormat: {} })
                  }
                  className="border border-slate-200 rounded px-2.5 py-2"
                >
                  {WORK_TYPES.map((wt) => (
                    <option key={wt} value={wt}>
                      {wt}
                    </option>
                  ))}
                </select>

                <select
                  value={entryForm.workStatus}
                  onChange={(e) => setEntryForm({ ...entryForm, workStatus: e.target.value })}
                  className="border border-slate-200 rounded px-2.5 py-2"
                >
                  {WORK_STATUSES.map((ws) => (
                    <option key={ws} value={ws}>
                      {ws}
                    </option>
                  ))}
                </select>

                <select
                  value={entryForm.logisticsStatus}
                  onChange={(e) => setEntryForm({ ...entryForm, logisticsStatus: e.target.value })}
                  className="border border-slate-200 rounded px-2.5 py-2"
                >
                  {LOGISTICS_STATUSES.map((ls) => (
                    <option key={ls} value={ls}>
                      {ls}
                    </option>
                  ))}
                </select>

                <input
                  type="number"
                  placeholder="Additional Cost ₹"
                  value={entryForm.additionalCost}
                  onChange={(e) =>
                    setEntryForm({ ...entryForm, additionalCost: Number(e.target.value) })
                  }
                  className="border border-slate-200 rounded px-2.5 py-2"
                />

                <input
                  placeholder="Challan / JMR No."
                  value={entryForm.challanJmrRef}
                  onChange={(e) => setEntryForm({ ...entryForm, challanJmrRef: e.target.value })}
                  className="border border-slate-200 rounded px-2.5 py-2"
                />

                <input
                  placeholder="Remarks / Comments"
                  value={entryForm.remarks}
                  onChange={(e) => setEntryForm({ ...entryForm, remarks: e.target.value })}
                  className="border border-slate-200 rounded px-2.5 py-2"
                />

                <button
                  type="submit"
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg px-3 py-2"
                >
                  {entryForm.id ? "Update Entry" : `Save (${computedFactor}x)`}
                </button>

                {/* Dynamic Work Type Format Fields */}
                <div className="sm:col-span-2 lg:col-span-6 bg-slate-50 border border-slate-200 rounded-lg p-2.5 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-600">
                    {entryForm.typeOfWork} Format:
                  </span>
                  {(WORK_FORMAT_TEMPLATES[entryForm.typeOfWork] || []).map((field) => (
                    <input
                      key={field}
                      placeholder={field}
                      value={entryForm.workFormat[field] || ""}
                      onChange={(e) =>
                        setEntryForm({
                          ...entryForm,
                          workFormat: { ...entryForm.workFormat, [field]: e.target.value },
                        })
                      }
                      className="border border-slate-200 bg-white rounded px-2 py-1 text-xs w-40"
                    />
                  ))}
                </div>
              </form>
            </div>

            {/* Table */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-slate-900">
                  {tab === "yesterday"
                    ? `Yesterday OT / Other Site Entries (${data?.yesterdayDate})`
                    : `Today Entry Register (${date})`}
                </h3>
                <span className="text-[11px] text-slate-500">
                  Shift Rule: 09:00–18:00 = 1.0x | Till 21:00 = 1.5x | Till 00:00 = 2.0x
                </span>
              </div>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 uppercase border-y">
                  <tr>
                    <th className="py-2 px-2">SN</th>
                    <th className="py-2 px-2">Operator Name</th>
                    <th className="py-2 px-2">Attendance</th>
                    <th className="py-2 px-2">Start - End</th>
                    <th className="py-2 px-2">Work Order / Site</th>
                    <th className="py-2 px-2">Type of Work</th>
                    <th className="py-2 px-2">Addl Cost</th>
                    <th className="py-2 px-2">Status</th>
                    <th className="py-2 px-2">Logistics</th>
                    <th className="py-2 px-2">Challan/JMR</th>
                    <th className="py-2 px-2">Remarks</th>
                    <th className="py-2 px-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(tab === "yesterday" ? data?.yesterdayEntries : data?.todayEntries)?.map(
                    (row, idx) => (
                      <tr key={row.id} className="hover:bg-slate-50">
                        <td className="py-2 px-2">{idx + 1}</td>
                        <td className="py-2 px-2 font-semibold text-slate-900">
                          {row.worker.fullName}
                          <div className="text-[10px] text-slate-400">{row.shiftSlot}</div>
                        </td>
                        <td className="py-2 px-2">{row.attendance}</td>
                        <td className="py-2 px-2 tabular-nums">
                          {row.startTime} - {row.endTime}
                          <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">
                            {row.shiftFactor}x
                          </span>
                        </td>
                        <td className="py-2 px-2">
                          <div className="font-medium">{row.site.name}</div>
                          <div className="text-[10px] text-slate-500">{row.workOrder?.woNo || "-"}</div>
                        </td>
                        <td className="py-2 px-2">{row.typeOfWork}</td>
                        <td className="py-2 px-2 tabular-nums">{formatINR(row.additionalCost)}</td>
                        <td className="py-2 px-2">
                          <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-semibold">
                            {row.workStatus}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-[11px]">{row.logisticsStatus}</td>
                        <td className="py-2 px-2 font-mono">{row.challanJmrRef || "-"}</td>
                        <td className="py-2 px-2 max-w-[160px] truncate">{row.remarks || "-"}</td>
                        <td className="py-2 px-2">
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() =>
                                setEntryForm({
                                  id: row.id,
                                  date: row.date,
                                  workerId: row.workerId,
                                  siteId: row.siteId,
                                  workOrderId: row.workOrderId || "",
                                  shiftSlot: row.shiftSlot,
                                  attendance: row.attendance,
                                  startTime: row.startTime,
                                  endTime: row.endTime,
                                  typeOfWork: row.typeOfWork,
                                  workFormat: JSON.parse(row.workFormatJson || "{}"),
                                  additionalCost: row.additionalCost,
                                  workStatus: row.workStatus,
                                  logisticsStatus: row.logisticsStatus,
                                  challanJmrRef: row.challanJmrRef || "",
                                  remarks: row.remarks || "",
                                })
                              }
                              className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold"
                            >
                              Re-edit
                            </button>
                            <button
                              onClick={() =>
                                setEntryForm({
                                  ...entryForm,
                                  id: "",
                                  workerId: row.workerId,
                                  shiftSlot: "SHIFT_2",
                                  startTime: "14:30",
                                  endTime: "21:00",
                                })
                              }
                              className="px-2 py-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-semibold"
                            >
                              +Site 2
                            </button>
                            <button
                              onClick={() =>
                                postAction(
                                  { action: "DELETE_SCHEDULE_ENTRY", id: row.id },
                                  "Removed schedule row"
                                )
                              }
                              className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: DAILY WORK DONE (PENDING QUEUE -> VANISHES ON SAVE) */}
        {tab === "work-done" && (
          <div className="space-y-4">
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-900">
              <strong>Workflow Rule:</strong> Each site allocation from Today Entry appears here. Pair <strong>1 or more Helpers</strong> with the Operator and record work-done quantities. On <strong>Save</strong>, the row vanishes from this pending queue and transfers to <strong>Work Done Summary (Date)</strong>.
            </div>

            {(data?.pendingWorkDone || []).map((item) => {
              const draft = wdDrafts[item.id] || {
                pairedHelperIds: [],
                quantityDone: 0,
                unit: "NOS",
                rateApplied: 850,
                machineId: "",
                challanJmrNo: "",
                remarks: "",
                details: {},
              };
              return (
                <div
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                    <div>
                      <span className="font-bold text-sm text-slate-900">
                        {item.operator.fullName}
                      </span>{" "}
                      <span className="text-xs text-slate-500">
                        @ {item.site.name} • {item.date} • {item.typeOfWork}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-xs font-bold">
                      Est. Revenue: {formatINR(draft.quantityDone * draft.rateApplied)}
                    </span>
                  </div>

                  {/* Helper Pairing (1 or more helpers) */}
                  <div className="text-xs">
                    <label className="font-semibold text-slate-700 flex items-center gap-1.5 mb-1.5">
                      <Users className="w-3.5 h-3.5 text-blue-600" />
                      Pair Helpers on Site (Select 1 or more):
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {helpers.map((h) => {
                        const checked = draft.pairedHelperIds.includes(h.id);
                        return (
                          <label
                            key={h.id}
                            className={`px-2.5 py-1 rounded-lg border cursor-pointer flex items-center gap-1.5 ${
                              checked
                                ? "bg-blue-600 text-white border-blue-600"
                                : "bg-slate-50 text-slate-700 border-slate-200"
                            }`}
                          >
                            <input
                              type="checkbox"
                              className="hidden"
                              checked={checked}
                              onChange={(e) => {
                                const nextIds = e.target.checked
                                  ? [...draft.pairedHelperIds, h.id]
                                  : draft.pairedHelperIds.filter((id) => id !== h.id);
                                setWdDrafts({
                                  ...wdDrafts,
                                  [item.id]: { ...draft, pairedHelperIds: nextIds },
                                });
                              }}
                            />
                            <span>{h.fullName}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-xs">
                    <div>
                      <label className="text-[11px] text-slate-500">Quantity Done</label>
                      <input
                        type="number"
                        step="0.5"
                        value={draft.quantityDone}
                        onChange={(e) =>
                          setWdDrafts({
                            ...wdDrafts,
                            [item.id]: { ...draft, quantityDone: Number(e.target.value) },
                          })
                        }
                        className="w-full border rounded px-2 py-1.5"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500">Unit</label>
                      <select
                        value={draft.unit}
                        onChange={(e) =>
                          setWdDrafts({
                            ...wdDrafts,
                            [item.id]: { ...draft, unit: e.target.value },
                          })
                        }
                        className="w-full border rounded px-2 py-1.5"
                      >
                        <option value="NOS">NOS</option>
                        <option value="HRS">HRS</option>
                        <option value="SQM">SQM</option>
                        <option value="RMT">RMT</option>
                        <option value="CUM">CUM</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500">Site Rate (₹)</label>
                      <input
                        type="number"
                        value={draft.rateApplied}
                        onChange={(e) =>
                          setWdDrafts({
                            ...wdDrafts,
                            [item.id]: { ...draft, rateApplied: Number(e.target.value) },
                          })
                        }
                        className="w-full border rounded px-2 py-1.5"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500">Machine Used</label>
                      <select
                        value={draft.machineId}
                        onChange={(e) =>
                          setWdDrafts({
                            ...wdDrafts,
                            [item.id]: { ...draft, machineId: e.target.value },
                          })
                        }
                        className="w-full border rounded px-2 py-1.5"
                      >
                        <option value="">Select Machine</option>
                        {data?.machines.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.assetCode} - {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500">Challan / JMR No.</label>
                      <input
                        value={draft.challanJmrNo}
                        onChange={(e) =>
                          setWdDrafts({
                            ...wdDrafts,
                            [item.id]: { ...draft, challanJmrNo: e.target.value },
                          })
                        }
                        className="w-full border rounded px-2 py-1.5"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        onClick={() =>
                          postAction(
                            {
                              action: "SAVE_DAILY_WORK_DONE",
                              id: item.id,
                              typeOfWork: item.typeOfWork,
                              pairedHelperIds: draft.pairedHelperIds,
                              quantityDone: draft.quantityDone,
                              unit: draft.unit,
                              rateApplied: draft.rateApplied,
                              machineId: draft.machineId,
                              challanJmrNo: draft.challanJmrNo,
                              remarks: draft.remarks,
                              workDetails: draft.details,
                            },
                            "Work Done saved & transferred to Work Done Summary by Date!"
                          )
                        }
                        className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2 px-3 rounded-lg"
                      >
                        Save & Transfer
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {(data?.pendingWorkDone.length || 0) === 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                All Daily Work Done entries have been saved and transferred to the Date Summary!
              </div>
            )}
          </div>
        )}

        {/* TAB 4: WORK DONE SUMMARY BY DATE */}
        {tab === "work-summary" && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
            <h3 className="text-sm font-bold text-slate-900 mb-3">
              Work Done Summary (Transferred & Saved by Date)
            </h3>
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 uppercase border-y">
                <tr>
                  <th className="py-2 px-2">Date</th>
                  <th className="py-2 px-2">Site</th>
                  <th className="py-2 px-2">Operator & Paired Helpers</th>
                  <th className="py-2 px-2">Work Type</th>
                  <th className="py-2 px-2">Qty Done</th>
                  <th className="py-2 px-2">Rate</th>
                  <th className="py-2 px-2">Revenue</th>
                  <th className="py-2 px-2">JMR / Saved By</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data?.workDoneSummary.map((w) => {
                  const helperIds: string[] = JSON.parse(w.pairedHelperIdsJson || "[]");
                  const helperNames = helperIds
                    .map((hid) => data.workers.find((x) => x.id === hid)?.fullName)
                    .filter(Boolean);
                  return (
                    <tr key={w.id} className="hover:bg-slate-50">
                      <td className="py-2 px-2 font-mono">{w.date}</td>
                      <td className="py-2 px-2 font-medium">{w.site.name}</td>
                      <td className="py-2 px-2">
                        <div className="font-semibold">{w.operator.fullName}</div>
                        {helperNames.length > 0 && (
                          <div className="text-[10px] text-blue-700">
                            Helpers: {helperNames.join(", ")}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-2">{w.typeOfWork}</td>
                      <td className="py-2 px-2 font-bold tabular-nums">
                        {w.quantityDone} {w.unit}
                      </td>
                      <td className="py-2 px-2 tabular-nums">{formatINR(w.rateApplied)}</td>
                      <td className="py-2 px-2 font-bold text-emerald-700 tabular-nums">
                        {formatINR(w.computedRevenue)}
                      </td>
                      <td className="py-2 px-2 text-[11px]">
                        {w.challanJmrNo || "-"} • {w.savedByName || "Staff"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 5: MONTHLY SCHEDULE MATRIX (1-31 DAYS + EST WAGE) */}
        {tab === "monthly-matrix" && (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Monthly Schedule Matrix & Salary Statement ({month})
                </h3>
                <span className="text-[11px] text-slate-500">
                  Click any day cell to inspect shift & work done on that date
                </span>
              </div>
              <table className="w-full text-[11px] text-center border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="py-2 px-2 text-left">SN</th>
                    <th className="py-2 px-2 text-left min-w-[140px]">Operator / Helper</th>
                    {days31.map((d) => (
                      <th key={d} className="py-2 px-1 border-l border-slate-700 min-w-[26px]">
                        {d}
                      </th>
                    ))}
                    <th className="py-2 px-2 border-l border-slate-700 bg-amber-600">Shifts</th>
                    <th className="py-2 px-1.5 border-l border-slate-700">P</th>
                    <th className="py-2 px-1.5 border-l border-slate-700">OT</th>
                    <th className="py-2 px-1.5 border-l border-slate-700">A</th>
                    <th className="py-2 px-2 border-l border-slate-700 bg-emerald-700">
                      Est. Wage (₹)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data?.monthlyMatrix.map((row, idx) => (
                    <tr key={row.worker.id} className="hover:bg-slate-50">
                      <td className="py-2 px-2 text-left">{idx + 1}</td>
                      <td className="py-2 px-2 text-left font-semibold text-slate-900">
                        {row.worker.fullName}
                        <div className="text-[10px] text-slate-400">
                          ₹{row.worker.baseShiftWage}/shift
                        </div>
                      </td>
                      {days31.map((d) => {
                        const cell = row.days[d];
                        const code = cell?.code || "";
                        return (
                          <td
                            key={d}
                            onClick={() =>
                              cell &&
                              setSelectedCell({
                                workerName: row.worker.fullName,
                                day: d,
                                entries: cell.entries,
                              })
                            }
                            className={`py-1.5 px-1 border-l border-slate-100 font-bold cursor-pointer ${
                              code === "OT"
                                ? "bg-amber-100 text-amber-900"
                                : code === "P"
                                ? "bg-emerald-50 text-emerald-800"
                                : code === "H"
                                ? "bg-blue-50 text-blue-700"
                                : code === "A"
                                ? "bg-rose-100 text-rose-700"
                                : "text-slate-300"
                            }`}
                          >
                            {code || "-"}
                          </td>
                        );
                      })}
                      <td className="py-2 px-2 font-bold bg-amber-50 tabular-nums">
                        {row.totalShifts}
                      </td>
                      <td className="py-2 px-1.5 tabular-nums">{row.pCount}</td>
                      <td className="py-2 px-1.5 tabular-nums">{row.otCount}</td>
                      <td className="py-2 px-1.5 tabular-nums">{row.aCount}</td>
                      <td className="py-2 px-2 font-bold text-emerald-800 bg-emerald-50 tabular-nums">
                        {formatINR(row.estWage)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selectedCell && (
              <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 text-xs">
                <div className="flex items-center justify-between mb-2">
                  <strong className="text-sm text-amber-950">
                    Shift & Work Record — {selectedCell.workerName} (Day {selectedCell.day}, {month})
                  </strong>
                  <button
                    onClick={() => setSelectedCell(null)}
                    className="px-2 py-0.5 rounded bg-white border text-slate-700"
                  >
                    Close
                  </button>
                </div>
                <div className="space-y-1.5">
                  {selectedCell.entries.map((e) => (
                    <div key={e.id} className="bg-white p-2 rounded border border-amber-200 flex flex-wrap justify-between gap-2">
                      <span>
                        <strong>{e.site.name}</strong> ({e.shiftSlot}) • {e.typeOfWork} • {e.startTime}-{e.endTime} ({e.shiftFactor}x)
                      </span>
                      <span className="text-slate-500">
                        Status: {e.workStatus} | JMR: {e.challanJmrRef || "-"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 6: ADVANCES MATRIX (1-31 DAYS + TOTAL ADVANCE) */}
        {tab === "advances" && (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                Request Operator / Helper Advance (Routed to Admin Approval)
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await postAction(
                    { action: "CREATE_ADVANCE", ...advForm },
                    "Advance request submitted for Admin Approval!"
                  );
                }}
                className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs"
              >
                <select
                  required
                  value={advForm.workerId}
                  onChange={(e) => setAdvForm({ ...advForm, workerId: e.target.value })}
                  className="border rounded px-2.5 py-2"
                >
                  <option value="">Select Operator / Helper...</option>
                  {operators.concat(helpers).map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.fullName}
                    </option>
                  ))}
                </select>
                <select
                  value={advForm.siteId}
                  onChange={(e) => setAdvForm({ ...advForm, siteId: e.target.value })}
                  className="border rounded px-2.5 py-2"
                >
                  <option value="">Site (Optional)</option>
                  {data?.sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={advForm.date}
                  onChange={(e) => setAdvForm({ ...advForm, date: e.target.value })}
                  className="border rounded px-2.5 py-2"
                />
                <input
                  type="number"
                  required
                  placeholder="Amount ₹"
                  value={advForm.amount}
                  onChange={(e) => setAdvForm({ ...advForm, amount: Number(e.target.value) })}
                  className="border rounded px-2.5 py-2"
                />
                <input
                  placeholder="Reason"
                  value={advForm.reason}
                  onChange={(e) => setAdvForm({ ...advForm, reason: e.target.value })}
                  className="border rounded px-2.5 py-2"
                />
                <button
                  type="submit"
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg px-3 py-2"
                >
                  Submit Advance
                </button>
              </form>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                Advances Taken By Operator ({month})
              </h3>
              <table className="w-full text-[11px] text-center border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="py-2 px-2 text-left">SN</th>
                    <th className="py-2 px-2 text-left min-w-[140px]">Operator Name</th>
                    {days31.map((d) => (
                      <th key={d} className="py-2 px-1 border-l border-slate-700 min-w-[34px]">
                        {d}
                      </th>
                    ))}
                    <th className="py-2 px-2 border-l border-slate-700 bg-rose-700">
                      Total Advance
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data?.advancesMatrix.map((row, idx) => (
                    <tr key={row.worker.id} className="hover:bg-slate-50">
                      <td className="py-2 px-2 text-left">{idx + 1}</td>
                      <td className="py-2 px-2 text-left font-semibold">{row.worker.fullName}</td>
                      {days31.map((d) => (
                        <td key={d} className="py-1.5 px-1 border-l border-slate-100 tabular-nums">
                          {row.days[d] ? (
                            <span className="font-bold text-rose-700">{row.days[d]}</span>
                          ) : (
                            <span className="text-slate-200">-</span>
                          )}
                        </td>
                      ))}
                      <td className="py-2 px-2 font-bold text-rose-800 bg-rose-50 tabular-nums">
                        {formatINR(row.totalAdvance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
