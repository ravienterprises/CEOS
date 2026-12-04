import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser, getActiveCompanyId } from "@/lib/auth";
import { computeCountdownDays } from "@/lib/domain";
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
      const invoice = await prisma.billingDocument.findUnique({
        where: { id: body.billingDocumentId },
      });
      if (!invoice) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });

      const amt = Number(body.amount);
      const count = await prisma.cashReceipt.count({ where: { companyId } });
      const receipt = await prisma.cashReceipt.create({
        data: {
          companyId,
          clientId: invoice.clientId,
          billingDocumentId: invoice.id,
          receiptNo: body.receiptNo || `CR-${String(count + 1).padStart(4, "0")}`,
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
      await prisma.billingDocument.update({
        where: { id: invoice.id },
        data: {
          amountCollected: newCollected,
          balanceOutstanding: newBalance,
          status: newBalance <= 0.01 ? "PAID" : "PARTIALLY_PAID",
        },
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
      const invoice = await prisma.billingDocument.findUnique({
        where: { id: body.billingDocumentId },
      });
      if (!invoice) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });

      const chq = await prisma.chequeReceipt.create({
        data: {
          companyId,
          clientId: invoice.clientId,
          billingDocumentId: invoice.id,
          chequeNo: body.chequeNo,
          bankName: body.bankName,
          chequeDate: body.chequeDate,
          amount: Number(body.amount),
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
      const chq = await prisma.chequeReceipt.findUnique({ where: { id: body.id } });
      if (!chq) return NextResponse.json({ error: "Cheque not found" }, { status: 404 });

      const nextStatus = body.claimStatus;
      const wasCleared = chq.claimStatus === "CLAIMED_CLEARED";
      const updated = await prisma.chequeReceipt.update({
        where: { id: chq.id },
        data: {
          claimStatus: nextStatus,
          clearedDate: nextStatus === "CLAIMED_CLEARED" ? new Date().toISOString().slice(0, 10) : null,
          reconciled: nextStatus === "CLAIMED_CLEARED",
        },
      });

      if (nextStatus === "CLAIMED_CLEARED" && !wasCleared) {
        const invoice = await prisma.billingDocument.findUnique({
          where: { id: chq.billingDocumentId },
        });
        if (invoice) {
          const newCollected = Number((invoice.amountCollected + chq.amount).toFixed(2));
          const newBalance = Number(Math.max(0, invoice.balanceOutstanding - chq.amount).toFixed(2));
          await prisma.billingDocument.update({
            where: { id: invoice.id },
            data: {
              amountCollected: newCollected,
              balanceOutstanding: newBalance,
              status: newBalance <= 0.01 ? "PAID" : "PARTIALLY_PAID",
            },
          });
        }
      }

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
      const items: Array<{ description: string; unit: string; qty: number; rate: number; amount: number }> =
        body.items || [];
      const totalAmount = items.reduce((s, it) => s + Number(it.amount || it.qty * it.rate), 0);

      if (action === "UPDATE_QUOTATION" && body.id) {
        const existing = await prisma.quotation.findUnique({ where: { id: body.id } });
        if (!existing) return NextResponse.json({ error: "Quotation not found" }, { status: 404 });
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

      const count = await prisma.quotation.count({ where: { companyId } });
      const created = await prisma.quotation.create({
        data: {
          companyId,
          clientId: body.clientId,
          siteId: body.siteId || null,
          quoteNo: body.quoteNo || `CE/QT/26-27/${String(count + 1).padStart(3, "0")}`,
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
      const items: Array<{ typeOfWork?: string; description: string; unit: string; qty: number; rate: number; amount: number }> =
        body.items || [];
      const contractValue = items.reduce((s, it) => s + Number(it.amount || it.qty * it.rate), 0);
      const count = await prisma.workOrder.count({ where: { companyId } });

      const created = await prisma.workOrder.create({
        data: {
          companyId,
          clientId: body.clientId,
          siteId: body.siteId,
          quotationId: body.quotationId || null,
          woNo: body.woNo || `CE/WO/26-27/${String(count + 1).padStart(3, "0")}`,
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
      const wo = await prisma.workOrder.findUnique({ where: { id: body.workOrderId } });
      if (!wo) {
        return NextResponse.json(
          { error: "Variation Sheet requires an already issued Work Order." },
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
      const vsCount = await prisma.variationSheet.count({ where: { companyId } });
      const variationNo =
        body.variationNo || `CE/VS/26-27/${String(vsCount + 1).padStart(3, "0")}`;

      const vs = await prisma.variationSheet.create({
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
      const updatedWo = await prisma.workOrder.update({
        where: { id: wo.id },
        data: {
          itemsJson: JSON.stringify(mergedItems),
          contractValue: Number((wo.contractValue + netDeltaAmount).toFixed(2)),
          currentVersion: nextVer,
          status: "AMENDED",
          updatedById: user.id,
        },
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
