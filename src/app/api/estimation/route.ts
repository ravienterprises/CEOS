import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser, getActiveCompanyId } from "@/lib/auth";
import {
  calcDiamondSegments,
  calcRe500Consumption,
  calcSiteProfitability,
} from "@/lib/domain";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const companyId = await getActiveCompanyId(user);

  const [sheets, sites, clients, workDone, schedules, repairs] = await Promise.all([
    prisma.estimationSheet.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.site.findMany({ where: { companyId }, include: { client: true } }),
    prisma.client.findMany({ where: { companyId } }),
    prisma.dailyWorkDone.findMany({
      where: { companyId },
      include: { operator: true, site: true },
    }),
    prisma.dailyScheduleEntry.findMany({
      where: { companyId },
      include: { worker: true },
    }),
    prisma.repairingUtilization.findMany({ where: { companyId } }),
  ]);

  // Build Site-wise Profitability Report based on Work Done Quantities uploaded vs Site Costing
  const workers = await prisma.worker.findMany({ where: { companyId } });
  const workerMap = new Map(workers.map((w) => [w.id, w]));

  const siteProfitability = sites.map((site) => {
    const siteWork = workDone.filter((w) => w.siteId === site.id);
    const siteSched = schedules.filter((s) => s.siteId === site.id);
    const siteRepairs = repairs.filter((r) => r.siteId === site.id);

    const workDoneRevenue = siteWork.reduce((s, w) => s + w.computedRevenue, 0);
    const operatorWages = siteSched.reduce(
      (s, sc) => s + sc.shiftFactor * sc.worker.baseShiftWage,
      0
    );
    const additionalTravelCost = siteSched.reduce((s, sc) => s + sc.additionalCost, 0);

    // Paired helper wages estimate (1 shift per work done pairing)
    let helperWages = 0;
    for (const wd of siteWork) {
      const helperIds: string[] = JSON.parse(wd.pairedHelperIdsJson || "[]");
      for (const hId of helperIds) {
        const hw = workerMap.get(hId);
        if (hw) helperWages += hw.baseShiftWage;
      }
    }

    const repairCost = siteRepairs.reduce((s, r) => s + r.totalRepairCost, 0);
    const prof = calcSiteProfitability({
      workDoneRevenue,
      operatorWages,
      helperWages,
      additionalTravelCost,
      repairCost,
      materialConsumptionCost: 0,
    });

    return {
      site,
      workCount: siteWork.length,
      operatorWages: Math.round(operatorWages),
      helperWages: Math.round(helperWages),
      additionalTravelCost: Math.round(additionalTravelCost),
      repairCost: Math.round(repairCost),
      ...prof,
    };
  });

  // 3-Month Running Estimation projection based on current monthly run rate
  const totalSiteRev = siteProfitability.reduce((s, p) => s + p.revenue, 0);
  const totalSiteCost = siteProfitability.reduce((s, p) => s + p.totalCost, 0);
  const threeMonthRunning = [1, 2, 3].map((m) => ({
    monthLabel: `Month +${m}`,
    projectedRevenue: Math.round(totalSiteRev * (1 + m * 0.08)),
    projectedCost: Math.round(totalSiteCost * (1 + m * 0.05)),
    projectedProfit: Math.round(
      totalSiteRev * (1 + m * 0.08) - totalSiteCost * (1 + m * 0.05)
    ),
  }));

  return NextResponse.json({
    sheets,
    sites,
    clients,
    siteProfitability,
    threeMonthRunning,
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const companyId = await getActiveCompanyId(user);
  const body = await req.json();
  const { type } = body;

  try {
    let calculatedQty = 0;
    let estimatedCost = 0;
    let quotedRevenue = Number(body.quotedRevenue || 0);
    let calcDetails: unknown = {};

    if (type === "DIAMOND_SEGMENTS") {
      const res = calcDiamondSegments({
        holeDiaMm: Number(body.holeDiaMm || 110),
        totalDepthMtr: Number(body.totalDepthMtr || 30),
        concreteGrade: body.concreteGrade || "M30",
        segmentCostPerPiece: Number(body.segmentCostPerPiece || 145),
      });
      calculatedQty = res.totalSegments;
      estimatedCost = res.estimatedCost;
      calcDetails = res;
    } else if (type === "RE500_CONSUMPTION") {
      const res = calcRe500Consumption({
        rebarDiaMm: Number(body.rebarDiaMm || 16),
        holeDiaMm: Number(body.holeDiaMm || 20),
        embedDepthMm: Number(body.embedDepthMm || 160),
        anchorCount: Number(body.anchorCount || 100),
        wastagePercent: Number(body.wastagePercent || 10),
        costPerCartridge: Number(body.costPerCartridge || 1650),
      });
      calculatedQty = res.cartridgesRequired;
      estimatedCost = res.estimatedCost;
      calcDetails = res;
    } else if (type === "SERVICES_CALC") {
      const qty = Number(body.qty || 1);
      const rate = Number(body.rate || 850);
      const mobilization = Number(body.mobilization || 0);
      const laborCost = Number(body.laborCost || 0);
      calculatedQty = qty;
      estimatedCost = mobilization + laborCost;
      quotedRevenue = qty * rate;
      calcDetails = { qty, rate, mobilization, laborCost, quotedRevenue };
    }

    const saved = await prisma.estimationSheet.create({
      data: {
        companyId,
        siteId: body.siteId || null,
        clientId: body.clientId || null,
        type,
        title: body.title || `${type} Estimation`,
        inputsJson: JSON.stringify({ ...body, calcDetails }),
        calculatedQty,
        estimatedCost,
        quotedRevenue,
        createdById: user.id,
      },
    });

    return NextResponse.json({ record: saved, calcDetails });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Estimation error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
