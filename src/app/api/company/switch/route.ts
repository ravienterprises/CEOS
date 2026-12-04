import { NextRequest, NextResponse } from "next/server";
import { ACTIVE_COMPANY_COOKIE, getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { companyId } = await req.json();
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) return NextResponse.json({ error: "Company not found" }, { status: 404 });

  const res = NextResponse.json({ activeCompanyId: company.id, company });
  res.cookies.set(ACTIVE_COMPANY_COOKIE, company.id, {
    httpOnly: false,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
