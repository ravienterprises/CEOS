import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser, getActiveCompanyId, requireRole, OPS_ROLES } from "@/lib/auth";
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
      if (user.role === "OPERATOR" && user.linkedWorkerId && body.workerId !== user.linkedWorkerId) {
        return NextResponse.json(
          { error: "Operators can only submit GPS inputs for their own profile." },
          { status: 403 }
        );
      }

      const [worker, site] = await Promise.all([
        prisma.worker.findUnique({ where: { id: body.workerId } }),
        prisma.site.findUnique({ where: { id: body.siteId } }),
      ]);
      if (!worker || worker.companyId !== companyId || !site || site.companyId !== companyId) {
        return NextResponse.json({ error: "Worker or site not found in active company" }, { status: 404 });
      }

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
      const denied = requireRole(user, OPS_ROLES, "approve or reject operator GPS inputs");
      if (denied) return denied;

      const existing = await prisma.operatorInputSubmission.findUnique({
        where: { id: body.id },
      });
      if (!existing || existing.companyId !== companyId) {
        return NextResponse.json({ error: "Submission not found in active company" }, { status: 404 });
      }
      if (existing.approvalStatus !== "PENDING") {
        return NextResponse.json(
          { error: `Submission already ${existing.approvalStatus}` },
          { status: 400 }
        );
      }

      const status = action === "APPROVE_OPERATOR_INPUT" ? "APPROVED" : "REJECTED";
      const sub = await prisma.$transaction(async (tx) => {
        const updatedSub = await tx.operatorInputSubmission.update({
          where: { id: existing.id },
          data: {
            approvalStatus: status,
            approvedById: user.id,
            approvedByName: user.name,
            approvedAt: new Date(),
          },
        });

        if (status === "APPROVED") {
          const endT = updatedSub.logoutTime || "18:00";
          const factor = computeShiftFactor(updatedSub.loginTime, endT, "PRESENT");
          const entry = await tx.dailyScheduleEntry.create({
            data: {
              companyId,
              date: updatedSub.date,
              workerId: updatedSub.workerId,
              siteId: updatedSub.siteId,
              workOrderId: updatedSub.workOrderId,
              shiftSlot: "SHIFT_1",
              attendance: "PRESENT",
              startTime: updatedSub.loginTime,
              endTime: endT,
              shiftFactor: factor,
              typeOfWork: updatedSub.workType,
              workStatus: "WORK_STARTED",
              logisticsStatus: "SEND_TO_SITE",
              remarks: `Approved from GPS Photo (${updatedSub.loginAddress || updatedSub.loginGpsLatLng || ""})`,
              sourceSubmissionId: updatedSub.id,
              createdById: user.id,
            },
          });
          await tx.dailyWorkDone.create({
            data: {
              companyId,
              scheduleEntryId: entry.id,
              date: updatedSub.date,
              siteId: updatedSub.siteId,
              workOrderId: updatedSub.workOrderId,
              operatorId: updatedSub.workerId,
              typeOfWork: updatedSub.workType,
              isSavedToSummary: false,
            },
          });
        }
        return updatedSub;
      });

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
      const denied = requireRole(user, OPS_ROLES, "manage schedule entries");
      if (denied) return denied;

      const startTime = body.startTime || "09:00";
      const endTime = body.endTime || "18:00";
      const attendance = body.attendance || "PRESENT";
      const shiftFactor = computeShiftFactor(startTime, endTime, attendance);

      if (body.id) {
        const existing = await prisma.dailyScheduleEntry.findUnique({ where: { id: body.id } });
        if (!existing || existing.companyId !== companyId) {
          return NextResponse.json({ error: "Schedule entry not found in active company" }, { status: 404 });
        }

        const updated = await prisma.dailyScheduleEntry.update({
          where: { id: existing.id },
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

      const [worker, site] = await Promise.all([
        prisma.worker.findUnique({ where: { id: body.workerId } }),
        prisma.site.findUnique({ where: { id: body.siteId } }),
      ]);
      if (!worker || worker.companyId !== companyId || !site || site.companyId !== companyId) {
        return NextResponse.json({ error: "Worker or site not found in active company" }, { status: 404 });
      }

      const created = await prisma.$transaction(async (tx) => {
        const entry = await tx.dailyScheduleEntry.create({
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

        if (attendance !== "ABSENT") {
          await tx.dailyWorkDone.create({
            data: {
              companyId,
              scheduleEntryId: entry.id,
              date: entry.date,
              siteId: entry.siteId,
              workOrderId: entry.workOrderId,
              operatorId: entry.workerId,
              typeOfWork: entry.typeOfWork,
              challanJmrNo: entry.challanJmrRef,
              isSavedToSummary: false,
            },
          });
        }
        return entry;
      });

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
      const denied = requireRole(user, OPS_ROLES, "delete schedule entries");
      if (denied) return denied;

      const existing = await prisma.dailyScheduleEntry.findUnique({ where: { id: body.id } });
      if (!existing || existing.companyId !== companyId) {
        return NextResponse.json({ error: "Schedule entry not found in active company" }, { status: 404 });
      }

      await prisma.dailyScheduleEntry.delete({ where: { id: existing.id } });
      await createAuditLog({
        entityType: "SCHEDULE",
        entityId: existing.id,
        action: "DELETE",
        summary: `Removed schedule entry ${existing.id}`,
        user,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "SAVE_DAILY_WORK_DONE") {
      const denied = requireRole(user, OPS_ROLES, "save daily work done");
      if (denied) return denied;

      const qty = Number(body.quantityDone || 0);
      const rate = Number(body.rateApplied || 0);
      if (qty < 0 || rate < 0) {
        return NextResponse.json({ error: "Quantity and rate must be non-negative" }, { status: 400 });
      }
      const computedRevenue = Number((qty * rate).toFixed(2));

      let saved;
      if (body.id) {
        const existing = await prisma.dailyWorkDone.findUnique({ where: { id: body.id } });
        if (!existing || existing.companyId !== companyId) {
          return NextResponse.json({ error: "Work done item not found in active company" }, { status: 404 });
        }

        saved = await prisma.dailyWorkDone.update({
          where: { id: existing.id },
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
            isSavedToSummary: true,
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
      const amount = Number(body.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return NextResponse.json({ error: "Advance amount must be greater than zero." }, { status: 400 });
      }

      const worker = await prisma.worker.findUnique({ where: { id: body.workerId } });
      if (!worker || worker.companyId !== companyId) {
        return NextResponse.json({ error: "Worker not found in active company" }, { status: 404 });
      }

      const adv = await prisma.$transaction(async (tx) => {
        const createdAdv = await tx.workerAdvance.create({
          data: {
            companyId,
            workerId: body.workerId,
            siteId: body.siteId || null,
            date: body.date,
            amount,
            paymentMode: body.paymentMode || "CASH",
            reason: body.reason || "Site Advance",
            approvalStatus: "PENDING_ADMIN",
            paidStatus: "UNPAID",
            recordedById: user.id,
          },
        });

        await tx.payableRequest.create({
          data: {
            companyId,
            payableType: "SALARY_ADVANCE",
            referenceId: createdAdv.id,
            referenceNo: `ADV-${createdAdv.date}`,
            partyName: worker.fullName,
            siteId: body.siteId || null,
            amount: createdAdv.amount,
            dueDate: createdAdv.date,
            description: `Operator Advance: ${createdAdv.reason || "Site Expense"}`,
            approvalStatus: "PENDING_ADMIN",
            paymentStatus: "LOCKED_UNTIL_APPROVED",
            createdById: user.id,
          },
        });
        return createdAdv;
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
