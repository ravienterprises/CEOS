"use client";

import React, { useEffect, useState, useCallback } from "react";
import { AppShell } from "@/components/AppShell";
import { WORK_TYPES, formatINR } from "@/lib/domain";
import { Building2, Users, UserCheck, Store, HardHat, Megaphone, Plus } from "lucide-react";

type Tab = "company" | "workers" | "clients" | "vendors" | "users" | "circulars";

interface MasterData {
  companies: Array<{
    id: string;
    code: string;
    name: string;
    tradeName?: string;
    gstin?: string;
    pan?: string;
    stateCode: string;
    address?: string;
    bankName?: string;
    accountNo?: string;
    ifsc?: string;
  }>;
  workers: Array<{
    id: string;
    empCode: string;
    fullName: string;
    phone: string;
    roleType: string;
    skills: string;
    baseShiftWage: number;
    dailyBhatta: number;
    aadhaarNo?: string;
    licenseNo?: string;
    licenseExpiry?: string;
    upiId?: string;
    onboardingStatus: string;
  }>;
  clients: Array<{
    id: string;
    name: string;
    gstin?: string;
    stateCode: string;
    contactPerson?: string;
    phone?: string;
    defaultTdsPercent: number;
    sites: Array<{ id: string; code: string; name: string; location?: string; contactName?: string; contactPhone?: string; retentionPercent: number }>;
  }>;
  vendors: Array<{
    id: string;
    name: string;
    gstin?: string;
    category: string;
    contactPerson?: string;
    phone?: string;
    paymentTermsDays: number;
  }>;
  users: Array<{
    id: string;
    name: string;
    email: string;
    phone?: string;
    role: string;
    isActive: boolean;
  }>;
  circulars: Array<{
    id: string;
    title: string;
    message: string;
    priority: string;
    publishedBy: string;
  }>;
}

