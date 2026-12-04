"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  CalendarClock,
  ClipboardCheck,
  ReceiptIndianRupee,
  PackageSearch,
  Landmark,
  Calculator,
  BarChart3,
  Building2,
  LogOut,
  Menu,
  X,
  HardHat,
  ShieldCheck,
} from "lucide-react";

interface Company {
  id: string;
  code: string;
  name: string;
  gstin?: string | null;
}

interface UserInfo {
  id: string;
  name: string;
  email: string;
  role: string;
}

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/schedule", label: "Site / Operator Schedule", icon: CalendarClock },
  { href: "/entry-logs", label: "Entry Logs & Approvals", icon: ClipboardCheck },
  { href: "/billing", label: "Billing (PI/TI/CN/DN)", icon: ReceiptIndianRupee },
  { href: "/procurement", label: "Procurement & Inventory", icon: PackageSearch },
  { href: "/financials", label: "Financials & Payables", icon: Landmark },
  { href: "/estimation", label: "Estimation & Escalation", icon: Calculator },
  { href: "/reports", label: "Reports & Costing", icon: BarChart3 },
  { href: "/masters", label: "Master Profiles", icon: Building2 },
];

export function AppShell({
  children,
  title,
  subtitle,
}: {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<UserInfo | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [activeCompanyId, setActiveCompanyId] = useState<string>("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data) => {
        if (!data.user) {
          router.push("/login");
          return;
        }
        setUser(data.user);
        setCompanies(data.companies || []);
        setActiveCompanyId(data.activeCompanyId || "");
        setLoading(false);
      })
      .catch(() => {
        router.push("/login");
      });
  }, [router]);

  async function handleCompanyChange(companyId: string) {
    setActiveCompanyId(companyId);
    await fetch("/api/company/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyId }),
    });
    window.location.reload();
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#14213D] text-[#F4EDE0]">
        <div className="flex flex-col items-center gap-3">
          <HardHat className="w-10 h-10 text-[#FF685B] animate-pulse" />
          <p className="text-sm font-medium tracking-wide">
            Loading CEOS — Chanarma Enterprises...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#14213D] text-[#F4EDE0]">
      {/* Sidebar Desktop (60% Navy Dominant + 30% Cream Text + 10% Coral Active) */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 w-64 bg-[#0E172B] text-[#F4EDE0] border-r border-[#2A3E6B] flex flex-col transition-transform duration-200 lg:translate-x-0 lg:static ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="p-4 border-b border-[#2A3E6B] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#FF685B] text-[#14213D] flex items-center justify-center font-black text-base shadow-[0_6px_18px_-2px_rgba(255,104,91,0.65)]">
              CE
            </div>
            <div>
              <div className="font-bold text-[#F4EDE0] leading-tight tracking-tight">
                CEOS ERP
              </div>
              <div className="text-[11px] text-[#FF685B] font-semibold">
                Chanarma Enterprises
              </div>
            </div>
          </div>
          <button
            className="lg:hidden text-[#F4EDE0]/70 hover:text-[#FF685B]"
            onClick={() => setMobileOpen(false)}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Multi-Company Switcher */}
        <div className="p-3 border-b border-[#2A3E6B]/80">
          <label className="block text-[10px] uppercase tracking-wider text-[#F4EDE0]/65 mb-1 font-semibold">
            Active Company / GSTIN
          </label>
          <select
            value={activeCompanyId}
            onChange={(e) => handleCompanyChange(e.target.value)}
            className="w-full bg-[#1C2D52] border border-[#2A3E6B] rounded-md px-2.5 py-1.5 text-xs text-[#F4EDE0] focus:outline-none focus:border-[#FF685B]"
          >
            {companies.map((c) => (
              <option key={c.id} value={c.id} className="bg-[#14213D] text-[#F4EDE0]">
                {c.name} ({c.code})
              </option>
            ))}
          </select>
        </div>

        <nav className="flex-1 overflow-y-auto p-2.5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                  active
                    ? "bg-[#FF685B] text-[#14213D] font-bold shadow-[0_6px_20px_-4px_rgba(255,104,91,0.7)]"
                    : "text-[#F4EDE0]/85 hover:bg-[#1C2D52] hover:text-[#F4EDE0]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#2A3E6B] bg-[#14213D]/80">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#F4EDE0] truncate">
                {user?.name}
              </div>
              <div className="flex items-center gap-1 text-[10px] text-[#FF685B] font-semibold">
                <ShieldCheck className="w-3 h-3" />
                <span>{user?.role}</span>
              </div>
            </div>
            <button
              onClick={handleLogout}
              title="Logout"
              className="p-1.5 rounded-md text-[#F4EDE0]/70 hover:text-[#FF685B] hover:bg-[#1C2D52]"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content (60% Navy Canvas framing 30% Cream Operational Cards + 10% Coral Accents) */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#14213D]">
        <header className="no-print sticky top-0 z-30 bg-[#14213D]/95 backdrop-blur border-b border-[#2A3E6B] px-4 lg:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-md border border-[#2A3E6B] text-[#F4EDE0]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base lg:text-lg font-bold text-[#F4EDE0] truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs text-[#F4EDE0]/70 truncate">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs">
            <span className="px-3 py-1 rounded-full bg-[#F4EDE0] text-[#14213D] border border-[#FF685B]/60 font-bold shadow-[0_4px_14px_-4px_rgba(255,104,91,0.55)]">
              {companies.find((c) => c.id === activeCompanyId)?.gstin || "GST Ready"}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto text-[#14213D]">
          {children}
        </main>
      </div>
    </div>
  );
}
