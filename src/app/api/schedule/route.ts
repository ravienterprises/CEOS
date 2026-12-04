import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser, getActiveCompanyId } from "@/lib/auth";
import { computeShiftFactor } from "@/lib/domain";
import { createAuditLog } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const companyId = await getActiveCompanyId(user);
  const todayStr = new Date().toISOString().slice(0, 10);
  const date = req.nextUrl.searchParams.get("date") || todayStr;
  const month = req.nextUrl.searchParams.get("month") || date.slice(0, 7); // YYYY-MM

  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  const yesterdayStr = d.toISOString().slice(0, 10);
  const yDate = req.nextUrl.searchParams.get("yesterdayDate") || yesterdayStr;

  const [
    workers,
    sites,
    workOrders,
    machines,
    todayEntries,
    yesterdayEntries,
    operatorInputs,
    pendingWorkDone,
    workDoneSummary,
    monthEntries,
    monthAdvances,
  ] = await Promise.all([
    prisma.worker.findMany({ where: { companyId }, orderBy: { empCode: "asc" } }),
    prisma.site.findMany({
      where: { companyId },
      include: { client: true },
      orderBy: { name: "asc" },
    }),
    prisma.workOrder.findMany({
      where: { companyId },
      include: { client: true, site: true },
      orderBy: { woDate: "desc" },
    }),
    prisma.machine.findMany({ where: { companyId }, orderBy: { assetCode: "asc" } }),
    prisma.dailyScheduleEntry.findMany({
      where: { companyId, date },
      include: { worker: true, site: true, workOrder: true },
      orderBy: [{ createdAt: "asc" }],
    }),
    prisma.dailyScheduleEntry.findMany({
      where: { companyId, date: yDate },
      include: { worker: true, site: true, workOrder: true },
      orderBy: [{ workerId: "asc" }, { shiftSlot: "asc" }],
    }),
    prisma.operatorInputSubmission.findMany({
      where: { companyId },
      include: { worker: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.dailyWorkDone.findMany({
      where: { companyId, isSavedToSummary: false },
      include: { operator: true, site: true },
      orderBy: { date: "desc" },
    }),
    prisma.dailyWorkDone.findMany({
      where: { companyId, isSavedToSummary: true },
      include: { operator: true, site: true },
      orderBy: [{ date: "desc" }, { savedAt: "desc" }],
      take: 150,
    }),
    prisma.dailyScheduleEntry.findMany({
      where: { companyId, date: { startsWith: month } },
      include: { site: true, workOrder: true },
    }),
    prisma.workerAdvance.findMany({
      where: { companyId, date: { startsWith: month } },
      orderBy: { date: "asc" },
    }),
  ]);

  // Build Monthly Schedule Matrix (days 1..31 per worker)
  const monthlyMatrix = workers.map((w) => {
    const days: Record<
      number,
      { code: string; shifts: number; entries: typeof monthEntries }
    > = {};
    let totalShifts = 0;
    let pCount = 0;
    let otCount = 0;
    let aCount = 0;

    const workerEntries = monthEntries.filter((e) => e.workerId === w.id);
    for (const e of workerEntries) {
      const dayNum = Number(e.date.slice(8, 10));
      if (!days[dayNum]) {
        days[dayNum] = { code: "", shifts: 0, entries: [] };
      }
      days[dayNum].entries.push(e);
      days[dayNum].shifts += e.shiftFactor;
      totalShifts += e.shiftFactor;

      if (e.attendance === "ABSENT") {
        days[dayNum].code = "A";
        aCount += 1;
      } else if (e.shiftFactor > 1.0) {
        days[dayNum].code = "OT";
        otCount += 1;
      } else if (e.attendance === "HALF_DAY") {
        days[dayNum].code = "H";
        pCount += 0.5;
      } else {
        if (days[dayNum].code !== "OT") days[dayNum].code = "P";
        pCount += 1;
      }
    }

    const estWage = Math.round(totalShifts * w.baseShiftWage);
    return {
      worker: w,
      days,
      totalShifts: Number(totalShifts.toFixed(2)),
      pCount,
      otCount,
      aCount,
      estWage,
    };
  });

  // Build Advances Matrix (days 1..31 per worker)
  const advancesMatrix = workers.map((w) => {
    const days: Record<number, number> = {};
    let totalAdvance = 0;
    const workerAdvs = monthAdvances.filter(
      (a) => a.workerId === w.id && a.approvalStatus !== "REJECTED"
    );
    for (const a of workerAdvs) {
      const dayNum = Number(a.date.slice(8, 10));
      days[dayNum] = (days[dayNum] || 0) + a.amount;
      totalAdvance += a.amount;
    }
    return {
      worker: w,
      days,
      totalAdvance,
    };
  });

  return NextResponse.json({
    date,
    yesterdayDate: yDate,
    month,
    workers,
    sites,
    workOrders,
    machines,
    todayEntries,
    yesterdayEntries,
    operatorInputs,
    pendingWorkDone,
    workDoneSummary,
    monthlyMatrix,
    advancesMatrix,
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const companyId = await getActiveCompanyId(user);
  const body = await req.json();
  const { action } = body;

  try {
    if (action === "SUBMIT_OPERATOR_INPUT") {
      const created = await prisma.operatorInputSubmission.create({
        data: {
          companyId,
          workerId: body.workerId,
          siteId: body.siteId,
          workOrderId: body.workOrderId || null,
          date: body.date,
          loginTime: body.loginTime,
          logoutTime: body.logoutTime || null,
          loginGpsLatLng: body.loginGpsLatLng || "19.0760, 72.8777",
          logoutGpsLatLng: body.logoutGpsLatLng || null,
          loginAddress: body.loginAddress || "GPS Site Location",
          photoDataUrl: body.photoDataUrl || null,
          workType: body.workType || "Core Cutting",
          notes: body.notes || null,
          approvalStatus: "PENDING",
        },
      });
      await createAuditLog({
        entityType: "OPERATOR_INPUT",
        entityId: created.id,
        action: "CREATE",
        summary: `Operator GPS photo input submitted for ${body.date}`,
        user,
      });
      return NextResponse.json({ record: created });
    }

    if (action === "APPROVE_OPERATOR_INPUT" || action === "REJECT_OPERATOR_INPUT") {
      const status = action === "APPROVE_OPERATOR_INPUT" ? "APPROVED" : "REJECTED";
      const sub = await prisma.operatorInputSubmission.update({
        where: { id: body.id },
        data: {
          approvalStatus: status,
          approvedById: user.id,
          approvedByName: user.name,
          approvedAt: new Date(),
        },
      });

      if (status === "APPROVED") {
        const endT = sub.logoutTime || "18:00";
        const factor = computeShiftFactor(sub.loginTime, endT, "PRESENT");
        const entry = await prisma.dailyScheduleEntry.create({
          data: {
            companyId,
            date: sub.date,
            workerId: sub.workerId,
            siteId: sub.siteId,
            workOrderId: sub.workOrderId,
            shiftSlot: "SHIFT_1",
            attendance: "PRESENT",
            startTime: sub.loginTime,
            endTime: endT,
            shiftFactor: factor,
            typeOfWork: sub.workType,
            workStatus: "WORK_STARTED",
            logisticsStatus: "SEND_TO_SITE",
            remarks: `Approved from GPS Photo (${sub.loginAddress || sub.loginGpsLatLng || ""})`,
            sourceSubmissionId: sub.id,
            createdById: user.id,
          },
        });
        await prisma.dailyWorkDone.create({
          data: {
            companyId,
            scheduleEntryId: entry.id,
            date: sub.date,
            siteId: sub.siteId,
            workOrderId: sub.workOrderId,
            operatorId: sub.workerId,
            typeOfWork: sub.workType,
            isSavedToSummary: false,
          },
        });
      }

      await createAuditLog({
        entityType: "OPERATOR_INPUT",
        entityId: sub.id,
        action: status === "APPROVED" ? "APPROVE" : "REJECT",
        summary: `Operator GPS input ${status} by ${user.name}`,
        user,
      });
      return NextResponse.json({ record: sub });
    }

    if (action === "UPSERT_SCHEDULE_ENTRY") {
      const startTime = body.startTime || "09:00";
      const endTime = body.endTime || "18:00";
      const attendance = body.attendance || "PRESENT";
      const shiftFactor = computeShiftFactor(startTime, endTime, attendance);

      if (body.id) {
        const updated = await prisma.dailyScheduleEntry.update({
          where: { id: body.id },
          data: {
            siteId: body.siteId,
            workOrderId: body.workOrderId || null,
            shiftSlot: body.shiftSlot || "SHIFT_1",
            attendance,
            startTime,
            endTime,
            shiftFactor,
            typeOfWork: body.typeOfWork || "Core Cutting",
            workFormatJson: JSON.stringify(body.workFormat || {}),
            additionalCost: Number(body.additionalCost || 0),
            workStatus: body.workStatus || "ON_PROGRESS",
            logisticsStatus: body.logisticsStatus || "SEND_TO_SITE",
            challanJmrRef: body.challanJmrRef || null,
            remarks: body.remarks || null,
            updatedById: user.id,
          },
        });
        await createAuditLog({
          entityType: "SCHEDULE",
          entityId: updated.id,
          action: "UPDATE",
          summary: `Updated schedule entry (${updated.date}, ${shiftFactor}x)`,
          user,
        });
        return NextResponse.json({ record: updated });
      }

      const created = await prisma.dailyScheduleEntry.create({
        data: {
          companyId,
          date: body.date,
          workerId: body.workerId,
          siteId: body.siteId,
          workOrderId: body.workOrderId || null,
          shiftSlot: body.shiftSlot || "SHIFT_1",
          attendance,
          startTime,
          endTime,
          shiftFactor,
          typeOfWork: body.typeOfWork || "Core Cutting",
          workFormatJson: JSON.stringify(body.workFormat || {}),
          additionalCost: Number(body.additionalCost || 0),
          workStatus: body.workStatus || "WORK_STARTED",
          logisticsStatus: body.logisticsStatus || "SEND_TO_SITE",
          challanJmrRef: body.challanJmrRef || null,
          remarks: body.remarks || null,
          createdById: user.id,
        },
      });

      // Automatically queue for Daily Work Done capture if present/half-day
      if (attendance !== "ABSENT") {
        await prisma.dailyWorkDone.create({
          data: {
            companyId,
            scheduleEntryId: created.id,
            date: created.date,
            siteId: created.siteId,
            workOrderId: created.workOrderId,
            operatorId: created.workerId,
            typeOfWork: created.typeOfWork,
            challanJmrNo: created.challanJmrRef,
            isSavedToSummary: false,
          },
        });
      }

      await createAuditLog({
        entityType: "SCHEDULE",
        entityId: created.id,
        action: "CREATE",
        summary: `Added schedule entry for ${created.date} (${shiftFactor}x)`,
        user,
      });
      return NextResponse.json({ record: created });
    }

    if (action === "DELETE_SCHEDULE_ENTRY") {
      await prisma.dailyScheduleEntry.delete({ where: { id: body.id } });
      await createAuditLog({
        entityType: "SCHEDULE",
        entityId: body.id,
        action: "DELETE",
        summary: `Removed schedule entry ${body.id}`,
        user,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "SAVE_DAILY_WORK_DONE") {
      const qty = Number(body.quantityDone || 0);
      const rate = Number(body.rateApplied || 0);
      const computedRevenue = Number((qty * rate).toFixed(2));

      let saved;
      if (body.id) {
        saved = await prisma.dailyWorkDone.update({
          where: { id: body.id },
          data: {
            pairedHelperIdsJson: JSON.stringify(body.pairedHelperIds || []),
            typeOfWork: body.typeOfWork,
            workDetailsJson: JSON.stringify(body.workDetails || {}),
            quantityDone: qty,
            unit: body.unit || "NOS",
            rateApplied: rate,
            computedRevenue,
            machineId: body.machineId || null,
            challanJmrNo: body.challanJmrNo || null,
            remarks: body.remarks || null,
            isSavedToSummary: true, // Vanishes from Daily Work Done queue & moves to Work Done Summary by Date!
            savedAt: new Date(),
            savedById: user.id,
            savedByName: user.name,
          },
        });
      } else {
        saved = await prisma.dailyWorkDone.create({
          data: {
            companyId,
            date: body.date,
            siteId: body.siteId,
            workOrderId: body.workOrderId || null,
            operatorId: body.operatorId,
            pairedHelperIdsJson: JSON.stringify(body.pairedHelperIds || []),
            typeOfWork: body.typeOfWork,
            workDetailsJson: JSON.stringify(body.workDetails || {}),
            quantityDone: qty,
            unit: body.unit || "NOS",
            rateApplied: rate,
            computedRevenue,
            machineId: body.machineId || null,
            challanJmrNo: body.challanJmrNo || null,
            remarks: body.remarks || null,
            isSavedToSummary: true,
            savedAt: new Date(),
            savedById: user.id,
            savedByName: user.name,
          },
        });
      }

      await createAuditLog({
        entityType: "DAILY_WORK_DONE",
        entityId: saved.id,
        action: "CREATE",
        summary: `Saved Work Done (${saved.quantityDone} ${saved.unit}) & moved to Date Summary`,
        user,
      });
      return NextResponse.json({ record: saved });
    }

    if (action === "CREATE_ADVANCE") {
      const worker = await prisma.worker.findUnique({ where: { id: body.workerId } });
      if (!worker) return NextResponse.json({ error: "Worker not found" }, { status: 404 });

      const adv = await prisma.workerAdvance.create({
        data: {
          companyId,
          workerId: body.workerId,
          siteId: body.siteId || null,
          date: body.date,
          amount: Number(body.amount),
          paymentMode: body.paymentMode || "CASH",
          reason: body.reason || "Site Advance",
          approvalStatus: "PENDING_ADMIN",
          paidStatus: "UNPAID",
          recordedById: user.id,
        },
      });

      await prisma.payableRequest.create({
        data: {
          companyId,
          payableType: "SALARY_ADVANCE",
          referenceId: adv.id,
          referenceNo: `ADV-${adv.date}`,
          partyName: worker.fullName,
          siteId: body.siteId || null,
          amount: adv.amount,
          dueDate: adv.date,
          description: `Operator Advance: ${adv.reason || "Site Expense"}`,
          approvalStatus: "PENDING_ADMIN",
          paymentStatus: "LOCKED_UNTIL_APPROVED",
          createdById: user.id,
        },
      });

      await createAuditLog({
        entityType: "WORKER_ADVANCE",
        entityId: adv.id,
        action: "CREATE",
        summary: `Advance request ₹${adv.amount} for ${worker.fullName} (awaiting Admin approval)`,
        user,
      });

      return NextResponse.json({ record: adv });
    }

    return NextResponse.json({ error: "Unknown schedule action" }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Schedule operation failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