export default function MastersPage() {
  const [tab, setTab] = useState<Tab>("workers");
  const [data, setData] = useState<MasterData | null>(null);
  const [msg, setMsg] = useState("");

  // Form states
  const [workerForm, setWorkerForm] = useState({
    empCode: "",
    fullName: "",
    phone: "",
    roleType: "OPERATOR",
    skills: "Core Cutting, Hilti",
    baseShiftWage: 900,
    dailyBhatta: 150,
    aadhaarNo: "",
    licenseNo: "",
    upiId: "",
    onboardingStatus: "ACTIVE",
  });
  const [clientForm, setClientForm] = useState({
    name: "",
    gstin: "",
    stateCode: "27",
    contactPerson: "",
    phone: "",
    defaultTdsPercent: 2,
  });
  const [siteForm, setSiteForm] = useState({
    clientId: "",
    code: "",
    name: "",
    location: "",
    contactName: "",
    contactPhone: "",
    retentionPercent: 5,
  });
  const [vendorForm, setVendorForm] = useState({
    name: "",
    gstin: "",
    category: "SPARES",
    contactPerson: "",
    phone: "",
    paymentTermsDays: 45,
  });
  const [companyForm, setCompanyForm] = useState({
    code: "",
    name: "",
    gstin: "",
    pan: "",
    stateCode: "27",
    address: "",
    bankName: "",
    accountNo: "",
    ifsc: "",
  });
  const [userForm, setUserForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    role: "SITE_ENGINEER",
  });
  const [circularForm, setCircularForm] = useState({
    title: "",
    message: "",
    priority: "NORMAL",
  });

  const load = useCallback(async () => {
    const res = await fetch("/api/masters");
    if (res.ok) setData(await res.json());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function submitMaster(entity: string, payload: unknown) {
    setMsg("");
    const res = await fetch("/api/masters", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity, data: payload }),
    });
    const out = await res.json();
    if (!res.ok) {
      setMsg(out.error || "Error saving record");
      return false;
    }
    setMsg(`Saved ${entity} successfully.`);
    await load();
    return true;
  }

  return (
    <AppShell
      title="Master Profiles"
      subtitle="Company GSTINs, Operators & Helpers, Clients & Sites, Vendors, Users & Circulars"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2 bg-white p-2 rounded-xl border border-slate-200 shadow-sm">
          {[
            { id: "workers", label: "Operator & Helper Onboarding", icon: HardHat },
            { id: "clients", label: "Client & Site Profiles", icon: Users },
            { id: "vendors", label: "Vendor Profiles", icon: Store },
            { id: "company", label: "Company Profiles (GSTIN)", icon: Building2 },
            { id: "users", label: "Users & Roles", icon: UserCheck },
            { id: "circulars", label: "Circulars", icon: Megaphone },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as Tab)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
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

        {msg && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900">
            {msg}
          </div>
        )}

        {/* TAB 1: WORKERS */}
        {tab === "workers" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-amber-500" /> Onboard Skilled Operator / Helper
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await submitMaster("WORKER", workerForm);
                  if (ok)
                    setWorkerForm({
                      ...workerForm,
                      empCode: "",
                      fullName: "",
                      phone: "",
                      aadhaarNo: "",
                      licenseNo: "",
                      upiId: "",
                    });
                }}
                className="space-y-2.5 text-xs"
              >
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    placeholder="Emp Code (e.g. OP-004)"
                    value={workerForm.empCode}
                    onChange={(e) => setWorkerForm({ ...workerForm, empCode: e.target.value })}
                    className="border border-slate-200 rounded px-2.5 py-2"
                  />
                  <select
                    value={workerForm.roleType}
                    onChange={(e) => setWorkerForm({ ...workerForm, roleType: e.target.value })}
                    className="border border-slate-200 rounded px-2.5 py-2"
                  >
                    <option value="OPERATOR">Skilled Operator</option>
                    <option value="HELPER">Helper</option>
                    <option value="FOREMAN">Foreman</option>
                  </select>
                </div>
                <input
                  required
                  placeholder="Full Name"
                  value={workerForm.fullName}
                  onChange={(e) => setWorkerForm({ ...workerForm, fullName: e.target.value })}
                  className="w-full border border-slate-200 rounded px-2.5 py-2"
                />
                <input
                  required
                  placeholder="Mobile Phone"
                  value={workerForm.phone}
                  onChange={(e) => setWorkerForm({ ...workerForm, phone: e.target.value })}
                  className="w-full border border-slate-200 rounded px-2.5 py-2"
                />
                <div>
                  <label className="text-[11px] text-slate-500">Skills ({WORK_TYPES.join(", ")})</label>
                  <input
                    value={workerForm.skills}
                    onChange={(e) => setWorkerForm({ ...workerForm, skills: e.target.value })}
                    className="w-full border border-slate-200 rounded px-2.5 py-2 mt-0.5"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-500">Base Shift Wage (₹)</label>
                    <input
                      type="number"
                      value={workerForm.baseShiftWage}
                      onChange={(e) =>
                        setWorkerForm({ ...workerForm, baseShiftWage: Number(e.target.value) })
                      }
                      className="w-full border border-slate-200 rounded px-2.5 py-2"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Daily Bhatta (₹)</label>
                    <input
                      type="number"
                      value={workerForm.dailyBhatta}
                      onChange={(e) =>
                        setWorkerForm({ ...workerForm, dailyBhatta: Number(e.target.value) })
                      }
                      className="w-full border border-slate-200 rounded px-2.5 py-2"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    placeholder="Aadhaar / ID"
                    value={workerForm.aadhaarNo}
                    onChange={(e) => setWorkerForm({ ...workerForm, aadhaarNo: e.target.value })}
                    className="border border-slate-200 rounded px-2.5 py-2"
                  />
                  <input
                    placeholder="UPI ID"
                    value={workerForm.upiId}
                    onChange={(e) => setWorkerForm({ ...workerForm, upiId: e.target.value })}
                    className="border border-slate-200 rounded px-2.5 py-2"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold py-2 rounded-lg"
                >
                  Save Operator / Helper
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                Workforce Directory ({data?.workers.length || 0})
              </h3>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 uppercase border-y border-slate-200">
                  <tr>
                    <th className="py-2 px-2">Code</th>
                    <th className="py-2 px-2">Name & Phone</th>
                    <th className="py-2 px-2">Role</th>
                    <th className="py-2 px-2">Skills</th>
                    <th className="py-2 px-2">Shift Wage</th>
                    <th className="py-2 px-2">KYC / Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data?.workers.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-50">
                      <td className="py-2 px-2 font-mono font-semibold">{w.empCode}</td>
                      <td className="py-2 px-2">
                        <div className="font-semibold text-slate-900">{w.fullName}</div>
                        <div className="text-[11px] text-slate-500">{w.phone}</div>
                      </td>
                      <td className="py-2 px-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            w.roleType === "OPERATOR"
                              ? "bg-amber-100 text-amber-900"
                              : "bg-blue-100 text-blue-800"
                          }`}
                        >
                          {w.roleType}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-slate-600">{w.skills}</td>
                      <td className="py-2 px-2 font-semibold tabular-nums">
                        {formatINR(w.baseShiftWage)} + ₹{w.dailyBhatta}
                      </td>
                      <td className="py-2 px-2">
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          {w.onboardingStatus}
                        </span>
                        {w.upiId && <div className="text-[10px] text-slate-500 mt-0.5">{w.upiId}</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: CLIENTS & SITES */}
        {tab === "clients" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                <h3 className="text-sm font-bold text-slate-900 mb-3">Add Client Profile</h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await submitMaster("CLIENT", clientForm);
                    setClientForm({ name: "", gstin: "", stateCode: "27", contactPerson: "", phone: "", defaultTdsPercent: 2 });
                  }}
                  className="space-y-2 text-xs"
                >
                  <input required placeholder="Client Company Name" value={clientForm.name} onChange={(e) => setClientForm({ ...clientForm, name: e.target.value })} className="w-full border border-slate-200 rounded px-2.5 py-2" />
                  <div className="grid grid-cols-2 gap-2">
                    <input placeholder="GSTIN" value={clientForm.gstin} onChange={(e) => setClientForm({ ...clientForm, gstin: e.target.value })} className="border border-slate-200 rounded px-2.5 py-2" />
                    <input placeholder="State Code (27)" value={clientForm.stateCode} onChange={(e) => setClientForm({ ...clientForm, stateCode: e.target.value })} className="border border-slate-200 rounded px-2.5 py-2" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input placeholder="Contact Person" value={clientForm.contactPerson} onChange={(e) => setClientForm({ ...clientForm, contactPerson: e.target.value })} className="border border-slate-200 rounded px-2.5 py-2" />
                    <input placeholder="Phone" value={clientForm.phone} onChange={(e) => setClientForm({ ...clientForm, phone: e.target.value })} className="border border-slate-200 rounded px-2.5 py-2" />
                  </div>
                  <button type="submit" className="w-full bg-slate-900 text-white font-semibold py-2 rounded-lg">
                    Add Client
                  </button>
                </form>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                <h3 className="text-sm font-bold text-slate-900 mb-3">Add Site Profile</h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await submitMaster("SITE", siteForm);
                    setSiteForm({ clientId: "", code: "", name: "", location: "", contactName: "", contactPhone: "", retentionPercent: 5 });
                  }}
                  className="space-y-2 text-xs"
                >
                  <select required value={siteForm.clientId} onChange={(e) => setSiteForm({ ...siteForm, clientId: e.target.value })} className="w-full border border-slate-200 rounded px-2.5 py-2">
                    <option value="">Select Client...</option>
                    {data?.clients.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <input required placeholder="Site Code" value={siteForm.code} onChange={(e) => setSiteForm({ ...siteForm, code: e.target.value })} className="border border-slate-200 rounded px-2.5 py-2" />
                    <input required placeholder="Site Name" value={siteForm.name} onChange={(e) => setSiteForm({ ...siteForm, name: e.target.value })} className="border border-slate-200 rounded px-2.5 py-2" />
                  </div>
                  <input placeholder="Location" value={siteForm.location} onChange={(e) => setSiteForm({ ...siteForm, location: e.target.value })} className="w-full border border-slate-200 rounded px-2.5 py-2" />
                  <div className="grid grid-cols-2 gap-2">
                    <input placeholder="Site Contact Name" value={siteForm.contactName} onChange={(e) => setSiteForm({ ...siteForm, contactName: e.target.value })} className="border border-slate-200 rounded px-2.5 py-2" />
                    <input placeholder="Site Phone" value={siteForm.contactPhone} onChange={(e) => setSiteForm({ ...siteForm, contactPhone: e.target.value })} className="border border-slate-200 rounded px-2.5 py-2" />
                  </div>
                  <button type="submit" className="w-full bg-amber-500 text-slate-950 font-bold py-2 rounded-lg">
                    Add Site
                  </button>
                </form>
              </div>
            </div>

            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Clients & Linked Sites</h3>
              {data?.clients.map((c) => (
                <div key={c.id} className="border border-slate-200 rounded-lg p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-slate-900">{c.name}</div>
                      <div className="text-xs text-slate-500">
                        GSTIN: {c.gstin || "N/A"} • Contact: {c.contactPerson || "-"} ({c.phone || "-"}) • TDS: {c.defaultTdsPercent}%
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {c.sites.map((s) => (
                      <div key={s.id} className="bg-slate-50 border border-slate-200 rounded p-2 text-xs">
                        <div className="font-semibold text-slate-800">{s.name} ({s.code})</div>
                        <div className="text-slate-500">{s.location}</div>
                        <div className="text-[11px] text-slate-500">Site Contact: {s.contactName} • {s.contactPhone} • Retention: {s.retentionPercent}%</div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: VENDORS */}
        {tab === "vendors" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Add Vendor Profile</h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await submitMaster("VENDOR", vendorForm);
                  setVendorForm({ name: "", gstin: "", category: "SPARES", contactPerson: "", phone: "", paymentTermsDays: 45 });
                }}
                className="space-y-2.5 text-xs"
              >
                <input required placeholder="Vendor Name" value={vendorForm.name} onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })} className="w-full border border-slate-200 rounded px-2.5 py-2" />
                <input placeholder="GSTIN" value={vendorForm.gstin} onChange={(e) => setVendorForm({ ...vendorForm, gstin: e.target.value })} className="w-full border border-slate-200 rounded px-2.5 py-2" />
                <select value={vendorForm.category} onChange={(e) => setVendorForm({ ...vendorForm, category: e.target.value })} className="w-full border border-slate-200 rounded px-2.5 py-2">
                  <option value="SPARES">Repairing Tools & Spare Parts</option>
                  <option value="MACHINERY_TOOLS">Machine, Tools & Tackles, Wire</option>
                  <option value="CONSUMABLES">RE500 & Diamond Segments</option>
                  <option value="GENERAL">A to Z Objects</option>
                </select>
                <input placeholder="Contact Person" value={vendorForm.contactPerson} onChange={(e) => setVendorForm({ ...vendorForm, contactPerson: e.target.value })} className="w-full border border-slate-200 rounded px-2.5 py-2" />
                <input placeholder="Phone" value={vendorForm.phone} onChange={(e) => setVendorForm({ ...vendorForm, phone: e.target.value })} className="w-full border border-slate-200 rounded px-2.5 py-2" />
                <button type="submit" className="w-full bg-amber-500 text-slate-950 font-bold py-2 rounded-lg">
                  Save Vendor
                </button>
              </form>
            </div>
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Vendors ({data?.vendors.length || 0})</h3>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 uppercase border-y">
                  <tr>
                    <th className="py-2 px-2">Vendor</th>
                    <th className="py-2 px-2">Category</th>
                    <th className="py-2 px-2">GSTIN</th>
                    <th className="py-2 px-2">Contact</th>
                    <th className="py-2 px-2">Terms</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data?.vendors.map((v) => (
                    <tr key={v.id}>
                      <td className="py-2 px-2 font-semibold">{v.name}</td>
                      <td className="py-2 px-2">{v.category}</td>
                      <td className="py-2 px-2 font-mono">{v.gstin || "-"}</td>
                      <td className="py-2 px-2">{v.contactPerson} ({v.phone})</td>
                      <td className="py-2 px-2">{v.paymentTermsDays} Days</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: COMPANY PROFILES */}
        {tab === "company" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Add Company Profile / GSTIN</h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await submitMaster("COMPANY", companyForm);
                  setCompanyForm({ code: "", name: "", gstin: "", pan: "", stateCode: "27", address: "", bankName: "", accountNo: "", ifsc: "" });
                }}
                className="space-y-2 text-xs"
              >
                <div className="grid grid-cols-2 gap-2">
                  <input required placeholder="Code (CE-MH)" value={companyForm.code} onChange={(e) => setCompanyForm({ ...companyForm, code: e.target.value })} className="border rounded px-2.5 py-2" />
                  <input required placeholder="State Code (27)" value={companyForm.stateCode} onChange={(e) => setCompanyForm({ ...companyForm, stateCode: e.target.value })} className="border rounded px-2.5 py-2" />
                </div>
                <input required placeholder="Legal Company Name" value={companyForm.name} onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <div className="grid grid-cols-2 gap-2">
                  <input placeholder="GSTIN" value={companyForm.gstin} onChange={(e) => setCompanyForm({ ...companyForm, gstin: e.target.value })} className="border rounded px-2.5 py-2" />
                  <input placeholder="PAN" value={companyForm.pan} onChange={(e) => setCompanyForm({ ...companyForm, pan: e.target.value })} className="border rounded px-2.5 py-2" />
                </div>
                <input placeholder="Registered Address" value={companyForm.address} onChange={(e) => setCompanyForm({ ...companyForm, address: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <div className="grid grid-cols-3 gap-2">
                  <input placeholder="Bank" value={companyForm.bankName} onChange={(e) => setCompanyForm({ ...companyForm, bankName: e.target.value })} className="border rounded px-2 py-2" />
                  <input placeholder="A/C No" value={companyForm.accountNo} onChange={(e) => setCompanyForm({ ...companyForm, accountNo: e.target.value })} className="border rounded px-2 py-2" />
                  <input placeholder="IFSC" value={companyForm.ifsc} onChange={(e) => setCompanyForm({ ...companyForm, ifsc: e.target.value })} className="border rounded px-2 py-2" />
                </div>
                <button type="submit" className="w-full bg-amber-500 text-slate-950 font-bold py-2 rounded-lg">
                  Add Company Profile
                </button>
              </form>
            </div>
            <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
              {data?.companies.map((c) => (
                <div key={c.id} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-slate-900">{c.name}</span>
                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">{c.code}</span>
                  </div>
                  <div className="font-mono text-slate-700">GSTIN: {c.gstin || "Unregistered"} | PAN: {c.pan || "-"}</div>
                  <div className="text-slate-500">{c.address}</div>
                  <div className="pt-2 border-t text-slate-600">
                    Bank: {c.bankName} • A/C {c.accountNo} • IFSC {c.ifsc}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: USERS */}
        {tab === "users" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Create User (Admin Only)</h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await submitMaster("USER", userForm);
                  setUserForm({ name: "", email: "", phone: "", password: "", role: "SITE_ENGINEER" });
                }}
                className="space-y-2.5 text-xs"
              >
                <input required placeholder="Full Name" value={userForm.name} onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <input required type="email" placeholder="Email" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <input placeholder="Phone" value={userForm.phone} onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <input required type="password" placeholder="Initial Password" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <select value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value })} className="w-full border rounded px-2.5 py-2">
                  <option value="ADMIN">ADMIN</option>
                  <option value="PROJECT_MANAGER">PROJECT_MANAGER</option>
                  <option value="SITE_ENGINEER">SITE_ENGINEER</option>
                  <option value="ACCOUNTS">ACCOUNTS</option>
                  <option value="OPERATOR">OPERATOR</option>
                </select>
                <button type="submit" className="w-full bg-slate-900 text-white font-semibold py-2 rounded-lg">
                  Create User
                </button>
              </form>
            </div>
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
              <h3 className="text-sm font-bold text-slate-900 mb-3">System Users & Contacts</h3>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 uppercase border-y">
                  <tr>
                    <th className="py-2 px-2">Name</th>
                    <th className="py-2 px-2">Email</th>
                    <th className="py-2 px-2">Phone</th>
                    <th className="py-2 px-2">Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data?.users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2 px-2 font-semibold">{u.name}</td>
                      <td className="py-2 px-2">{u.email}</td>
                      <td className="py-2 px-2">{u.phone || "-"}</td>
                      <td className="py-2 px-2">
                        <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-[10px]">{u.role}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 6: CIRCULARS */}
        {tab === "circulars" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Publish Circular</h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await submitMaster("CIRCULAR", circularForm);
                  setCircularForm({ title: "", message: "", priority: "NORMAL" });
                }}
                className="space-y-2.5 text-xs"
              >
                <input required placeholder="Circular Title" value={circularForm.title} onChange={(e) => setCircularForm({ ...circularForm, title: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <select value={circularForm.priority} onChange={(e) => setCircularForm({ ...circularForm, priority: e.target.value })} className="w-full border rounded px-2.5 py-2">
                  <option value="NORMAL">NORMAL</option>
                  <option value="URGENT">URGENT</option>
                  <option value="INFO">INFO</option>
                </select>
                <textarea required rows={4} placeholder="Circular message for site staff & operators..." value={circularForm.message} onChange={(e) => setCircularForm({ ...circularForm, message: e.target.value })} className="w-full border rounded px-2.5 py-2" />
                <button type="submit" className="w-full bg-amber-500 text-slate-950 font-bold py-2 rounded-lg">
                  Publish to Dashboard
                </button>
              </form>
            </div>
            <div className="lg:col-span-2 space-y-3">
              {data?.circulars.map((c) => (
                <div key={c.id} className="bg-white border border-slate-200 rounded-xl p-4 text-xs">
                  <div className="flex justify-between font-bold text-sm text-slate-900">
                    <span>{c.title}</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-800">{c.priority}</span>
                  </div>
                  <p className="mt-1 text-slate-600">{c.message}</p>
                  <div className="mt-2 text-[11px] text-slate-400">By {c.publishedBy}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
