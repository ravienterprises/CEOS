"use client";

import React, { useEffect, useState, useCallback } from "react";
import { AppShell } from "@/components/AppShell";
import { LOGISTICS_STATUSES, formatINR } from "@/lib/domain";
import { Package, ShoppingCart, Truck, Wrench, Plus } from "lucide-react";

type ProcTab = "purchase" | "products" | "challans" | "fleet-repair";

interface ProcPayload {
  products: Array<{
    id: string;
    sku: string;
    name: string;
    category: string;
    unit: string;
    currentStock: number;
    reorderLevel: number;
    avgCost: number;
  }>;
  vendors: Array<{ id: string; name: string; category: string }>;
  purchaseBills: Array<{
    id: string;
    billNo: string;
    billDate: string;
    dueDate: string;
    category: string;
    totalAmount: number;
    approvalStatus: string;
    reconcileStatus: string;
    daysLeft: number;
    vendor: { name: string };
  }>;
  deliveryChallans: Array<{
    id: string;
    dcNo: string;
    date: string;
    direction: string;
    status: string;
    itemsJson: string;
    site?: { name: string } | null;
  }>;
  machines: Array<{
    id: string;
    assetCode: string;
    name: string;
    type: string;
    currentStatus: string;
    hourlyCost: number;
  }>;
  fleetLogs: Array<{
    id: string;
    date: string;
    logisticsAction: string;
    fromLocation?: string;
    toLocation?: string;
    remarks?: string;
    machine: { assetCode: string; name: string };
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
  sites: Array<{ id: string; name: string }>;
  workers: Array<{ id: string; fullName: string }>;
}

export default function ProcurementPage() {
  const [tab, setTab] = useState<ProcTab>("purchase");
  const [data, setData] = useState<ProcPayload | null>(null);
  const [msg, setMsg] = useState("");

  const [prodForm, setProdForm] = useState({
    sku: "",
    name: "",
    category: "DIAMOND_SEGMENTS",
    unit: "NOS",
    currentStock: 10,
    reorderLevel: 5,
    avgCost: 150,
  });

  const [pbForm, setPbForm] = useState({
    vendorId: "",
    billNo: "",
    billDate: new Date().toISOString().slice(0, 10),
    category: "REPAIR_SPARES",
    productId: "",
    qty: 10,
    rate: 150,
    gstRate: 18,
  });

  const [dcForm, setDcForm] = useState({
    siteId: "",
    direction: "OUTWARD_TO_SITE",
    productId: "",
    qty: 5,
    machineId: "",
    operatorId: "",
    remarks: "",
  });

  const [fleetForm, setFleetForm] = useState({
    machineId: "",
    logisticsAction: "SEND_TO_SITE",
    fromLocation: "Andheri Store",
    toLocation: "Site",
    remarks: "",
  });

  const load = useCallback(async () => {
    const res = await fetch("/api/procurement");
    if (res.ok) setData(await res.json());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function postProc(payload: Record<string, unknown>, okMsg: string) {
    setMsg("");
    const res = await fetch("/api/procurement", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const out = await res.json();
    if (!res.ok) {
      setMsg(out.error || "Error");
      return;
    }
    setMsg(okMsg);
    await load();
  }

  return (
    <AppShell
      title="Procurement & Inventory"
      subtitle="Spares, Machine/Tools/Wire, A-to-Z Purchases (45-Day Countdown), Delivery Challans & Machine Fleet Logs"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5 bg-white p-2 rounded-xl border border-slate-200 shadow-sm">
          {[
            { id: "purchase", label: "Purchase & 45-Day Bills", icon: ShoppingCart },
            { id: "products", label: "Products Inventory", icon: Package },
            { id: "challans", label: "Delivery Challan", icon: Truck },
            { id: "fleet-repair", label: "Machine Fleet Logs & Repairing", icon: Wrench },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as ProcTab)}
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

        {tab === "purchase" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-amber-500" /> Record Purchase Bill
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const prod = data?.products.find((p) => p.id === pbForm.productId);
                  await postProc(
                    {
                      action: "CREATE_PURCHASE_BILL",
                      vendorId: pbForm.vendorId,
                      billNo: pbForm.billNo,
                      billDate: pbForm.billDate,
                      category: pbForm.category,
                      gstRate: pbForm.gstRate,
                      items: [
                        {
                          productId: prod?.id,
                          name: prod?.name || pbForm.category,
                          qty: pbForm.qty,
                          rate: pbForm.rate,
                          amount: pbForm.qty * pbForm.rate,
                        },
                      ],
                    },
                    "Purchase bill saved, inventory increased, and Payable routed for Admin Approval!"
                  );
                }}
                className="space-y-2.5 text-xs"
              >
                <select required value={pbForm.vendorId} onChange={(e) => setPbForm({ ...pbForm, vendorId: e.target.value })} className="w-full border rounded px-2.5 py-2">
                  <option value="">Select Vendor...</option>
                  {data?.vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input required placeholder="Bill No" value={pbForm.billNo} onChange={(e) => setPbForm({ ...pbForm, billNo: e.target.value })} className="border rounded px-2.5 py-2" />
                  <input type="date" value={pbForm.billDate} onChange={(e) => setPbForm({ ...pbForm, billDate: e.target.value })} className="border rounded px-2.5 py-2" />
                </div>
                <select value={pbForm.category} onChange={(e) => setPbForm({ ...pbForm, category: e.target.value })} className="w-full border rounded px-2.5 py-2">
                  <option value="REPAIR_SPARES">Repairing Tools & Spare Parts</option>
                  <option value="MACHINERY_TOOLS_WIRE">Machine, Tools & Tackles, Wire</option>
                  <option value="A_TO_Z">A to Z Objects</option>
                </select>
                <select value={pbForm.productId} onChange={(e) => setPbForm({ ...pbForm, productId: e.target.value })} className="w-full border rounded px-2.5 py-2">
                  <option value="">Link Inventory Item (Updates Stock)...</option>
                  {data?.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <input type="number" placeholder="Qty" value={pbForm.qty} onChange={(e) => setPbForm({ ...pbForm, qty: Number(e.target.value) })} className="border rounded px-2 py-2" />
                  <input type="number" placeholder="Rate ₹" value={pbForm.rate} onChange={(e) => setPbForm({ ...pbForm, rate: Number(e.target.value) })} className="border rounded px-2 py-2" />
                  <input type="number" placeholder="GST %" value={pbForm.gstRate} onChange={(e) => setPbForm({ ...pbForm, gstRate: Number(e.target.value) })} className="border rounded px-2 py-2" />
                </div>
                <button type="submit" className="w-full bg-amber-500 text-slate-950 font-bold py-2 rounded-lg">
                  Save Purchase & Start 45d Timer
                </button>
              </form>
            </div>
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Purchase Bills & 45-Day Countdown</h3>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 uppercase border-y">
                  <tr>
                    <th className="py-2 px-2">Bill No</th>
                    <th className="py-2 px-2">Vendor</th>
                    <th className="py-2 px-2">Category</th>
                    <th className="py-2 px-2">Due Date</th>
                    <th className="py-2 px-2">Countdown</th>
                    <th className="py-2 px-2">Total</th>
                    <th className="py-2 px-2">Admin Approval</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data?.purchaseBills.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2 px-2 font-mono font-bold">{b.billNo}</td>
                      <td className="py-2 px-2">{b.vendor.name}</td>
                      <td className="py-2 px-2 text-[11px]">{b.category}</td>
                      <td className="py-2 px-2">{b.dueDate}</td>
                      <td className="py-2 px-2 font-bold text-amber-800">{b.daysLeft}d left</td>
                      <td className="py-2 px-2 font-bold tabular-nums">{formatINR(b.totalAmount)}</td>
                      <td className="py-2 px-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          b.approvalStatus === "APPROVED" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                        }`}>
                          {b.approvalStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "products" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Add Product SKU</h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await postProc({ action: "CREATE_PRODUCT", ...prodForm }, "Product SKU added!");
                }}
                className="space-y-2.5 text-xs"
              >
                <input required placeholder="SKU Code" value={prodForm.sku} onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <input required placeholder="Product Name" value={prodForm.name} onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <select value={prodForm.category} onChange={(e) => setProdForm({ ...prodForm, category: e.target.value })} className="w-full border rounded px-2.5 py-2">
                  <option value="DIAMOND_SEGMENTS">Diamond Segments</option>
                  <option value="RE500_CHEMICAL">RE500 Chemical Anchors</option>
                  <option value="CORE_BITS">Core Bits</option>
                  <option value="REPAIR_SPARES">Repairing Tools & Spare Parts</option>
                  <option value="MACHINE_TOOLS_TACKLES">Machine, Tools & Tackles</option>
                  <option value="WIRE">Diamond Wire</option>
                  <option value="A_TO_Z">A to Z Objects</option>
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <input type="number" placeholder="Stock" value={prodForm.currentStock} onChange={(e) => setProdForm({ ...prodForm, currentStock: Number(e.target.value) })} className="border rounded px-2 py-2" />
                  <input type="number" placeholder="Reorder" value={prodForm.reorderLevel} onChange={(e) => setProdForm({ ...prodForm, reorderLevel: Number(e.target.value) })} className="border rounded px-2 py-2" />
                  <input type="number" placeholder="Avg Cost ₹" value={prodForm.avgCost} onChange={(e) => setProdForm({ ...prodForm, avgCost: Number(e.target.value) })} className="border rounded px-2 py-2" />
                </div>
                <button type="submit" className="w-full bg-slate-900 text-white font-bold py-2 rounded-lg">Add Product</button>
              </form>
            </div>
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Inventory Stock Master</h3>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 uppercase border-y">
                  <tr>
                    <th className="py-2 px-2">SKU</th>
                    <th className="py-2 px-2">Product</th>
                    <th className="py-2 px-2">Category</th>
                    <th className="py-2 px-2">Stock</th>
                    <th className="py-2 px-2">Avg Cost</th>
                    <th className="py-2 px-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data?.products.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 px-2 font-mono">{p.sku}</td>
                      <td className="py-2 px-2 font-semibold">{p.name}</td>
                      <td className="py-2 px-2 text-[11px]">{p.category}</td>
                      <td className="py-2 px-2 font-bold tabular-nums">{p.currentStock} {p.unit}</td>
                      <td className="py-2 px-2 tabular-nums">{formatINR(p.avgCost)}</td>
                      <td className="py-2 px-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          p.currentStock <= p.reorderLevel ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800"
                        }`}>
                          {p.currentStock <= p.reorderLevel ? "LOW STOCK" : "HEALTHY"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "challans" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Issue Delivery Challan (DC)</h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const prod = data?.products.find((p) => p.id === dcForm.productId);
                  await postProc(
                    {
                      action: "CREATE_DELIVERY_CHALLAN",
                      siteId: dcForm.siteId || null,
                      direction: dcForm.direction,
                      operatorId: dcForm.operatorId || null,
                      machineIds: dcForm.machineId ? [dcForm.machineId] : [],
                      items: prod ? [{ productId: prod.id, name: prod.name, qty: dcForm.qty, unit: prod.unit }] : [],
                      remarks: dcForm.remarks,
                    },
                    "Delivery Challan issued & stock/machine fleet updated!"
                  );
                }}
                className="space-y-2.5 text-xs"
              >
                <select value={dcForm.direction} onChange={(e) => setDcForm({ ...dcForm, direction: e.target.value })} className="w-full border rounded px-2.5 py-2">
                  <option value="OUTWARD_TO_SITE">Outward to Site</option>
                  <option value="RETURN_TO_OFFICE">Return to Office</option>
                  <option value="SITE_TO_SITE">Site to Site</option>
                  <option value="FOR_REPAIR">Send for Repair</option>
                </select>
                <select value={dcForm.siteId} onChange={(e) => setDcForm({ ...dcForm, siteId: e.target.value })} className="w-full border rounded px-2.5 py-2">
                  <option value="">Select Site...</option>
                  {data?.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <select value={dcForm.productId} onChange={(e) => setDcForm({ ...dcForm, productId: e.target.value })} className="w-full border rounded px-2.5 py-2">
                  <option value="">Select Consumable / Item...</option>
                  {data?.products.map((p) => <option key={p.id} value={p.id}>{p.name} (Stock: {p.currentStock})</option>)}
                </select>
                <input type="number" placeholder="Qty" value={dcForm.qty} onChange={(e) => setDcForm({ ...dcForm, qty: Number(e.target.value) })} className="w-full border rounded px-2.5 py-2" />
                <select value={dcForm.machineId} onChange={(e) => setDcForm({ ...dcForm, machineId: e.target.value })} className="w-full border rounded px-2.5 py-2">
                  <option value="">Attach Machine (Optional)...</option>
                  {data?.machines.map((m) => <option key={m.id} value={m.id}>{m.assetCode} - {m.name}</option>)}
                </select>
                <input placeholder="Remarks" value={dcForm.remarks} onChange={(e) => setDcForm({ ...dcForm, remarks: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <button type="submit" className="w-full bg-amber-500 text-slate-950 font-bold py-2 rounded-lg">
                  Generate Delivery Challan
                </button>
              </form>
            </div>
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Delivery Challan Register</h3>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 uppercase border-y">
                  <tr>
                    <th className="py-2 px-2">DC No</th>
                    <th className="py-2 px-2">Date</th>
                    <th className="py-2 px-2">Direction</th>
                    <th className="py-2 px-2">Site</th>
                    <th className="py-2 px-2">Items</th>
                    <th className="py-2 px-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data?.deliveryChallans.map((dc) => (
                    <tr key={dc.id}>
                      <td className="py-2 px-2 font-mono font-bold">{dc.dcNo}</td>
                      <td className="py-2 px-2">{dc.date}</td>
                      <td className="py-2 px-2">{dc.direction}</td>
                      <td className="py-2 px-2">{dc.site?.name || "Office / Repair"}</td>
                      <td className="py-2 px-2 text-[11px]">
                        {(JSON.parse(dc.itemsJson || "[]") as Array<{ name: string; qty: number; unit: string }>).map((it, i) => (
                          <div key={i}>{it.name} ({it.qty} {it.unit})</div>
                        ))}
                      </td>
                      <td className="py-2 px-2"><span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">{dc.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "fleet-repair" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Log Machine Fleet Movement</h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await postProc({ action: "LOG_MACHINE_FLEET", ...fleetForm }, "Machine fleet log recorded!");
                }}
                className="space-y-2.5 text-xs"
              >
                <select required value={fleetForm.machineId} onChange={(e) => setFleetForm({ ...fleetForm, machineId: e.target.value })} className="w-full border rounded px-2.5 py-2">
                  <option value="">Select Machine...</option>
                  {data?.machines.map((m) => <option key={m.id} value={m.id}>{m.assetCode} - {m.name} ({m.currentStatus})</option>)}
                </select>
                <select value={fleetForm.logisticsAction} onChange={(e) => setFleetForm({ ...fleetForm, logisticsAction: e.target.value })} className="w-full border rounded px-2.5 py-2">
                  {LOGISTICS_STATUSES.map((ls) => <option key={ls} value={ls}>{ls}</option>)}
                </select>
                <input placeholder="From Location" value={fleetForm.fromLocation} onChange={(e) => setFleetForm({ ...fleetForm, fromLocation: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <input placeholder="To Location" value={fleetForm.toLocation} onChange={(e) => setFleetForm({ ...fleetForm, toLocation: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <button type="submit" className="w-full bg-slate-900 text-white font-bold py-2 rounded-lg">Log Movement</button>
              </form>
            </div>
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Machine Fleet & Movement Logs</h3>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 uppercase border-y">
                  <tr>
                    <th className="py-2 px-2">Date</th>
                    <th className="py-2 px-2">Machine</th>
                    <th className="py-2 px-2">Logistics Action</th>
                    <th className="py-2 px-2">From → To</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data?.fleetLogs.map((f) => (
                    <tr key={f.id}>
                      <td className="py-2 px-2">{f.date}</td>
                      <td className="py-2 px-2 font-semibold">{f.machine.assetCode} - {f.machine.name}</td>
                      <td className="py-2 px-2">{f.logisticsAction}</td>
                      <td className="py-2 px-2">{f.fromLocation} → {f.toLocation}</td>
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
