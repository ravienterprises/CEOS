import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";

export const SESSION_COOKIE = "ceos_session";
export const ACTIVE_COMPANY_COOKIE = "ceos_company";

export const OPS_ROLES = ["ADMIN", "PROJECT_MANAGER", "SITE_ENGINEER"] as const;
export const FINANCE_ROLES = ["ADMIN", "ACCOUNTS"] as const;
export const MANAGEMENT_ROLES = ["ADMIN", "PROJECT_MANAGER", "ACCOUNTS"] as const;
export const PROCUREMENT_ROLES = ["ADMIN", "PROJECT_MANAGER", "SITE_ENGINEER", "ACCOUNTS"] as const;

function getJwtSecret(): Uint8Array {
  const raw = process.env.AUTH_SECRET;
  if (!raw && process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET environment variable must be configured in production.");
  }
  return new TextEncoder().encode(
    raw || "ceos-chanarma-enterprises-dev-only-secret"
  );
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: string;
  linkedWorkerId?: string | null;
  defaultCompanyId?: string | null;
}

export function requireRole(
  user: SessionUser,
  allowedRoles: readonly string[],
  actionLabel = "perform this action"
): NextResponse | null {
  if (!allowedRoles.includes(user.role)) {
    return NextResponse.json(
      { error: `Forbidden: role ${user.role} is not permitted to ${actionLabel}.` },
      { status: 403 }
    );
  }
  return null;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function signSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    sub: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    linkedWorkerId: user.linkedWorkerId ?? null,
    defaultCompanyId: user.defaultCompanyId ?? null,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload.sub || !payload.email) return null;
    return {
      id: String(payload.sub),
      name: String(payload.name || ""),
      email: String(payload.email),
      role: String(payload.role || "SITE_ENGINEER"),
      linkedWorkerId: payload.linkedWorkerId ? String(payload.linkedWorkerId) : null,
      defaultCompanyId: payload.defaultCompanyId ? String(payload.defaultCompanyId) : null,
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function getActiveCompanyId(session?: SessionUser | null): Promise<string> {
  const cookieStore = await cookies();
  const fromCookie = cookieStore.get(ACTIVE_COMPANY_COOKIE)?.value;
  if (fromCookie) {
    const exists = await prisma.company.findUnique({ where: { id: fromCookie } });
    if (exists) return exists.id;
  }
  if (session?.defaultCompanyId) {
    const exists = await prisma.company.findUnique({ where: { id: session.defaultCompanyId } });
    if (exists) return exists.id;
  }
  const first = await prisma.company.findFirst({ orderBy: { createdAt: "asc" } });
  return first?.id || "";
}
