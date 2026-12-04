export type AttendanceStatus = "PRESENT" | "HALF_DAY" | "ABSENT";

export const WORK_TYPES = [
  "Core Cutting",
  "Hilti",
  "Only Drilling",
  "Breaker with Operator",
  "Breaking / Pile Breaking",
  "Upfront",
  "Hand Cutter",
] as const;

export const WORK_STATUSES = [
  "MACHINE_DEPLOY",
  "WORK_STARTED",
  "ON_PROGRESS",
  "WORK_DONE",
  "HOLD_CLIENT_FAULT",
  "HOLD_OPERATOR_UNAVAILABLE",
] as const;

export const LOGISTICS_STATUSES = [
  "SEND_TO_SITE",
  "RETURN_TO_OFFICE",
  "SITE_TO_SITE",
  "SITE_TO_REPAIRING",
  "REPAIR_TO_SITE",
  "REPAIR_TO_OFFICE",
] as const;

/**
 * Parse "HH:MM" into minutes from 00:00.
 * Treats "00:00" as 24:00 (1440) when used as endTime after a daytime start.
 */
export function timeToMinutes(hhmm: string, isEndTime = false): number {
  const [hStr, mStr] = (hhmm || "09:00").split(":");
  const h = Number(hStr) || 0;
  const m = Number(mStr) || 0;
  if (isEndTime && h === 0 && m === 0) return 24 * 60;
  return h * 60 + m;
}

/**
 * Chanarma Enterprises shift multiplier rule:
 * - ABSENT => 0
 * - HALF_DAY => 0.5
 * - PRESENT:
 *   - 09:00 to 18:00 (end <= 18:00) => 1.0x single shift
 *   - Till 21:00 (18:01 to 21:00) => 1.5x
 *   - Till 00:00 (21:01 to 24:00) => 2.0x
 */
export function computeShiftFactor(
  startTime: string,
  endTime: string,
  attendance: AttendanceStatus | string
): number {
  if (attendance === "ABSENT") return 0;
  if (attendance === "HALF_DAY") return 0.5;

  const endMins = timeToMinutes(endTime, true);
  const startMins = timeToMinutes(startTime, false);
  const sixPm = 18 * 60; // 1080
  const ninePm = 21 * 60; // 1260

  if (endMins <= sixPm && endMins - startMins <= 9 * 60) {
    return 1.0;
  }
  if (endMins <= ninePm) {
    return 1.5;
  }
  return 2.0;
}

/**
 * Returns remaining days until targetDateStr (YYYY-MM-DD).
 * Positive => days left; 0 => due today; Negative => overdue days.
 */
