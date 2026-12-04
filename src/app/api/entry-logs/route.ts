import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getSessionUser,
  getActiveCompanyId,
  requireRole,
  FINANCE_ROLES,
  MANAGEMENT_ROLES,
  PROCUREMENT_ROLES,
} from "@/lib/auth";
import { computeCountdownDays, nextSequenceNumber } from "@/lib/domain";
import { createAuditLog, createDocumentVersion } from "@/lib/audit";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const companyId = await getActiveCompanyId(user);
  const todayStr = new Date().toISOString().slice(0, 10);

  const [
    purchaseBills,
    cashReceipts,
    chequeReceipts,
    quotations,
    workOrders,
    variationSheets,
    escalations,
    repairs,
    billingDocs,
    clients,
    sites,
    machines,
    products,
  ] = await Promise.all([
    prisma.purchaseBill.findMany({
      where: { companyId },
      include: { vendor: true },
      orderBy: { billDate: "desc" },
    }),
    prisma.cashReceipt.findMany({
      where: { companyId },
      include: { billingDocument: { include: { client: true } } },
      orderBy: { date: "desc" },
    }),
    prisma.chequeReceipt.findMany({
      where: { companyId },
      include: { billingDocument: { include: { client: true } } },
      orderBy: { chequeDate: "asc" },
    }),
    prisma.quotation.findMany({
      where: { companyId },
      include: { client: true },
      orderBy: { quoteDate: "desc" },
    }),
    prisma.workOrder.findMany({
      where: { companyId },
      include: { client: true, site: true, variationSheets: true },
      orderBy: { woDate: "desc" },
    }),
    prisma.variationSheet.findMany({
      where: { companyId },
      include: { workOrder: true },
      orderBy: { date: "desc" },
    }),
    prisma.escalationRecord.findMany({
      where: { companyId },
      orderBy: { date: "desc" },
    }),
    prisma.repairingUtilization.findMany({
      where: { companyId },
      include: { machine: true },
      orderBy: { date: "desc" },
    }),
    prisma.billingDocument.findMany({
      where: { companyId, docCategory: { notIn: ["CN", "PI"] } },
      include: { client: true, site: true },
      orderBy: { docDate: "desc" },
    }),
    prisma.client.findMany({ where: { companyId }, orderBy: { name: "asc" } }),
    prisma.site.findMany({ where: { companyId }, include: { client: true }, orderBy: { name: "asc" } }),
    prisma.machine.findMany({ where: { companyId }, orderBy: { assetCode: "asc" } }),
    prisma.product.findMany({ where: { companyId }, orderBy: { name: "asc" } }),
  ]);

  return NextResponse.json({
    purchaseBills: purchaseBills.map((b) => ({
      ...b,
      daysLeft: computeCountdownDays(b.dueDate, todayStr),
    })),
    cashReceipts,
    chequeReceipts: chequeReceipts.map((c) => ({
      ...c,
      daysLeft: computeCountdownDays(c.chequeDate, todayStr),
    })),
    quotations,
    workOrders,
    variationSheets,
    escalations,
    repairs,
    billingDocs,
    clients,
    sites,
    machines,
    products,
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const companyId = await getActiveCompanyId(user);
  const body = await req.json();
  const { action } = body;

  try {
    if (action === "RECORD_CASH_RECEIPT") {
      const denied = requireRole(user, FINANCE_ROLES, "record cash receipts");
      if (denied) return denied;

      const amt = Number(body.amount);
      if (!Number.isFinite(amt) || amt <= 0) {
        return NextResponse.json({ error: "Receipt amount must be greater than zero." }, { status: 400 });
      }

      const invoice = await prisma.billingDocument.findUnique({
        where: { id: body.billingDocumentId },
      });
      if (!invoice || invoice.companyId !== companyId) {
        return NextResponse.json({ error: "Invoice not found in active company" }, { status: 404 });
      }
      if (amt > invoice.balanceOutstanding + 0.01) {
        return NextResponse.json(
          {
            error: `Cash receipt (₹${amt.toFixed(2)}) exceeds remaining balance (₹${invoice.balanceOutstanding.toFixed(2)}).`,
          },
          { status: 400 }
        );
      }

      const existingReceipts = await prisma.cashReceipt.findMany({
        where: { companyId },
        select: { receiptNo: true },
      });
      const receiptNo =
        body.receiptNo ||
        nextSequenceNumber(
          "CR-2627-",
          existingReceipts.map((r: { receiptNo: string }) => r.receiptNo),
          4
        );

      const receipt = await prisma.$transaction(async (tx) => {
        const created = await tx.cashReceipt.create({
          data: {
            companyId,
            clientId: invoice.clientId,
            billingDocumentId: invoice.id,
            receiptNo,
            date: body.date || new Date().toISOString().slice(0, 10),
            amount: amt,
            receivedBy: body.receivedBy || user.name,
            reconciled: true,
            remarks: body.remarks || null,
            createdById: user.id,
          },
        });

        const newCollected = Number((invoice.amountCollected + amt).toFixed(2));
        const newBalance = Number(Math.max(0, invoice.balanceOutstanding - amt).toFixed(2));
        await tx.billingDocument.update({
          where: { id: invoice.id },
          data: {
            amountCollected: newCollected,
            balanceOutstanding: newBalance,
            status: newBalance <= 0.01 ? "PAID" : "PARTIALLY_PAID",
          },
        });
        return created;
      });

      await createAuditLog({
        entityType: "CASH_RECEIPT",
        entityId: receipt.id,
        action: "CREATE",
        summary: `Cash ₹${amt} reconciled against ${invoice.docNo}`,
        user,
      });
      return NextResponse.json({ record: receipt });
    }

    if (action === "RECORD_CHEQUE_RECEIPT") {
      const denied = requireRole(user, FINANCE_ROLES, "record cheque receipts");
      if (denied) return denied;

      const amt = Number(body.amount);
      if (!Number.isFinite(amt) || amt <= 0) {
        return NextResponse.json({ error: "Cheque amount must be greater than zero." }, { status: 400 });
      }

      const invoice = await prisma.billingDocument.findUnique({
        where: { id: body.billingDocumentId },
      });
      if (!invoice || invoice.companyId !== companyId) {
        return NextResponse.json({ error: "Invoice not found in active company" }, { status: 404 });
      }

      const chq = await prisma.chequeReceipt.create({
        data: {
          companyId,
          clientId: invoice.clientId,
          billingDocumentId: invoice.id,
          chequeNo: body.chequeNo,
          bankName: body.bankName,
          chequeDate: body.chequeDate,
          amount: amt,
          claimStatus: body.claimStatus || "RECEIVED",
          reconciled: false,
          remarks: body.remarks || null,
          createdById: user.id,
        },
      });
      await createAuditLog({
        entityType: "CHEQUE_RECEIPT",
        entityId: chq.id,
        action: "CREATE",
        summary: `Cheque ${chq.chequeNo} (₹${chq.amount}) dated ${chq.chequeDate} logged for ${invoice.docNo}`,
        user,
      });
      return NextResponse.json({ record: chq });
    }

    if (action === "UPDATE_CHEQUE_STATUS") {
      const denied = requireRole(user, FINANCE_ROLES, "update cheque status");
      if (denied) return denied;

      const chq = await prisma.chequeReceipt.findUnique({ where: { id: body.id } });
      if (!chq || chq.companyId !== companyId) {
        return NextResponse.json({ error: "Cheque not found in active company" }, { status: 404 });
      }
      if (chq.claimStatus === "CLAIMED_CLEARED") {
        return NextResponse.json({ error: "Cheque is already cleared and reconciled." }, { status: 400 });
      }

      const nextStatus = body.claimStatus;
      const updated = await prisma.$transaction(async (tx) => {
        const up = await tx.chequeReceipt.update({
          where: { id: chq.id },
          data: {
            claimStatus: nextStatus,
            clearedDate: nextStatus === "CLAIMED_CLEARED" ? new Date().toISOString().slice(0, 10) : null,
            reconciled: nextStatus === "CLAIMED_CLEARED",
          },
        });

        if (nextStatus === "CLAIMED_CLEARED") {
          const invoice = await tx.billingDocument.findUnique({
            where: { id: chq.billingDocumentId },
          });
          if (invoice) {
            const newCollected = Number((invoice.amountCollected + chq.amount).toFixed(2));
            const newBalance = Number(Math.max(0, invoice.balanceOutstanding - chq.amount).toFixed(2));
            await tx.billingDocument.update({
              where: { id: invoice.id },
              data: {
                amountCollected: newCollected,
                balanceOutstanding: newBalance,
                status: newBalance <= 0.01 ? "PAID" : "PARTIALLY_PAID",
              },
            });
          }
        }
        return up;
      });

      await createAuditLog({
        entityType: "CHEQUE_RECEIPT",
        entityId: chq.id,
        action: "UPDATE",
        summary: `Cheque ${chq.chequeNo} status changed to ${nextStatus}`,
        user,
      });
      return NextResponse.json({ record: updated });
    }

    if (action === "CREATE_QUOTATION" || action === "UPDATE_QUOTATION") {
      const denied = requireRole(user, MANAGEMENT_ROLES, "create or update quotations");
      if (denied) return denied;

      const items: Array<{ description: string; unit: string; qty: number; rate: number; amount: number }> =
        body.items || [];
      const totalAmount = items.reduce((s, it) => s + Number(it.amount || it.qty * it.rate), 0);

      if (action === "UPDATE_QUOTATION" && body.id) {
        const existing = await prisma.quotation.findUnique({ where: { id: body.id } });
        if (!existing || existing.companyId !== companyId) {
          return NextResponse.json({ error: "Quotation not found in active company" }, { status: 404 });
        }
        const nextVer = existing.currentVersion + 1;
        const updated = await prisma.quotation.update({
          where: { id: existing.id },
          data: {
            title: body.title || existing.title,
            itemsJson: JSON.stringify(items),
            totalAmount,
            currentVersion: nextVer,
            status: body.status || existing.status,
            updatedById: user.id,
          },
        });
        await createDocumentVersion({
          entityType: "QUOTATION",
          entityId: updated.id,
          versionNo: nextVer,
          snapshot: updated,
          changeNote: body.changeNote || `Updated to v${nextVer}`,
          user,
        });
        await createAuditLog({
          entityType: "QUOTATION",
          entityId: updated.id,
          action: "UPDATE",
          summary: `Updated Quotation ${updated.quoteNo} to v${nextVer}`,
          user,
        });
        return NextResponse.json({ record: updated });
      }

      const client = await prisma.client.findUnique({ where: { id: body.clientId } });
      if (!client || client.companyId !== companyId) {
        return NextResponse.json({ error: "Client not found in active company" }, { status: 404 });
      }

      const existingQuotes = await prisma.quotation.findMany({
        where: { companyId },
        select: { quoteNo: true },
      });
      const quoteNo =
        body.quoteNo ||
        nextSequenceNumber(
          "CE/QT/26-27/",
          existingQuotes.map((q: { quoteNo: string }) => q.quoteNo)
        );

      const created = await prisma.quotation.create({
        data: {
          companyId,
          clientId: body.clientId,
          siteId: body.siteId || null,
          quoteNo,
          quoteDate: body.quoteDate || new Date().toISOString().slice(0, 10),
          title: body.title,
          itemsJson: JSON.stringify(items),
          totalAmount,
          currentVersion: 1,
          status: body.status || "DRAFT",
          createdById: user.id,
        },
      });
      await createDocumentVersion({
        entityType: "QUOTATION",
        entityId: created.id,
        versionNo: 1,
        snapshot: created,
        changeNote: "Initial Quotation created",
        user,
      });
      await createAuditLog({
        entityType: "QUOTATION",
        entityId: created.id,
        action: "CREATE",
        summary: `Created Quotation ${created.quoteNo} (v1)`,
        user,
      });
      return NextResponse.json({ record: created });
    }

    if (action === "CREATE_WORK_ORDER") {
      const denied = requireRole(user, MANAGEMENT_ROLES, "issue work orders");
      if (denied) return denied;

      const [client, site] = await Promise.all([
        prisma.client.findUnique({ where: { id: body.clientId } }),
        prisma.site.findUnique({ where: { id: body.siteId } }),
      ]);
      if (!client || client.companyId !== companyId || !site || site.companyId !== companyId) {
        return NextResponse.json({ error: "Client or Site not found in active company" }, { status: 404 });
      }

      const items: Array<{ typeOfWork?: string; description: string; unit: string; qty: number; rate: number; amount: number }> =
        body.items || [];
      const contractValue = items.reduce((s, it) => s + Number(it.amount || it.qty * it.rate), 0);
      const existingWos = await prisma.workOrder.findMany({
        where: { companyId },
        select: { woNo: true },
      });
      const woNo =
        body.woNo ||
        nextSequenceNumber(
          "CE/WO/26-27/",
          existingWos.map((w: { woNo: string }) => w.woNo)
        );

      const created = await prisma.workOrder.create({
        data: {
          companyId,
          clientId: body.clientId,
          siteId: body.siteId,
          quotationId: body.quotationId || null,
          woNo,
          woDate: body.woDate || new Date().toISOString().slice(0, 10),
          title: body.title,
          itemsJson: JSON.stringify(items),
          currentVersion: 1,
          contractValue,
          status: body.status || "APPROVED",
          createdById: user.id,
        },
      });
      await createDocumentVersion({
        entityType: "WORK_ORDER",
        entityId: created.id,
        versionNo: 1,
        snapshot: created,
        changeNote: "Initial Work Order issued",
        user,
      });
      await createAuditLog({
        entityType: "WORK_ORDER",
        entityId: created.id,
        action: "CREATE",
        summary: `Issued Work Order ${created.woNo} (v1, ₹${contractValue})`,
        user,
      });
      return NextResponse.json({ record: created });
    }

    if (action === "CREATE_VARIATION_SHEET") {
      const denied = requireRole(user, ["ADMIN", "PROJECT_MANAGER"], "create variation sheets");
      if (denied) return denied;

      const wo = await prisma.workOrder.findUnique({ where: { id: body.workOrderId } });
      if (!wo || wo.companyId !== companyId) {
        return NextResponse.json(
          { error: "Variation Sheet requires an already issued Work Order in active company." },
          { status: 400 }
        );
      }

      const deltaItems: Array<{ description: string; unit: string; qty: number; rate: number; amount: number }> =
        body.items || [];
      const netDeltaAmount = deltaItems.reduce(
        (s, it) => s + Number(it.amount || it.qty * it.rate),
        0
      );
      const nextVer = wo.currentVersion + 1;
      const existingVs = await prisma.variationSheet.findMany({
        where: { companyId },
        select: { variationNo: true },
      });
      const variationNo =
        body.variationNo ||
        nextSequenceNumber(
          "CE/VS/26-27/",
          existingVs.map((v: { variationNo: string }) => v.variationNo)
        );

      const { vs, updatedWo } = await prisma.$transaction(async (tx) => {
        const createdVs = await tx.variationSheet.create({
          data: {
            companyId,
            workOrderId: wo.id,
            variationNo,
            date: body.date || new Date().toISOString().slice(0, 10),
            reason: body.reason,
            itemsJson: JSON.stringify(deltaItems),
            netDeltaAmount,
            createdVersionNo: nextVer,
            approvedById: user.id,
            createdById: user.id,
          },
        });

        const existingItems = JSON.parse(wo.itemsJson || "[]");
        const mergedItems = [...existingItems, ...deltaItems];
        const upWo = await tx.workOrder.update({
          where: { id: wo.id },
          data: {
            itemsJson: JSON.stringify(mergedItems),
            contractValue: Number((wo.contractValue + netDeltaAmount).toFixed(2)),
            currentVersion: nextVer,
            status: "AMENDED",
            updatedById: user.id,
          },
        });
        return { vs: createdVs, updatedWo: upWo };
      });

      await createDocumentVersion({
        entityType: "WORK_ORDER",
        entityId: wo.id,
        versionNo: nextVer,
        snapshot: updatedWo,
        changeNote: `Amended via Variation Sheet ${vs.variationNo}: ${body.reason}`,
        variationSheetId: vs.id,
        user,
      });
      await createAuditLog({
        entityType: "WORK_ORDER",
        entityId: wo.id,
        action: "AMEND",
        summary: `Work Order ${wo.woNo} amended to v${nextVer} via ${vs.variationNo} (₹${netDeltaAmount})`,
        user,
      });

      return NextResponse.json({ record: vs, workOrder: updatedWo });
    }

    if (action === "CREATE_ESCALATION") {
      const denied = requireRole(user, PROCUREMENT_ROLES, "log escalations");
      if (denied) return denied;

      const site = await prisma.site.findUnique({ where: { id: body.siteId } });
      if (!site || site.companyId !== companyId) {
        return NextResponse.json({ error: "Site not found in active company" }, { status: 404 });
      }

      const created = await prisma.escalationRecord.create({
        data: {
          companyId,
          siteId: body.siteId,
          workOrderId: body.workOrderId || null,
          type: body.type || "CHALLAN",
          challanRef: body.challanRef || null,
          variationSheetId: body.variationSheetId || null,
          date: body.date || new Date().toISOString().slice(0, 10),
          description: body.description,
          escalatedAmount: Number(body.escalatedAmount || 0),
          status: body.status || "OPEN",
          loggedById: user.id,
        },
      });
      await createAuditLog({
        entityType: "ESCALATION",
        entityId: created.id,
        action: "CREATE",
        summary: `Logged ${created.type} escalation ₹${created.escalatedAmount}`,
        user,
      });
      return NextResponse.json({ record: created });
    }

    return NextResponse.json({ error: "Unknown entry-log action" }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Entry log error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
