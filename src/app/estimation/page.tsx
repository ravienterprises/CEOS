"use client";

import React, { useEffect, useState, useCallback } from "react";
import { AppShell } from "@/components/AppShell";
import {
  calcDiamondSegments,
  calcRe500Consumption,
  formatINR,
} from "@/lib/domain";
import { Calculator, TrendingUp, Layers, AlertOctagon, CheckCircle2, XCircle } from "lucide-react";

interface EstPayload {
  sheets: Array<{
    id: string;
    type: string;
    title: string;
    calculatedQty: number;
    estimatedCost: number;
    quotedRevenue: number;
    createdAt: string;
  }>;
  sites: Array<{ id: string; name: string }>;
  siteProfitability: Array<{
    site: { id: string; name: string; location?: string };
    workCount: number;
    operatorWages: number;
    helperWages: number;
    additionalTravelCost: number;
    repairCost: number;
    revenue: number;
    totalCost: number;
    netProfit: number;
    marginPercent: number;
    isProfitable: boolean;
  }>;
  threeMonthRunning: Array<{
    monthLabel: string;
    projectedRevenue: number;
    projectedCost: number;
    projectedProfit: number;
  }>;
}

interface EscPayload {
  escalations: Array<{
    id: string;
    type: string;
    date: string;
    challanRef?: string;
    description: string;
    escalatedAmount: number;
    status: string;
  }>;
  workOrders: Array<{ id: string; woNo: string; currentVersion: number; contractValue: number }>;
  variationSheets: Array<{
    id: string;
    variationNo: string;
    date: string;
    reason: string;
    netDeltaAmount: number;
    createdVersionNo: number;
    workOrder: { woNo: string };
  }>;
}