export function computeCountdownDays(
  targetDateStr: string,
  referenceDateStr: string = new Date().toISOString().slice(0, 10)
): number {
  const target = new Date(`${targetDateStr}T00:00:00Z`).getTime();
  const ref = new Date(`${referenceDateStr}T00:00:00Z`).getTime();
  if (Number.isNaN(target) || Number.isNaN(ref)) return 0;
  return Math.round((target - ref) / (1000 * 60 * 60 * 24));
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const dt = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/**
 * Applies a Credit Note (CN) strictly against an existing invoice.
 * Reduces netEffectiveValue and balanceOutstanding by cnAmount.
 */
export function applyCreditNoteMath(
  invoice: {
    grossTotal: number;
    cnAppliedDeduction: number;
    tdsDeducted: number;
    retentionHeld: number;
    amountCollected: number;
  },
  cnAmount: number
) {
  if (cnAmount <= 0) {
    throw new Error("Credit Note amount must be greater than zero.");
  }
  const currentNetEffective = invoice.grossTotal - invoice.cnAppliedDeduction;
  if (cnAmount > currentNetEffective + 0.01) {
    throw new Error(
      `Credit Note (₹${cnAmount.toFixed(2)}) exceeds remaining invoice value (₹${currentNetEffective.toFixed(2)}).`
    );
  }
  const newCnApplied = Number((invoice.cnAppliedDeduction + cnAmount).toFixed(2));
  const newNetEffective = Number(Math.max(0, invoice.grossTotal - newCnApplied).toFixed(2));
  const newBalance = Number(
    Math.max(
      0,
      newNetEffective - invoice.tdsDeducted - invoice.retentionHeld - invoice.amountCollected
    ).toFixed(2)
  );
  const newStatus =
    newNetEffective <= 0.01
      ? "ADJUSTED_BY_CN"
      : newBalance <= 0.01
      ? "PAID"
      : invoice.amountCollected > 0
      ? "PARTIALLY_PAID"
      : "ISSUED";

  return {
    cnAppliedDeduction: newCnApplied,
    netEffectiveValue: newNetEffective,
    balanceOutstanding: newBalance,
    status: newStatus,
  };
}

/**
 * Diamond Segments Consumption Estimation for Core Cutting / Sawing.
 */
export function calcDiamondSegments(params: {
  holeDiaMm: number;
  totalDepthMtr: number;
  concreteGrade: "M20" | "M25" | "M30" | "M40_HEAVY_REBAR";
  segmentCostPerPiece: number;
}) {
  const segmentsPerBit = Math.max(4, Math.round((Math.PI * params.holeDiaMm) / 38));
  const gradeFactor =
    params.concreteGrade === "M40_HEAVY_REBAR"
      ? 1.45
      : params.concreteGrade === "M30"
      ? 1.2
      : params.concreteGrade === "M25"
      ? 1.05
      : 1.0;

  // Approx 12 running meters per segment set life in standard RCC, adjusted for grade
  const bitLifeMtr = 12 / gradeFactor;
  const setsNeeded = Math.max(0.1, Number((params.totalDepthMtr / bitLifeMtr).toFixed(2)));
  const totalSegments = Math.ceil(setsNeeded * segmentsPerBit);
  const estimatedCost = Number((totalSegments * params.segmentCostPerPiece).toFixed(2));

  return {
    segmentsPerBit,
    setsNeeded,
    totalSegments,
    estimatedCost,
  };
}

/**
 * Hilti HIT-RE 500 Chemical Anchor Consumption Calculator.
 * Annular volume = PI * ((holeDia/2)^2 - (rebarDia/2)^2) * embedDepth (in mm^3 -> ml).
 */
export function calcRe500Consumption(params: {
  rebarDiaMm: number;
  holeDiaMm: number;
  embedDepthMm: number;
  anchorCount: number;
  wastagePercent: number;
  cartridgeVolumeMl?: number; // default 500 ml
  costPerCartridge: number;
}) {
  const holeR = params.holeDiaMm / 2;
  const rebarR = params.rebarDiaMm / 2;
  if (holeR <= rebarR) {
    throw new Error("Hole diameter must be greater than rebar diameter.");
  }
  const annularAreaMm2 = Math.PI * (holeR * holeR - rebarR * rebarR);
  const mlPerHole = (annularAreaMm2 * params.embedDepthMm) / 1000;
  const fillFactor = 1.15; // standard Hilti overfill factor
  const wastageFactor = 1 + (params.wastagePercent || 0) / 100;
  const totalMl = Number(
    (mlPerHole * params.anchorCount * fillFactor * wastageFactor).toFixed(2)
  );
  const cartridgeVol = params.cartridgeVolumeMl || 500;
  const cartridgesRequired = Math.ceil(totalMl / cartridgeVol);
  const estimatedCost = Number((cartridgesRequired * params.costPerCartridge).toFixed(2));

  return {
    mlPerHole: Number(mlPerHole.toFixed(2)),
    totalMl,
    cartridgesRequired,
    estimatedCost,
  };
}

/**
 * Site Profitability Report: Work Done Revenue minus Site Costing.
 */
export function calcSiteProfitability(params: {
  workDoneRevenue: number;
  operatorWages: number;
  helperWages: number;
  additionalTravelCost: number;
  repairCost: number;
  materialConsumptionCost: number;
}) {
  const totalCost = Number(
    (
      params.operatorWages +
      params.helperWages +
      params.additionalTravelCost +
      params.repairCost +
      params.materialConsumptionCost
    ).toFixed(2)
  );
  const netProfit = Number((params.workDoneRevenue - totalCost).toFixed(2));
  const marginPercent =
    params.workDoneRevenue > 0
      ? Number(((netProfit / params.workDoneRevenue) * 100).toFixed(2))
      : 0;

  return {
    revenue: Number(params.workDoneRevenue.toFixed(2)),
    totalCost,
    netProfit,
    marginPercent,
    isProfitable: netProfit >= 0,
  };
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount || 0);
}

/**
 * Generates collision-safe sequential document numbers from existing numbers
 * (e.g. ["CE/TI/26-27/001", "CE/TI/26-27/004"] -> "CE/TI/26-27/005").
 */
export function nextSequenceNumber(
  prefix: string,
  existingNumbers: string[],
  padLength = 3
): string {
  let maxSeq = 0;
  for (const num of existingNumbers) {
    const match = num.match(/(\d+)$/);
    if (match) {
      const val = Number(match[1]);
      if (val > maxSeq) maxSeq = val;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(padLength, "0")}`;
}

export const WORK_FORMAT_TEMPLATES: Record<string, string[]> = {
  "Core Cutting": ["Diameter (mm)", "Depth (mm)", "No. of Cores", "Diamond Segments Used"],
  Hilti: ["Rebar Dia (mm)", "Hole Dia (mm)", "Depth (mm)", "Anchors (Nos)", "RE500 Tubes Used"],
  "Only Drilling": ["Bit Dia (mm)", "Depth (mm)", "No. of Holes"],
  "Breaker with Operator": ["Machine Code", "Hours Run", "Area / Vol (Sq.m / Cu.m)"],
  "Breaking / Pile Breaking": ["Pile Dia (mm)", "Pile Count", "Height Cut (m)"],
  Upfront: ["Length (m)", "Depth (mm)", "Area (Sq.m)", "Wire / Blade Used (m)"],
  "Hand Cutter": ["Cutting Length (Rmt)", "Depth (mm)", "Blades Used"],
};
