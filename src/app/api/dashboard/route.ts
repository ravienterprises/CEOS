import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser, getActiveCompanyId } from "@/lib/auth";
import { computeCountdownDays } from "@/lib/domain";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const companyId = await getActiveCompanyId(user);
  const search = (req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
  const todayStr = new Date().toISOString().slice(0, 10);
  const monthPrefix = todayStr.slice(0, 7);

  const [
    activeSites,
    todaySchedules,
    products,
    machines,
    advancesMonth,
    pendingInputs,
    pendingWorkDone,
    pendingPayables,
    purchaseBills,
    cheques,
    circulars,
    billingDocs,
    workers,
    workOrders,
  ] = await Promise.all([
    prisma.site.findMany({
      where: { companyId, status: "ACTIVE" },
      include: { client: true },
    }),
    prisma.dailyScheduleEntry.findMany({
      where: { companyId, date: todayStr },
      include: { worker: true, site: true, workOrder: true },
    }),
    prisma.product.findMany({ where: { companyId } }),
    prisma.machine.findMany({ where: { companyId } }),
    prisma.workerAdvance.findMany({
      where: { companyId, date: { startsWith: monthPrefix } },
      include: { worker: true },
    }),
    prisma.operatorInputSubmission.findMany({
      where: { companyId, approvalStatus: "PENDING" },
      include: { worker: true },
    }),
    prisma.dailyWorkDone.findMany({
      where: { companyId, isSavedToSummary: false },
      include: { operator: true, site: true },
    }),
    prisma.payableRequest.findMany({
      where: { companyId, approvalStatus: "PENDING_ADMIN" },
    }),
    prisma.purchaseBill.findMany({
      where: { companyId, reconcileStatus: { not: "RECONCILED" } },
      include: { vendor: true },
    }),
    prisma.chequeReceipt.findMany({
      where: { companyId, claimStatus: { in: ["RECEIVED", "DEPOSITED"] } },
      include: { billingDocument: true },
    }),
    prisma.circular.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.billingDocument.findMany({
      where: { companyId },
      include: { client: true, site: true },
      orderBy: { docDate: "desc" },
    }),
    prisma.worker.findMany({ where: { companyId } }),
    prisma.workOrder.findMany({ where: { companyId }, include: { client: true, site: true } }),
  ]);

  const lowStockProducts = products.filter((p) => p.currentStock <= p.reorderLevel);
  const advanceDisbursedTotal = advancesMonth
    .filter((a) => a.paidStatus === "PAID")
    .reduce((acc, a) => acc + a.amount, 0);
  const advancePendingApproval = advancesMonth
    .filter((a) => a.approvalStatus === "PENDING_ADMIN")
    .reduce((acc, a) => acc + a.amount, 0);

  const billsCountdown = purchaseBills.map((b) => ({
    id: b.id,
    billNo: b.billNo,
    vendorName: b.vendor.name,
    dueDate: b.dueDate,
    totalAmount: b.totalAmount,
    daysLeft: computeCountdownDays(b.dueDate, todayStr),
  }));

  const chequesCountdown = cheques.map((c) => ({
    id: c.id,
    chequeNo: c.chequeNo,
    bankName: c.bankName,
    chequeDate: c.chequeDate,
    amount: c.amount,
    docNo: c.billingDocument.docNo,
    daysLeft: computeCountdownDays(c.chequeDate, todayStr),
  }));

  const totalOutstanding = billingDocs
    .filter((d) => d.docCategory !== "CN" && d.docCategory !== "PI")
    .reduce((acc, d) => acc + d.balanceOutstanding, 0);

  // Global search results if query provided
  const searchResults = search
    ? {
        sites: activeSites.filter(
          (s) =>
            s.name.toLowerCase().includes(search) ||
            s.code.toLowerCase().includes(search) ||
            (s.location || "").toLowerCase().includes(search)
        ),
        workers: workers.filter(
          (w) =>
            w.fullName.toLowerCase().includes(search) ||
            w.empCode.toLowerCase().includes(search) ||
            w.skills.toLowerCase().includes(search)
        ),
        workOrders: workOrders.filter(
          (w) =>
            w.woNo.toLowerCase().includes(search) || w.title.toLowerCase().includes(search)
        ),
        invoices: billingDocs.filter(
          (d) =>
            d.docNo.toLowerCase().includes(search) ||
            d.client.name.toLowerCase().includes(search)
        ),
        products: products.filter(
          (p) =>
            p.name.toLowerCase().includes(search) || p.sku.toLowerCase().includes(search)
        ),
      }
    : null;

  return NextResponse.json({
    todayStr,
    summary: {
      activeSitesCount: activeSites.length,
      deployedOperatorsToday: todaySchedules.length,
      lowStockCount: lowStockProducts.length,
      machinesAtSite: machines.filter((m) => m.currentStatus === "AT_SITE").length,
      machinesRepairing: machines.filter((m) => m.currentStatus === "REPAIRING").length,
      machinesOffice: machines.filter((m) => m.currentStatus === "OFFICE").length,
      advanceDisbursedTotal,
      advancePendingApproval,
      pendingInputsCount: pendingInputs.length,
      pendingWorkDoneCount: pendingWorkDone.length,
      pendingPayablesCount: pendingPayables.length,
      totalOutstanding,
    },
    activeSites,
    todaySchedules,
    lowStockProducts,
    machines,
    pendingInputs,
    pendingWorkDone,
    pendingPayables,
    billsCountdown,
    chequesCountdown,
    circulars,
    searchResults,
  });
}