export default function EstimationPage() {
  const [estData, setEstData] = useState<EstPayload | null>(null);
  const [escData, setEscData] = useState<EscPayload | null>(null);
  const [msg, setMsg] = useState("");

  // Diamond Segments calculator state
  const [seg, setSeg] = useState({
    holeDiaMm: 110,
    totalDepthMtr: 45,
    concreteGrade: "M30" as "M20" | "M25" | "M30" | "M40_HEAVY_REBAR",
    segmentCostPerPiece: 145,
  });

  // RE500 calculator state
  const [re500, setRe500] = useState({
    rebarDiaMm: 16,
    holeDiaMm: 20,
    embedDepthMm: 160,
    anchorCount: 250,
    wastagePercent: 10,
    costPerCartridge: 1650,
  });

  // Services calculator state
  const [srv, setSrv] = useState({
    title: "Core Cutting & Anchoring Package",
    qty: 150,
    rate: 850,
    mobilization: 5000,
    laborCost: 35000,
  });

  // Escalation Challan form
  const [escForm, setEscForm] = useState({
    siteId: "",
    type: "CHALLAN",
    challanRef: "",
    description: "",
    escalatedAmount: 5000,
  });

  const load = useCallback(async () => {
    const [e1, e2] = await Promise.all([fetch("/api/estimation"), fetch("/api/entry-logs")]);
    if (e1.ok) setEstData(await e1.json());
    if (e2.ok) setEscData(await e2.json());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const segPreview = calcDiamondSegments(seg);
  let re500Preview = { mlPerHole: 0, totalMl: 0, cartridgesRequired: 0, estimatedCost: 0 };
  let re500Err = "";
  try {
    re500Preview = calcRe500Consumption(re500);
  } catch (err: unknown) {
    re500Err = err instanceof Error ? err.message : "Invalid dimensions";
  }

  async function saveEstimate(type: string, payload: Record<string, unknown>) {
    setMsg("");
    const res = await fetch("/api/estimation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, ...payload }),
    });
    if (res.ok) {
      setMsg(`Saved ${type} estimation sheet!`);
      await load();
    }
  }

  return (
    <AppShell
      title="Estimation, Profitability & Escalation"
      subtitle="Diamond Segments, RE500 Consumption, Services Calculation, 3-Month Running, Site Profitability & Escalation"
    >
      <div className="space-y-5">
        {msg && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900">
            {msg}
          </div>
        )}

        {/* Calculators Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Diamond Segments */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Calculator className="w-4 h-4 text-amber-500" /> Diamond Segments Calculator
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-slate-500">Core Dia (mm)</label>
                <input type="number" value={seg.holeDiaMm} onChange={(e) => setSeg({ ...seg, holeDiaMm: Number(e.target.value) })} className="w-full border rounded px-2 py-1.5" />
              </div>
              <div>
                <label className="text-[11px] text-slate-500">Total Depth (Mtr)</label>
                <input type="number" value={seg.totalDepthMtr} onChange={(e) => setSeg({ ...seg, totalDepthMtr: Number(e.target.value) })} className="w-full border rounded px-2 py-1.5" />
              </div>
              <div>
                <label className="text-[11px] text-slate-500">Concrete Grade</label>
                <select value={seg.concreteGrade} onChange={(e) => setSeg({ ...seg, concreteGrade: e.target.value as typeof seg.concreteGrade })} className="w-full border rounded px-2 py-1.5">
                  <option value="M20">M20</option>
                  <option value="M25">M25</option>
                  <option value="M30">M30</option>
                  <option value="M40_HEAVY_REBAR">M40 Heavy Rebar</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-slate-500">Segment Cost (₹)</label>
                <input type="number" value={seg.segmentCostPerPiece} onChange={(e) => setSeg({ ...seg, segmentCostPerPiece: Number(e.target.value) })} className="w-full border rounded px-2 py-1.5" />
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border space-y-1">
              <div>Segments/Bit: <strong>{segPreview.segmentsPerBit}</strong> • Bit Sets: <strong>{segPreview.setsNeeded}</strong></div>
              <div>Total Segments Required: <strong className="text-amber-800">{segPreview.totalSegments} Nos</strong></div>
              <div>Estimated Cost: <strong className="text-slate-900">{formatINR(segPreview.estimatedCost)}</strong></div>
            </div>
            <button onClick={() => saveEstimate("DIAMOND_SEGMENTS", { ...seg, title: `${seg.holeDiaMm}mm x ${seg.totalDepthMtr}m Diamond Segments` })} className="w-full bg-slate-900 text-white font-bold py-2 rounded-lg">
              Save Segments Estimate
            </button>
          </div>

          {/* RE500 Consumption */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-rose-600" /> Hilti RE500 Consumption Calculator
            </h3>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[11px] text-slate-500">Rebar mm</label>
                <input type="number" value={re500.rebarDiaMm} onChange={(e) => setRe500({ ...re500, rebarDiaMm: Number(e.target.value) })} className="w-full border rounded px-2 py-1.5" />
              </div>
              <div>
                <label className="text-[11px] text-slate-500">Hole mm</label>
                <input type="number" value={re500.holeDiaMm} onChange={(e) => setRe500({ ...re500, holeDiaMm: Number(e.target.value) })} className="w-full border rounded px-2 py-1.5" />
              </div>
              <div>
                <label className="text-[11px] text-slate-500">Embed mm</label>
                <input type="number" value={re500.embedDepthMm} onChange={(e) => setRe500({ ...re500, embedDepthMm: Number(e.target.value) })} className="w-full border rounded px-2 py-1.5" />
              </div>
              <div>
                <label className="text-[11px] text-slate-500">Anchors</label>
                <input type="number" value={re500.anchorCount} onChange={(e) => setRe500({ ...re500, anchorCount: Number(e.target.value) })} className="w-full border rounded px-2 py-1.5" />
              </div>
              <div>
                <label className="text-[11px] text-slate-500">Wastage %</label>
                <input type="number" value={re500.wastagePercent} onChange={(e) => setRe500({ ...re500, wastagePercent: Number(e.target.value) })} className="w-full border rounded px-2 py-1.5" />
              </div>
              <div>
                <label className="text-[11px] text-slate-500">500ml Cost</label>
                <input type="number" value={re500.costPerCartridge} onChange={(e) => setRe500({ ...re500, costPerCartridge: Number(e.target.value) })} className="w-full border rounded px-2 py-1.5" />
              </div>
            </div>
            {re500Err ? (
              <div className="p-2 bg-rose-50 text-rose-700 rounded">{re500Err}</div>
            ) : (
              <div className="p-2.5 rounded-lg bg-slate-50 border space-y-1">
                <div>Vol/Hole: <strong>{re500Preview.mlPerHole} ml</strong> • Total: <strong>{re500Preview.totalMl} ml</strong></div>
                <div>RE500 (500ml) Tubes Needed: <strong className="text-rose-700">{re500Preview.cartridgesRequired} Cartridges</strong></div>
                <div>Estimated Cost: <strong className="text-slate-900">{formatINR(re500Preview.estimatedCost)}</strong></div>
              </div>
            )}
            <button onClick={() => saveEstimate("RE500_CONSUMPTION", { ...re500, title: `RE500 ${re500.rebarDiaMm}mm x ${re500.anchorCount} Nos` })} className="w-full bg-rose-600 text-white font-bold py-2 rounded-lg">
              Save RE500 Estimate
            </button>
          </div>

          {/* Services Calculation */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-emerald-600" /> Services Calculation & Margin
            </h3>
            <input value={srv.title} onChange={(e) => setSrv({ ...srv, title: e.target.value })} className="w-full border rounded px-2 py-1.5" />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-slate-500">Quantity</label>
                <input type="number" value={srv.qty} onChange={(e) => setSrv({ ...srv, qty: Number(e.target.value) })} className="w-full border rounded px-2 py-1.5" />
              </div>
              <div>
                <label className="text-[11px] text-slate-500">Quote Rate (₹)</label>
                <input type="number" value={srv.rate} onChange={(e) => setSrv({ ...srv, rate: Number(e.target.value) })} className="w-full border rounded px-2 py-1.5" />
              </div>
              <div>
                <label className="text-[11px] text-slate-500">Mobilization (₹)</label>
                <input type="number" value={srv.mobilization} onChange={(e) => setSrv({ ...srv, mobilization: Number(e.target.value) })} className="w-full border rounded px-2 py-1.5" />
              </div>
              <div>
                <label className="text-[11px] text-slate-500">Est. Crew/Op Cost (₹)</label>
                <input type="number" value={srv.laborCost} onChange={(e) => setSrv({ ...srv, laborCost: Number(e.target.value) })} className="w-full border rounded px-2 py-1.5" />
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border space-y-1">
              <div>Quoted Revenue: <strong className="text-emerald-700">{formatINR(srv.qty * srv.rate)}</strong></div>
              <div>Total Cost: <strong>{formatINR(srv.mobilization + srv.laborCost)}</strong></div>
              <div>Projected Net: <strong>{formatINR(srv.qty * srv.rate - srv.mobilization - srv.laborCost)}</strong></div>
            </div>
            <button onClick={() => saveEstimate("SERVICES_CALC", srv)} className="w-full bg-emerald-600 text-white font-bold py-2 rounded-lg">
              Save Services Calculation
            </button>
          </div>
        </div>

        {/* Site Profitability (Work Done Quantities uploaded by Operator vs Site Costing) */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
          <h3 className="text-sm font-bold text-slate-900 mb-1">
            Site Profitability Report (Work Done Revenue − Site Costing)
          </h3>
          <p className="text-xs text-slate-500 mb-3">
            Automatically evaluates whether each site is Profitable or Loss-making from Work Done quantities uploaded by Operators & site rates minus operator/helper wages, additional charges & repairs.
          </p>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 uppercase border-y">
              <tr>
                <th className="py-2 px-2">Site</th>
                <th className="py-2 px-2">Work Done Revenue</th>
                <th className="py-2 px-2">Operator + Helper Wages</th>
                <th className="py-2 px-2">Travel / Addl + Repairs</th>
                <th className="py-2 px-2">Total Site Cost</th>
                <th className="py-2 px-2">Net Profit / Loss</th>
                <th className="py-2 px-2">Margin</th>
                <th className="py-2 px-2">Verdict</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {estData?.siteProfitability.map((sp) => (
                <tr key={sp.site.id}>
                  <td className="py-2 px-2 font-bold">{sp.site.name}</td>
                  <td className="py-2 px-2 font-semibold text-emerald-700 tabular-nums">{formatINR(sp.revenue)}</td>
                  <td className="py-2 px-2 tabular-nums">{formatINR(sp.operatorWages + sp.helperWages)}</td>
                  <td className="py-2 px-2 tabular-nums">{formatINR(sp.additionalTravelCost + sp.repairCost)}</td>
                  <td className="py-2 px-2 font-semibold tabular-nums">{formatINR(sp.totalCost)}</td>
                  <td className={`py-2 px-2 font-bold tabular-nums ${sp.isProfitable ? "text-emerald-700" : "text-rose-700"}`}>
                    {formatINR(sp.netProfit)}
                  </td>
                  <td className="py-2 px-2 tabular-nums">{sp.marginPercent}%</td>
                  <td className="py-2 px-2">
                    {sp.isProfitable ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> PROFITABLE
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold inline-flex items-center gap-1">
                        <XCircle className="w-3 h-3" /> LOSS
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 3-Month Running Estimation & Escalation */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 mb-3">3-Month Running Estimation</h3>
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 uppercase border-y">
                <tr>
                  <th className="py-2 px-2">Period</th>
                  <th className="py-2 px-2">Projected Revenue</th>
                  <th className="py-2 px-2">Projected Cost</th>
                  <th className="py-2 px-2">Projected Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {estData?.threeMonthRunning.map((m) => (
                  <tr key={m.monthLabel}>
                    <td className="py-2 px-2 font-bold">{m.monthLabel}</td>
                    <td className="py-2 px-2 tabular-nums">{formatINR(m.projectedRevenue)}</td>
                    <td className="py-2 px-2 tabular-nums">{formatINR(m.projectedCost)}</td>
                    <td className="py-2 px-2 font-bold text-emerald-700 tabular-nums">{formatINR(m.projectedProfit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <AlertOctagon className="w-4 h-4 text-amber-500" /> Escalation — Challan & Work Order Amendments
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await fetch("/api/entry-logs", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ action: "CREATE_ESCALATION", ...escForm }),
                });
                if (res.ok) {
                  setMsg("Escalation logged!");
                  await load();
                }
              }}
              className="grid grid-cols-2 gap-2 text-xs"
            >
              <select required value={escForm.siteId} onChange={(e) => setEscForm({ ...escForm, siteId: e.target.value })} className="border rounded px-2 py-1.5">
                <option value="">Select Site...</option>
                {estData?.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <select value={escForm.type} onChange={(e) => setEscForm({ ...escForm, type: e.target.value })} className="border rounded px-2 py-1.5">
                <option value="CHALLAN">Escalated Challan</option>
                <option value="WO_AMENDMENT">Work Order Amendment</option>
              </select>
              <input placeholder="Challan Ref" value={escForm.challanRef} onChange={(e) => setEscForm({ ...escForm, challanRef: e.target.value })} className="border rounded px-2 py-1.5" />
              <input type="number" placeholder="Escalated Amount ₹" value={escForm.escalatedAmount} onChange={(e) => setEscForm({ ...escForm, escalatedAmount: Number(e.target.value) })} className="border rounded px-2 py-1.5" />
              <input required placeholder="Escalation Description" value={escForm.description} onChange={(e) => setEscForm({ ...escForm, description: e.target.value })} className="col-span-2 border rounded px-2 py-1.5" />
              <button type="submit" className="col-span-2 bg-amber-500 text-slate-950 font-bold py-1.5 rounded-lg">Log Escalation</button>
            </form>
            <div className="space-y-1.5 text-xs">
              {escData?.escalations.map((e) => (
                <div key={e.id} className="p-2 rounded bg-slate-50 border flex justify-between">
                  <span><strong>{e.type}</strong> ({e.challanRef || "-"}) — {e.description}</span>
                  <span className="font-bold text-amber-800">{formatINR(e.escalatedAmount)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
