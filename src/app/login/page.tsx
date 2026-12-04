"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { HardHat, Lock, Mail, ArrowRight } from "lucide-react";

const DEMO_USERS = [
  { label: "Admin (Ravi Chanarma)", email: "admin@chanarma.in", pass: "admin123" },
  { label: "Project Manager (Suresh)", email: "pm@chanarma.in", pass: "pm123" },
  { label: "Site Engineer (Vikram)", email: "site@chanarma.in", pass: "site123" },
  { label: "Accounts (Priya)", email: "accounts@chanarma.in", pass: "acc123" },
  { label: "Operator (Ajay)", email: "ajay@chanarma.in", pass: "op123" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@chanarma.in");
  const [password, setPassword] = useState("admin123");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid credentials");
        setLoading(false);
        return;
      }
      router.push("/");
    } catch {
      setError("Network error while signing in");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#14213D] flex items-center justify-center p-4 relative overflow-hidden">
      {/* Subtle architectural glow in background */}
      <div
        className="pointer-events-none absolute -top-32 -right-32 w-96 h-96 rounded-full opacity-20 blur-3xl"
        style={{ background: "#FF685B" }}
      />
      <div
        className="pointer-events-none absolute -bottom-32 -left-32 w-96 h-96 rounded-full opacity-15 blur-3xl"
        style={{ background: "#F4EDE0" }}
      />

      {/* 30% Warm Cream Surface Card on 60% Navy Backdrop with 10% Coral Accents */}
      <div className="relative w-full max-w-md bg-[#F4EDE0] border-2 border-[#D8CCB6] rounded-2xl shadow-[0_24px_60px_-15px_rgba(0,0,0,0.6)] p-6 sm:p-8 text-[#14213D]">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-xl bg-[#14213D] text-[#FF685B] flex items-center justify-center shadow-[0_8px_22px_-4px_rgba(255,104,91,0.55)]">
            <HardHat className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-[#14213D]">
              CEOS Operational ERP
            </h1>
            <p className="text-xs text-[#D94336] font-bold">
              Chanarma Enterprises — Civil & Core Cutting Ops
            </p>
          </div>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#14213D] mb-1">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#14213D]/60 absolute left-3 top-2.5" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-[#FAF6EE] border border-[#D2C5AD] rounded-lg pl-9 pr-3 py-2 text-sm text-[#14213D] focus:outline-none focus:border-[#FF685B]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#14213D] mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#14213D]/60 absolute left-3 top-2.5" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-[#FAF6EE] border border-[#D2C5AD] rounded-lg pl-9 pr-3 py-2 text-sm text-[#14213D] focus:outline-none focus:border-[#FF685B]"
              />
            </div>
          </div>

          {error && (
            <div className="p-2.5 rounded-lg bg-[#FF685B]/15 border border-[#FF685B] text-[#14213D] text-xs font-semibold">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#FF685B] hover:bg-[#FF7D72] text-[#14213D] font-extrabold py-2.5 rounded-lg text-sm flex items-center justify-center gap-2 transition-all shadow-[0_8px_24px_-4px_rgba(255,104,91,0.7)] disabled:opacity-50"
          >
            <span>{loading ? "Signing in..." : "Sign In to CEOS"}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#D8CCB6]">
          <p className="text-[11px] uppercase tracking-wider text-[#14213D]/70 font-bold mb-2">
            Quick Role Switcher (Demo Accounts)
          </p>
          <div className="grid grid-cols-1 gap-1.5">
            {DEMO_USERS.map((u) => (
              <button
                key={u.email}
                type="button"
                onClick={() => {
                  setEmail(u.email);
                  setPassword(u.pass);
                }}
                className="text-left px-3 py-1.5 rounded-lg bg-[#14213D] hover:bg-[#1C2D52] border border-[#2A3E6B] text-xs flex items-center justify-between text-[#F4EDE0] transition-colors"
              >
                <span className="font-medium">{u.label}</span>
                <span className="text-[10px] text-[#FF685B] font-mono font-bold">
                  {u.email}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
