import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser, getActiveCompanyId, requireRole, FINANCE_ROLES } from "@/lib/auth";
import { applyCreditNoteMath, nextSequenceNumber } from "@/lib/domain";
import { createAuditLog, createDocumentVersion } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const companyId = await getActiveCompanyId(user);
  const versionsParam = req.nextUrl.searchParams.get("versions");
  if (versionsParam) {
    const [entityType, entityId] = versionsParam.split(":");
    // Verify record belongs to active companyId before disclosing version history
    let ownsRecord = false;
    if (entityType === "BILLING_DOC") {
      const rec = await prisma.billingDocument.findUnique({ where: { id: entityId } });
      ownsRecord = Boolean(rec && rec.companyId === companyId);
    } else if (entityType === "WORK_ORDER") {
      const rec = await prisma.workOrder.findUnique({ where: { id: entityId } });
      ownsRecord = Boolean(rec && rec.companyId === companyId);
    } else if (entityType === "QUOTATION") {
      const rec = await prisma.quotation.findUnique({ where: { id: entityId } });
      ownsRecord = Boolean(rec && rec.companyId === companyId);
    }
    if (!ownsRecord) {
      return NextResponse.json({ error: "Document not found in active company" }, { status: 404 });
    }

    const [versions, logs] = await Promise.all([
      prisma.documentVersion.findMany({
        where: { entityType, entityId },
        orderBy: { versionNo: "desc" },
      }),
      prisma.auditLog.findMany({
        where: { entityType, entityId },
        orderBy: { createdAt: "desc" },
      }),
    ]);
    return NextResponse.json({ versions, logs });
  }

  const [docs, clients, sites, workOrders, company, auditLogs] = await Promise.all([
    prisma.billingDocument.findMany({
      where: { companyId },
      include: { client: true, site: true },
      orderBy: [{ docDate: "desc" }, { createdAt: "desc" }],
    }),
    prisma.client.findMany({ where: { companyId }, orderBy: { name: "asc" } }),
    prisma.site.findMany({ where: { companyId }, include: { client: true }, orderBy: { name: "asc" } }),
    prisma.workOrder.findMany({ where: { companyId }, orderBy: { woDate: "desc" } }),
    prisma.company.findUnique({ where: { id: companyId } }),
    prisma.auditLog.findMany({
      where: { entityType: { in: ["BILLING_DOC", "WORK_ORDER", "QUOTATION"] } },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
  ]);

  return NextResponse.json({ docs, clients, sites, workOrders, company, auditLogs });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const denied = requireRole(user, FINANCE_ROLES, "create or modify billing documents");
  if (denied) return denied;

  const companyId = await getActiveCompanyId(user);
  const body = await req.json();
  const { action } = body;

  try {
    if (action === "CREATE_BILL" || action === "UPDATE_BILL") {
      const [company, client, site] = await Promise.all([
        prisma.company.findUnique({ where: { id: companyId } }),
        prisma.client.findUnique({ where: { id: body.clientId } }),
        prisma.site.findUnique({ where: { id: body.siteId } }),
      ]);
      if (!company || !client || !site) {
        return NextResponse.json({ error: "Company, Client, and Site are required" }, { status: 400 });
      }
      if (client.companyId !== companyId || site.companyId !== companyId) {
        return NextResponse.json({ error: "Client or Site does not belong to active company" }, { status: 403 });
      }

      const docCategory: string = body.docCategory || "GST_INVOICE";
      const items: Array<{
        description: string;
        hsnSac?: string;
        unit: string;
        prevQty?: number;
        currQty?: number;
        qty: number;
        rate: number;
        gstRate?: number;
        amount?: number;
      }> = body.items || [];

      if (items.length === 0) {
        return NextResponse.json({ error: "At least one line item is required" }, { status: 400 });
      }

      const isWithoutGst = docCategory === "WITHOUT_GST";
      const isIntraState = company.stateCode === client.stateCode;

      let taxableSubtotal = 0;
      let cgst = 0;
      let sgst = 0;
      let igst = 0;

      for (const it of items) {
        const qty = Number(it.qty);
        const rate = Number(it.rate);
        if (qty < 0 || rate < 0) {
          return NextResponse.json({ error: "Item quantity and rate must be non-negative" }, { status: 400 });
        }
        const lineAmt = Number((qty * rate).toFixed(2));
        taxableSubtotal += lineAmt;
        const rateGst = isWithoutGst ? 0 : Number(it.gstRate ?? 18);
        const gstAmt = (lineAmt * rateGst) / 100;
        if (isIntraState) {
          cgst += gstAmt / 2;
          sgst += gstAmt / 2;
        } else {
          igst += gstAmt;
        }
      }

      taxableSubtotal = Number(taxableSubtotal.toFixed(2));
      cgst = Number(cgst.toFixed(2));
      sgst = Number(sgst.toFixed(2));
      igst = Number(igst.toFixed(2));
      const grossTotal = Number((taxableSubtotal + cgst + sgst + igst).toFixed(2));

      // Strict Credit Note (CN) validation & invoice deduction
      if (docCategory === "CN") {
        if (action === "UPDATE_BILL") {
          return NextResponse.json(
            { error: "Credit Notes cannot be edited after deduction; issue a Debit Note instead." },
            { status: 400 }
          );
        }
        if (!body.linkedInvoiceId) {
          return NextResponse.json(
            { error: "Credit Note (CN) can ONLY be generated against an already issued Invoice." },
            { status: 400 }
          );
        }
        const targetInvoice = await prisma.billingDocument.findUnique({
          where: { id: body.linkedInvoiceId },
        });
        if (
          !targetInvoice ||
          targetInvoice.companyId !== companyId ||
          targetInvoice.docCategory === "CN" ||
          targetInvoice.docCategory === "PI"
        ) {
          return NextResponse.json(
            { error: "Invalid target invoice selected for Credit Note." },
            { status: 400 }
          );
        }

        const updatedMath = applyCreditNoteMath(targetInvoice, grossTotal);
        const existingCns = await prisma.billingDocument.findMany({
          where: { companyId, docCategory: "CN" },
          select: { docNo: true },
        });
        const docNo =
          body.docNo ||
          nextSequenceNumber(
            company.cnPrefix,
            existingCns.map((d: { docNo: string }) => d.docNo)
          );

        const cnDoc = await prisma.$transaction(async (tx) => {
          const createdCn = await tx.billingDocument.create({
            data: {
              companyId,
              clientId: client.id,
              siteId: site.id,
              workOrderId: body.workOrderId || targetInvoice.workOrderId || null,
              docCategory: "CN",
              docNo,
              docDate: body.docDate || new Date().toISOString().slice(0, 10),
              dueDate: body.docDate || new Date().toISOString().slice(0, 10),
              currentVersion: 1,
              linkedInvoiceId: targetInvoice.id,
              itemsJson: JSON.stringify(items),
              taxableSubtotal,
              cgst,
              sgst,
              igst,
              grossTotal,
              netEffectiveValue: grossTotal,
              balanceOutstanding: 0,
              status: "ISSUED",
              notes: body.notes || `Applied against ${targetInvoice.docNo}`,
              createdById: user.id,
            },
          });

          await tx.billingDocument.update({
            where: { id: targetInvoice.id },
            data: {
              cnAppliedDeduction: updatedMath.cnAppliedDeduction,
              netEffectiveValue: updatedMath.netEffectiveValue,
              balanceOutstanding: updatedMath.balanceOutstanding,
              status: updatedMath.status,
              updatedById: user.id,
            },
          });

          return createdCn;
        });

        await createDocumentVersion({
          entityType: "BILLING_DOC",
          entityId: cnDoc.id,
          versionNo: 1,
          snapshot: cnDoc,
          changeNote: `Credit Note issued & deducted ₹${grossTotal} from ${targetInvoice.docNo}`,
          user,
        });
        await createAuditLog({
          entityType: "BILLING_DOC",
          entityId: targetInvoice.id,
          action: "CN_APPLIED",
          summary: `CN ${cnDoc.docNo} (₹${grossTotal}) deducted from ${targetInvoice.docNo}`,
          user,
        });

        return NextResponse.json({ record: cnDoc });
      }

      const tdsPercent = Number(
        body.tdsPercent ?? (isWithoutGst || docCategory === "DN" ? 0 : client.defaultTdsPercent)
      );
      const retentionPercent = Number(
        body.retentionPercent ?? (docCategory === "DN" || isWithoutGst ? 0 : site.retentionPercent)
      );
      const tdsDeducted = Number(((taxableSubtotal * tdsPercent) / 100).toFixed(2));
      const retentionHeld = Number(((taxableSubtotal * retentionPercent) / 100).toFixed(2));
      const balanceOutstanding = Number(
        Math.max(0, grossTotal - tdsDeducted - retentionHeld).toFixed(2)
      );

      if (action === "UPDATE_BILL" && body.id) {
        const existing = await prisma.billingDocument.findUnique({ where: { id: body.id } });
        if (!existing || existing.companyId !== companyId) {
          return NextResponse.json({ error: "Document not found in active company" }, { status: 404 });
        }
        if (existing.docCategory === "CN" || existing.status === "CONVERTED") {
          return NextResponse.json(
            { error: `Cannot edit ${existing.docCategory} with status ${existing.status}.` },
            { status: 400 }
          );
        }

        const nextVer = existing.currentVersion + 1;
        const netEffective = Number(Math.max(0, grossTotal - existing.cnAppliedDeduction).toFixed(2));
        const newBal = Number(
          Math.max(0, netEffective - tdsDeducted - retentionHeld - existing.amountCollected).toFixed(2)
        );

        const updated = await prisma.billingDocument.update({
          where: { id: existing.id },
          data: {
            docDate: body.docDate || existing.docDate,
            dueDate: body.dueDate || existing.dueDate,
            itemsJson: JSON.stringify(items),
            taxableSubtotal,
            cgst,
            sgst,
            igst,
            grossTotal,
            netEffectiveValue: netEffective,
            tdsPercent,
            tdsDeducted,
            retentionPercent,
            retentionHeld,
            balanceOutstanding: newBal,
            currentVersion: nextVer,
            notes: body.notes ?? existing.notes,
            updatedById: user.id,
          },
        });

        await createDocumentVersion({
          entityType: "BILLING_DOC",
          entityId: updated.id,
          versionNo: nextVer,
          snapshot: updated,
          changeNote: body.changeNote || `Edited to v${nextVer} by ${user.name}`,
          user,
        });
        await createAuditLog({
          entityType: "BILLING_DOC",
          entityId: updated.id,
          action: "UPDATE",
          summary: `Edited ${updated.docNo} (${updated.docCategory}) to v${nextVer}`,
          user,
        });

        return NextResponse.json({ record: updated });
      }

      const prefixMap: Record<string, string> = {
        PI: company.piPrefix,
        TI: company.tiPrefix,
        GST_INVOICE: company.tiPrefix,
        WITHOUT_GST: "CE/NG/26-27/",
        RA_BILL: "CE/RA/26-27/",
        BOQ_BILL: "CE/BOQ/26-27/",
        TA_BILL: "CE/TA/26-27/",
        DN: company.dnPrefix,
      };
      const existingDocs = await prisma.billingDocument.findMany({
        where: { companyId, docCategory },
        select: { docNo: true },
      });
      const docNo =
        body.docNo ||
        nextSequenceNumber(
          prefixMap[docCategory] || company.tiPrefix,
          existingDocs.map((d: { docNo: string }) => d.docNo)
        );

      const created = await prisma.billingDocument.create({
        data: {
          companyId,
          clientId: client.id,
          siteId: site.id,
          workOrderId: body.workOrderId || null,
          docCategory,
          docNo,
          docDate: body.docDate || new Date().toISOString().slice(0, 10),
          dueDate: body.dueDate || new Date().toISOString().slice(0, 10),
          currentVersion: 1,
          linkedInvoiceId: body.linkedInvoiceId || null,
          itemsJson: JSON.stringify(items),
          taxableSubtotal,
          cgst,
          sgst,
          igst,
          grossTotal,
          cnAppliedDeduction: 0,
          netEffectiveValue: grossTotal,
          tdsPercent,
          tdsDeducted,
          retentionPercent,
          retentionHeld,
          amountCollected: 0,
          balanceOutstanding,
          status: "ISSUED",
          notes: body.notes || null,
          createdById: user.id,
          updatedById: user.id,
        },
      });

      await createDocumentVersion({
        entityType: "BILLING_DOC",
        entityId: created.id,
        versionNo: 1,
        snapshot: created,
        changeNote: `Initial ${docCategory} issued & logged in ledger`,
        user,
      });
      await createAuditLog({
        entityType: "BILLING_DOC",
        entityId: created.id,
        action: "CREATE",
        summary: `Generated ${docCategory} ${created.docNo} (₹${created.grossTotal})`,
        user,
      });

      return NextResponse.json({ record: created });
    }

    if (action === "CONVERT_PI_TO_TI") {
      const pi = await prisma.billingDocument.findUnique({ where: { id: body.id } });
      if (!pi || pi.companyId !== companyId || pi.docCategory !== "PI") {
        return NextResponse.json({ error: "Proforma Invoice not found in active company" }, { status: 404 });
      }
      if (pi.status === "CONVERTED") {
        return NextResponse.json({ error: "Proforma Invoice already converted to Tax Invoice" }, { status: 400 });
      }
      const company = await prisma.company.findUnique({ where: { id: companyId } });
      const existingTis = await prisma.billingDocument.findMany({
        where: { companyId, docCategory: "TI" },
        select: { docNo: true },
      });
      const tiNo = nextSequenceNumber(
        company?.tiPrefix || "CE/TI/26-27/",
        existingTis.map((d: { docNo: string }) => d.docNo)
      );

      const ti = await prisma.$transaction(async (tx) => {
        const createdTi = await tx.billingDocument.create({
          data: {
            companyId,
            clientId: pi.clientId,
            siteId: pi.siteId,
            workOrderId: pi.workOrderId,
            docCategory: "TI",
            docNo: tiNo,
            docDate: new Date().toISOString().slice(0, 10),
            dueDate: pi.dueDate,
            currentVersion: 1,
            linkedInvoiceId: pi.id,
            itemsJson: pi.itemsJson,
            taxableSubtotal: pi.taxableSubtotal,
            cgst: pi.cgst,
            sgst: pi.sgst,
            igst: pi.igst,
            grossTotal: pi.grossTotal,
            netEffectiveValue: pi.grossTotal,
            tdsPercent: pi.tdsPercent,
            tdsDeducted: pi.tdsDeducted,
            retentionPercent: pi.retentionPercent,
            retentionHeld: pi.retentionHeld,
            balanceOutstanding: pi.balanceOutstanding,
            status: "ISSUED",
            notes: `Converted from ${pi.docNo}`,
            createdById: user.id,
          },
        });

        await tx.billingDocument.update({
          where: { id: pi.id },
          data: { status: "CONVERTED", updatedById: user.id },
        });
        return createdTi;
      });

      await createDocumentVersion({
        entityType: "BILLING_DOC",
        entityId: ti.id,
        versionNo: 1,
        snapshot: ti,
        changeNote: `Converted from Proforma Invoice ${pi.docNo}`,
        user,
      });
      await createAuditLog({
        entityType: "BILLING_DOC",
        entityId: ti.id,
        action: "CREATE",
        summary: `Converted ${pi.docNo} to Tax Invoice ${ti.docNo}`,
        user,
      });

      return NextResponse.json({ record: ti });
    }

    return NextResponse.json({ error: "Unknown billing action" }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Billing failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
