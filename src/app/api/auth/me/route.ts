import { NextResponse } from "next/server";
import { getSessionUser, getActiveCompanyId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ user: null, companies: [], activeCompanyId: null }, { status: 200 });
  }
  const companies = await prisma.company.findMany({ orderBy: { createdAt: "asc" } });
  const activeCompanyId = await getActiveCompanyId(user);
  return NextResponse.json({ user, companies, activeCompanyId });
}
