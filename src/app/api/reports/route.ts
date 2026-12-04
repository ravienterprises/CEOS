import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser, getActiveCompanyId } from "@/lib/auth";
import { computeCountdownDays } from "@/lib/domain";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const companyId = await getActiveCompanyId(user);
  const todayStr = new Date().toISOString().slice(0, 10);

  const [
    products,
    movements,
    purchaseBills,
    sites,
    schedules,
    billingDocs,
    repairs,
    workDone,
  ] = await Promise.all([
    prisma.product.findMany({ where: { companyId }, orderBy: { name: "asc" } }),
    prisma.stockMovement.findMany({ where: { companyId } }),
    prisma.purchaseBill.findMany({
      where: { companyId },
      include: { vendor: true },
      orderBy: { billDate: "desc" },
    }),
    prisma.site.findMany({ where: { companyId }, include: { client: true } }),
    prisma.dailyScheduleEntry.findMany({
      where: { companyId },
      include: { worker: true },
    }),
    prisma.billingDocument.findMany({
      where: { companyId, docCategory: { notIn: ["CN", "PI"] } },
      include: { client: true, site: true },
    }),
    prisma.repairingUtilization.findMany({
      where: { companyId },
      include: { machine: true },
      orderBy: { date: "desc" },
    }),
    prisma.dailyWorkDone.findMany({ where: { companyId } }),
  ]);

  // 1. Product-wise Inwards & Outwards
  const productInOut = products.map((p) => {
    const pMoves = movements.filter((m) => m.productId === p.id);
    const totalInward = pMoves
      .filter((m) => m.direction === "INWARD")
      .reduce((s, m) => s + m.qty, 0);
    const totalOutward = pMoves
      .filter((m) => m.direction === "OUTWARD")
      .reduce((s, m) => s + m.qty, 0);
    return {
      ...p,
      totalInward,
      totalOutward,
      stockValue: Number((p.currentStock * p.avgCost).toFixed(2)),
    };
  });

  // 2. Purchase bill-wise Payable / Reconcile
  const purchasePayableReport = purchaseBills.map((b) => ({
    ...b,
    vendorName: b.vendor.name,
    balanceDue: Number((b.totalAmount - b.paidAmount).toFixed(2)),
    daysLeft: computeCountdownDays(b.dueDate, todayStr),
  }));

  // 3. Site-wise Costing (Operator charges + Travelling/Additional charges + Repairing)
  const siteCosting = sites.map((st) => {
    const scList = schedules.filter((s) => s.siteId === st.id);
    const operatorCharges = scList.reduce(
      (s, sc) => s + sc.shiftFactor * sc.worker.baseShiftWage,
      0
    );
    const additionalCharges = scList.reduce((s, sc) => s + sc.additionalCost, 0);
    const repairCost = repairs
      .filter((r) => r.siteId === st.id)
      .reduce((s, r) => s + r.totalRepairCost, 0);
    const workRevenue = workDone
      .filter((w) => w.siteId === st.id)
      .reduce((s, w) => s + w.computedRevenue, 0);
    const totalCost = Math.round(operatorCharges + additionalCharges + repairCost);
    return {
      site: st,
      shiftsCount: Number(scList.reduce((s, sc) => s + sc.shiftFactor, 0).toFixed(2)),
      operatorCharges: Math.round(operatorCharges),
      additionalCharges: Math.round(additionalCharges),
      repairCost: Math.round(repairCost),
      totalCost,
      workRevenue: Math.round(workRevenue),
      margin: Math.round(workRevenue - totalCost),
    };
  });

  // 4. Monthly Revenue by Client / Site
  const revMap = new Map<
    string,
    { month: string; clientName: string; siteName: string; billed: number; collected: number }
  >();
  for (const d of billingDocs) {
    const month = d.docDate.slice(0, 7);
    const key = `${month}__${d.clientId}__${d.siteId}`;
    const curr = revMap.get(key) || {
      month,
      clientName: d.client.name,
      siteName: d.site.name,
      billed: 0,
      collected: 0,
    };
    curr.billed += d.netEffectiveValue;
    curr.collected += d.amountCollected;
    revMap.set(key, curr);
  }
  const monthlyRevenue = Array.from(revMap.values());

  // 5. Repairing Cost & Summary
  const repairSummary = {
    totalIncidents: repairs.length,
    totalSparesCost: repairs.reduce((s, r) => s + r.sparesCost, 0),
    totalLaborCost: repairs.reduce((s, r) => s + r.laborCharge, 0),
    grandRepairCost: repairs.reduce((s, r) => s + r.totalRepairCost, 0),
    items: repairs,
  };

  return NextResponse.json({
    productInOut,
    purchasePayableReport,
    siteCosting,
    monthlyRevenue,
    repairSummary,
  });
}
