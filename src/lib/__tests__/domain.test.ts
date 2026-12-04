import { describe, expect, it } from "vitest";
import {
  computeShiftFactor,
  computeCountdownDays,
  addDaysToDateStr,
  applyCreditNoteMath,
  calcDiamondSegments,
  calcRe500Consumption,
  calcSiteProfitability,
  nextSequenceNumber,
} from "../domain";

describe("CEOS Domain Business Rules", () => {
  it("calculates operator shift multipliers (1x, 1.5x till 9PM, 2x till 12AM)", () => {
    expect(computeShiftFactor("09:00", "18:00", "PRESENT")).toBe(1.0);
    expect(computeShiftFactor("09:00", "20:30", "PRESENT")).toBe(1.5);
    expect(computeShiftFactor("09:00", "21:00", "PRESENT")).toBe(1.5);
    expect(computeShiftFactor("09:00", "23:30", "PRESENT")).toBe(2.0);
    expect(computeShiftFactor("09:00", "00:00", "PRESENT")).toBe(2.0);
    expect(computeShiftFactor("09:00", "13:30", "HALF_DAY")).toBe(0.5);
    expect(computeShiftFactor("09:00", "18:00", "ABSENT")).toBe(0);
  });

  it("computes 45-day purchase bill and cheque maturity countdowns", () => {
    const due = addDaysToDateStr("2026-11-01", 45);
    expect(due).toBe("2026-12-16");
    expect(computeCountdownDays(due, "2026-12-04")).toBe(12);
    expect(computeCountdownDays("2026-12-01", "2026-12-04")).toBe(-3);
  });

  it("applies Credit Note (CN) strictly against existing invoice value", () => {
    const updated = applyCreditNoteMath(
      {
        grossTotal: 118000,
        cnAppliedDeduction: 0,
        tdsDeducted: 2000,
        retentionHeld: 5000,
        amountCollected: 50000,
      },
      18000
    );
    expect(updated.cnAppliedDeduction).toBe(18000);
    expect(updated.netEffectiveValue).toBe(100000);
    expect(updated.balanceOutstanding).toBe(43000);
    expect(updated.status).toBe("PARTIALLY_PAID");

    expect(() =>
      applyCreditNoteMath(
        {
          grossTotal: 10000,
          cnAppliedDeduction: 0,
          tdsDeducted: 0,
          retentionHeld: 0,
          amountCollected: 0,
        },
        12000
      )
    ).toThrow();
  });

  it("calculates Diamond Segments and Hilti RE500 consumption", () => {
    const seg = calcDiamondSegments({
      holeDiaMm: 110,
      totalDepthMtr: 30,
      concreteGrade: "M30",
      segmentCostPerPiece: 145,
    });
    expect(seg.segmentsPerBit).toBeGreaterThanOrEqual(8);
    expect(seg.totalSegments).toBeGreaterThan(0);
    expect(seg.estimatedCost).toBe(seg.totalSegments * 145);

    const re = calcRe500Consumption({
      rebarDiaMm: 16,
      holeDiaMm: 20,
      embedDepthMm: 160,
      anchorCount: 500,
      wastagePercent: 10,
      costPerCartridge: 1650,
    });
    expect(re.mlPerHole).toBeGreaterThan(15);
    expect(re.cartridgesRequired).toBeGreaterThan(15);
    expect(re.estimatedCost).toBe(re.cartridgesRequired * 1650);

    expect(() =>
      calcRe500Consumption({
        rebarDiaMm: 20,
        holeDiaMm: 18,
        embedDepthMm: 160,
        anchorCount: 10,
        wastagePercent: 0,
        costPerCartridge: 1650,
      })
    ).toThrow();
  });

  it("computes site profitability from work-done revenue vs site costing", () => {
    const prof = calcSiteProfitability({
      workDoneRevenue: 150000,
      operatorWages: 45000,
      helperWages: 20000,
      additionalTravelCost: 5000,
      repairCost: 6000,
      materialConsumptionCost: 14000,
    });
    expect(prof.totalCost).toBe(90000);
    expect(prof.netProfit).toBe(60000);
    expect(prof.marginPercent).toBe(40);
    expect(prof.isProfitable).toBe(true);

    const loss = calcSiteProfitability({
      workDoneRevenue: 40000,
      operatorWages: 35000,
      helperWages: 12000,
      additionalTravelCost: 3000,
      repairCost: 0,
      materialConsumptionCost: 0,
    });
    expect(loss.netProfit).toBe(-10000);
    expect(loss.isProfitable).toBe(false);
  });

  it("generates collision-safe sequential document numbers", () => {
    expect(nextSequenceNumber("CE/TI/26-27/", [])).toBe("CE/TI/26-27/001");
    expect(
      nextSequenceNumber("CE/TI/26-27/", ["CE/TI/26-27/001", "CE/TI/26-27/004"])
    ).toBe("CE/TI/26-27/005");
  });
});
