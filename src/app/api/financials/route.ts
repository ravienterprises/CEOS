import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser, getActiveCompanyId } from "@/lib/auth";
import { computeCountdownDays } from "@/lib/domain";
import { createAuditLog } from "@/lib/audit";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const companyId = await getActiveCompanyId(user);
  const todayStr = new Date().toISOString().slice(0, 10);

  const [
    companies,
    billingDocs,
    purchaseBills,
    deliveryChallans,
    cashReceipts,
    chequeReceipts,
    pettyCash,
    payables,
    workers,
    advances,
    schedules,
    users,
    clients,
    sites,
  ] = await Promise.all([
    prisma.company.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.billingDocument.findMany({
      where: { companyId },
      include: { client: true, site: true },
      orderBy: { docDate: "desc" },
    }),
    prisma.purchaseBill.findMany({
      where: { companyId },
      include: { vendor: true },
      orderBy: { billDate: "desc" },
    }),
    prisma.deliveryChallan.findMany({
      where: { companyId },
      include: { site: true },
      orderBy: { date: "desc" },
    }),
    prisma.cashReceipt.findMany({
      where: { companyId },
      include: { billingDocument: true },
      orderBy: { date: "desc" },
    }),
    prisma.chequeReceipt.findMany({
      where: { companyId },
      include: { billingDocument: true },
      orderBy: { chequeDate: "desc" },
    }),
    prisma.pettyCashEntry.findMany({
      where: { companyId },
      include: { user: { select: { id: true, name: true, role: true } } },
      orderBy: { date: "desc" },
    }),
    prisma.payableRequest.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.worker.findMany({ where: { companyId }, orderBy: { fullName: "asc" } }),
    prisma.workerAdvance.findMany({
      where: { companyId },
      include: { worker: true },
      orderBy: { date: "desc" },
    }),
    prisma.dailyScheduleEntry.findMany({
      where: { companyId },
      include: { worker: true },
    }),
    prisma.user.findMany({ select: { id: true, name: true, role: true } }),
    prisma.client.findMany({ where: { companyId }, orderBy: { name: "asc" } }),
    prisma.site.findMany({ where: { companyId }, include: { client: true }, orderBy: { name: "asc" } }),
  ]);

  // Receivables (Client-wise & Site-wise Outstanding + Aging)
  const billableDocs = billingDocs.filter((d) => d.docCategory !== "CN" && d.docCategory !== "PI");
  const clientOutstanding = clients.map((c) => {
    const docs = billableDocs.filter((d) => d.clientId === c.id);
    const grossBilled = docs.reduce((s, d) => s + d.grossTotal, 0);
    const cnDeducted = docs.reduce((s, d) => s + d.cnAppliedDeduction, 0);
    const collected = docs.reduce((s, d) => s + d.amountCollected, 0);
    const tds = docs.reduce((s, d) => s + d.tdsDeducted, 0);
    const retention = docs.reduce((s, d) => s + d.retentionHeld, 0);
    const outstanding = docs.reduce((s, d) => s + d.balanceOutstanding, 0);
    return {
      client: c,
      invoiceCount: docs.length,
      grossBilled,
      cnDeducted,
      collected,
      tds,
      retention,
      outstanding,
    };
  });

  const siteOutstanding = sites.map((st) => {
    const docs = billableDocs.filter((d) => d.siteId === st.id);
    return {
      site: st,
      grossBilled: docs.reduce((s, d) => s + d.grossTotal, 0),
      cnDeducted: docs.reduce((s, d) => s + d.cnAppliedDeduction, 0),
      collected: docs.reduce((s, d) => s + d.amountCollected, 0),
      retention: docs.reduce((s, d) => s + d.retentionHeld, 0),
      outstanding: docs.reduce((s, d) => s + d.balanceOutstanding, 0),
    };
  });

  // Retention Amount Record & Tax summary
  const retentionRecords = billableDocs
    .filter((d) => d.retentionHeld > 0 || d.tdsDeducted > 0)
    .map((d) => ({
      id: d.id,
      docNo: d.docNo,
      docDate: d.docDate,
      clientName: d.client.name,
      siteName: d.site.name,
      taxableSubtotal: d.taxableSubtotal,
      gstTotal: d.cgst + d.sgst + d.igst,
      tdsPercent: d.tdsPercent,
      tdsDeducted: d.tdsDeducted,
      retentionPercent: d.retentionPercent,
      retentionHeld: d.retentionHeld,
    }));

  // Operator Wages vs Advances Reconciliation
  const workerReconcile = workers.map((w) => {
    const wSchedules = schedules.filter((s) => s.workerId === w.id);
    const totalShifts = wSchedules.reduce((sum, s) => sum + s.shiftFactor, 0);
    const earnedWage = Math.round(totalShifts * w.baseShiftWage);
    const totalAdvances = advances
      .filter((a) => a.workerId === w.id && a.approvalStatus !== "REJECTED")
      .reduce((sum, a) => sum + a.amount, 0);
    return {
      worker: w,
      totalShifts: Number(totalShifts.toFixed(2)),
      earnedWage,
      totalAdvances,
      netBalance: earnedWage - totalAdvances,
    };
  });

  // Multi-company reconciliation summary
  const allCompanyBills = await prisma.billingDocument.findMany({
    where: { docCategory: { notIn: ["CN", "PI"] } },
  });
  const allCompanyPurchases = await prisma.purchaseBill.findMany();
  const multiCompanyReconcile = companies.map((comp) => {
    const sales = allCompanyBills.filter((b) => b.companyId === comp.id);
    const purch = allCompanyPurchases.filter((p) => p.companyId === comp.id);
    return {
      company: comp,
      salesTotal: sales.reduce((s, b) => s + b.netEffectiveValue, 0),
      salesCollected: sales.reduce((s, b) => s + b.amountCollected, 0),
      salesOutstanding: sales.reduce((s, b) => s + b.balanceOutstanding, 0),
      purchaseTotal: purch.reduce((s, p) => s + p.totalAmount, 0),
      purchasePaid: purch.reduce((s, p) => s + p.paidAmount, 0),
    };
  });

  return NextResponse.json({
    todayStr,
    billingDocs,
    purchaseBills: purchaseBills.map((b) => ({
      ...b,
      daysLeft: computeCountdownDays(b.dueDate, todayStr),
    })),
    deliveryChallans,
    cashReceipts,
    chequeReceipts,
    pettyCash,
    payables,
    clientOutstanding,
    siteOutstanding,
    retentionRecords,
    workerReconcile,
    multiCompanyReconcile,
    users,
    sites,
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const companyId = await getActiveCompanyId(user);
  const body = await req.json();
  const { action } = body;

  try {
    if (action === "CREATE_PAYABLE") {
      const created = await prisma.payableRequest.create({
        data: {
          companyId,
          payableType: body.payableType || "UTILITY_BILL",
          referenceNo: body.referenceNo || null,
          partyName: body.partyName,
          siteId: body.siteId || null,
          amount: Number(body.amount),
          dueDate: body.dueDate || new Date().toISOString().slice(0, 10),
          description: body.description,
          approvalStatus: "PENDING_ADMIN",
          paymentStatus: "LOCKED_UNTIL_APPROVED",
          createdById: user.id,
        },
      });
      await createAuditLog({
        entityType: "PAYABLE",
        entityId: created.id,
        action: "CREATE",
        summary: `Submitted ${created.payableType} payable request ₹${created.amount} for Admin approval`,
        user,
      });
      return NextResponse.json({ record: created });
    }

    if (action === "APPROVE_PAYABLE" || action === "REJECT_PAYABLE") {
      if (user.role !== "ADMIN") {
        return NextResponse.json(
          { error: "Only Admin can approve or reject payables." },
          { status: 403 }
        );
      }
      const approve = action === "APPROVE_PAYABLE";
      const updated = await prisma.payableRequest.update({
        where: { id: body.id },
        data: {
          approvalStatus: approve ? "APPROVED" : "REJECTED",
          approvedById: user.id,
          approvedByName: user.name,
          approvedAt: new Date(),
          paymentStatus: approve ? "READY_TO_PAY" : "LOCKED_UNTIL_APPROVED",
        },
      });

      // Sync linked records if any
      if (updated.referenceId) {
        if (updated.payableType === "MATERIAL_PURCHASE") {
          await prisma.purchaseBill.update({
            where: { id: updated.referenceId },
            data: {
              approvalStatus: approve ? "APPROVED" : "REJECTED",
              approvedById: user.id,
              approvedAt: new Date(),
            },
          });
        } else if (updated.payableType === "SALARY_ADVANCE") {
          await prisma.workerAdvance.update({
            where: { id: updated.referenceId },
            data: {
              approvalStatus: approve ? "APPROVED" : "REJECTED",
              approvedById: user.id,
              approvedAt: new Date(),
            },
          });
        }
      }

      await createAuditLog({
        entityType: "PAYABLE",
        entityId: updated.id,
        action: approve ? "APPROVE" : "REJECT",
        summary: `Admin ${user.name} ${approve ? "approved" : "rejected"} payable ₹${updated.amount} (${updated.partyName})`,
        user,
      });
      return NextResponse.json({ record: updated });
    }

    if (action === "SHARE_PAYMENT_DETAILS") {
      const payable = await prisma.payableRequest.findUnique({ where: { id: body.id } });
      if (!payable) return NextResponse.json({ error: "Payable not found" }, { status: 404 });

      if (payable.approvalStatus !== "APPROVED") {
        return NextResponse.json(
          { error: "Payment locked! Admin approval is required before sharing payment details." },
          { status: 403 }
        );
      }
      if (user.role !== "ADMIN" && user.role !== "ACCOUNTS") {
        return NextResponse.json(
          { error: "Only Admin or Accounts can share payment execution details." },
          { status: 403 }
        );
      }

      const paidDate = body.paidDate || new Date().toISOString().slice(0, 10);
      const updated = await prisma.payableRequest.update({
        where: { id: payable.id },
        data: {
          paymentStatus: "PAID",
          paymentMode: body.paymentMode || "NEFT",
          paymentRef: body.paymentRef,
          paidDate,
          paymentSharedDetails: `${body.paymentMode || "NEFT"} | Ref: ${body.paymentRef} | Paid on ${paidDate} by ${user.name}`,
        },
      });

      if (payable.referenceId) {
        if (payable.payableType === "MATERIAL_PURCHASE") {
          await prisma.purchaseBill.update({
            where: { id: payable.referenceId },
            data: {
              paidAmount: payable.amount,
              reconcileStatus: "RECONCILED",
              paymentRef: body.paymentRef,
              paidDate,
            },
          });
        } else if (payable.payableType === "SALARY_ADVANCE") {
          await prisma.workerAdvance.update({
            where: { id: payable.referenceId },
            data: {
              paidStatus: "PAID",
              paymentRef: body.paymentRef,
            },
          });
        }
      }

      await createAuditLog({
        entityType: "PAYABLE",
        entityId: updated.id,
        action: "PAY",
        summary: `Payment executed & shared: ₹${updated.amount} (${body.paymentRef})`,
        user,
      });
      return NextResponse.json({ record: updated });
    }

    if (action === "CREATE_PETTY_CASH") {
      const entry = await prisma.pettyCashEntry.create({
        data: {
          companyId,
          userId: body.userId || user.id,
          siteId: body.siteId || null,
          date: body.date || new Date().toISOString().slice(0, 10),
          type: body.type || "EXPENSE",
          category: body.category || "SITE_EXPENSE",
          amount: Number(body.amount),
          description: body.description,
          approvalStatus: "PENDING_ADMIN",
          paidStatus: "UNPAID",
        },
      });
      await prisma.payableRequest.create({
        data: {
          companyId,
          payableType: "PETTY_SUSPENSE",
          referenceId: entry.id,
          partyName: user.name,
          siteId: body.siteId || null,
          amount: entry.amount,
          dueDate: entry.date,
          description: `${entry.type}: ${entry.description}`,
          approvalStatus: "PENDING_ADMIN",
          paymentStatus: "LOCKED_UNTIL_APPROVED",
          createdById: user.id,
        },
      });
      return NextResponse.json({ record: entry });
    }

    return NextResponse.json({ error: "Unknown financial action" }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Financial operation failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
