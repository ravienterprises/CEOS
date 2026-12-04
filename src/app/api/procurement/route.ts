import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getSessionUser,
  getActiveCompanyId,
  requireRole,
  PROCUREMENT_ROLES,
  MANAGEMENT_ROLES,
} from "@/lib/auth";
import { addDaysToDateStr, computeCountdownDays, nextSequenceNumber } from "@/lib/domain";
import { createAuditLog } from "@/lib/audit";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const companyId = await getActiveCompanyId(user);
  const todayStr = new Date().toISOString().slice(0, 10);

  const [
    products,
    vendors,
    purchaseBills,
    deliveryChallans,
    machines,
    fleetLogs,
    repairs,
    stockMovements,
    sites,
    workers,
  ] = await Promise.all([
    prisma.product.findMany({ where: { companyId }, orderBy: { name: "asc" } }),
    prisma.vendor.findMany({ where: { companyId }, orderBy: { name: "asc" } }),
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
    prisma.machine.findMany({ where: { companyId }, orderBy: { assetCode: "asc" } }),
    prisma.machineFleetLog.findMany({
      where: { companyId },
      include: { machine: true },
      orderBy: { date: "desc" },
      take: 100,
    }),
    prisma.repairingUtilization.findMany({
      where: { companyId },
      include: { machine: true },
      orderBy: { date: "desc" },
    }),
    prisma.stockMovement.findMany({
      where: { companyId },
      include: { product: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.site.findMany({ where: { companyId }, orderBy: { name: "asc" } }),
    prisma.worker.findMany({ where: { companyId }, orderBy: { fullName: "asc" } }),
  ]);

  const purchaseBillsWithCountdown = purchaseBills.map((b) => ({
    ...b,
    daysLeft: computeCountdownDays(b.dueDate, todayStr),
  }));

  return NextResponse.json({
    products,
    vendors,
    purchaseBills: purchaseBillsWithCountdown,
    deliveryChallans,
    machines,
    fleetLogs,
    repairs,
    stockMovements,
    sites,
    workers,
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const denied = requireRole(user, PROCUREMENT_ROLES, "manage procurement and inventory");
  if (denied) return denied;

  const companyId = await getActiveCompanyId(user);
  const body = await req.json();
  const { action } = body;

  try {
    if (action === "CREATE_PRODUCT") {
      const mgmtDenied = requireRole(user, MANAGEMENT_ROLES, "create inventory SKUs");
      if (mgmtDenied) return mgmtDenied;

      const created = await prisma.product.create({
        data: {
          companyId,
          sku: body.sku,
          name: body.name,
          category: body.category || "A_TO_Z",
          unit: body.unit || "NOS",
          currentStock: Number(body.currentStock || 0),
          reorderLevel: Number(body.reorderLevel || 5),
          avgCost: Number(body.avgCost || 0),
        },
      });
      await createAuditLog({
        entityType: "PRODUCT",
        entityId: created.id,
        action: "CREATE",
        summary: `Added inventory product ${created.name} (${created.sku})`,
        user,
      });
      return NextResponse.json({ record: created });
    }

    if (action === "CREATE_PURCHASE_BILL") {
      const items: Array<{ productId?: string; name: string; qty: number; rate: number; amount: number }> =
        body.items || [];
      if (items.length === 0) {
        return NextResponse.json({ error: "Purchase bill requires at least one item" }, { status: 400 });
      }
      const vendor = await prisma.vendor.findUnique({ where: { id: body.vendorId } });
      if (!vendor || vendor.companyId !== companyId) {
        return NextResponse.json({ error: "Vendor not found in active company" }, { status: 404 });
      }

      const taxableAmount = items.reduce((s, it) => s + Number(it.amount || it.qty * it.rate), 0);
      const gstRate = Number(body.gstRate ?? 18);
      const gstAmount = Number(((taxableAmount * gstRate) / 100).toFixed(2));
      const totalAmount = Number((taxableAmount + gstAmount).toFixed(2));
      const billDate = body.billDate || new Date().toISOString().slice(0, 10);
      const dueDate = addDaysToDateStr(billDate, 45);

      const bill = await prisma.$transaction(async (tx) => {
        const createdBill = await tx.purchaseBill.create({
          data: {
            companyId,
            vendorId: body.vendorId,
            billNo: body.billNo,
            billDate,
            dueDate,
            category: body.category || "REPAIR_SPARES",
            itemsJson: JSON.stringify(items),
            taxableAmount,
            gstAmount,
            totalAmount,
            approvalStatus: "PENDING_ADMIN",
            reconcileStatus: "UNPAID",
            createdById: user.id,
          },
        });

        for (const it of items) {
          if (it.productId && Number(it.qty) > 0) {
            const prod = await tx.product.findUnique({ where: { id: it.productId } });
            if (!prod || prod.companyId !== companyId) {
              throw new Error("Linked inventory product not found in active company.");
            }
            await tx.product.update({
              where: { id: prod.id },
              data: {
                currentStock: { increment: Number(it.qty) },
                avgCost: Number(it.rate || 0),
              },
            });
            await tx.stockMovement.create({
              data: {
                companyId,
                productId: prod.id,
                purchaseBillId: createdBill.id,
                date: billDate,
                direction: "INWARD",
                qty: Number(it.qty),
                unitCost: Number(it.rate || 0),
                remarks: `Purchase Bill ${createdBill.billNo}`,
                createdById: user.id,
              },
            });
          }
        }

        await tx.payableRequest.create({
          data: {
            companyId,
            payableType: "MATERIAL_PURCHASE",
            referenceId: createdBill.id,
            referenceNo: createdBill.billNo,
            partyName: vendor.name,
            amount: totalAmount,
            dueDate,
            description: `Material Purchase (${createdBill.category}) - 45 day payment cycle`,
            approvalStatus: "PENDING_ADMIN",
            paymentStatus: "LOCKED_UNTIL_APPROVED",
            createdById: user.id,
          },
        });
        return createdBill;
      });

      await createAuditLog({
        entityType: "PURCHASE_BILL",
        entityId: bill.id,
        action: "CREATE",
        summary: `Logged purchase bill ${bill.billNo} (₹${totalAmount}), 45-day due ${dueDate}`,
        user,
      });

      return NextResponse.json({ record: bill });
    }

    if (action === "CREATE_DELIVERY_CHALLAN") {
      const company = await prisma.company.findUnique({ where: { id: companyId } });
      const existingDcs = await prisma.deliveryChallan.findMany({
        where: { companyId },
        select: { dcNo: true },
      });
      const dcNo =
        body.dcNo ||
        nextSequenceNumber(
          company?.dcPrefix || "CE/DC/26-27/",
          existingDcs.map((d: { dcNo: string }) => d.dcNo)
        );
      const items: Array<{ productId?: string; name: string; qty: number; unit: string }> =
        body.items || [];
      const machineIds: string[] = body.machineIds || [];
      const date = body.date || new Date().toISOString().slice(0, 10);
      const isOutward = body.direction === "OUTWARD_TO_SITE" || body.direction === "FOR_REPAIR";

      const dc = await prisma.$transaction(async (tx) => {
        const createdDc = await tx.deliveryChallan.create({
          data: {
            companyId,
            dcNo,
            date,
            siteId: body.siteId || null,
            vendorId: body.vendorId || null,
            direction: body.direction || "OUTWARD_TO_SITE",
            itemsJson: JSON.stringify(items),
            machineIdsJson: JSON.stringify(machineIds),
            operatorId: body.operatorId || null,
            remarks: body.remarks || null,
            status: "DELIVERED",
            createdById: user.id,
          },
        });

        for (const it of items) {
          if (it.productId && Number(it.qty) > 0) {
            const prod = await tx.product.findUnique({ where: { id: it.productId } });
            if (!prod || prod.companyId !== companyId) {
              throw new Error("Product not found in active company.");
            }
            const qtyNum = Number(it.qty);
            if (isOutward && prod.currentStock < qtyNum) {
              throw new Error(
                `Insufficient stock for ${prod.name}: available ${prod.currentStock} ${prod.unit}, requested ${qtyNum}.`
              );
            }
            await tx.product.update({
              where: { id: prod.id },
              data: {
                currentStock: isOutward ? { decrement: qtyNum } : { increment: qtyNum },
              },
            });
            await tx.stockMovement.create({
              data: {
                companyId,
                productId: prod.id,
                siteId: body.siteId || null,
                challanId: createdDc.id,
                date,
                direction: isOutward ? "OUTWARD" : "INWARD",
                qty: qtyNum,
                remarks: `Delivery Challan ${createdDc.dcNo}`,
                createdById: user.id,
              },
            });
          }
        }

        for (const mId of machineIds) {
          const machine = await tx.machine.findUnique({ where: { id: mId } });
          if (!machine || machine.companyId !== companyId) {
            throw new Error("Machine not found in active company.");
          }
          const nextStatus =
            body.direction === "RETURN_TO_OFFICE"
              ? "OFFICE"
              : body.direction === "FOR_REPAIR"
              ? "REPAIRING"
              : "AT_SITE";
          await tx.machine.update({
            where: { id: machine.id },
            data: {
              currentStatus: nextStatus,
              currentSiteId: nextStatus === "AT_SITE" ? body.siteId || null : null,
            },
          });
          await tx.machineFleetLog.create({
            data: {
              companyId,
              machineId: machine.id,
              date,
              logisticsAction: body.direction,
              fromLocation: body.direction === "RETURN_TO_OFFICE" ? "Site" : "Office Store",
              toLocation: body.direction === "RETURN_TO_OFFICE" ? "Office Store" : "Site",
              operatorId: body.operatorId || null,
              challanId: createdDc.id,
              remarks: body.remarks || null,
              createdById: user.id,
            },
          });
        }
        return createdDc;
      });

      await createAuditLog({
        entityType: "DELIVERY_CHALLAN",
        entityId: dc.id,
        action: "CREATE",
        summary: `Issued Delivery Challan ${dc.dcNo} (${dc.direction})`,
        user,
      });

      return NextResponse.json({ record: dc });
    }

    if (action === "LOG_MACHINE_FLEET") {
      const machine = await prisma.machine.findUnique({ where: { id: body.machineId } });
      if (!machine || machine.companyId !== companyId) {
        return NextResponse.json({ error: "Machine not found in active company" }, { status: 404 });
      }

      const nextStatus =
        body.logisticsAction === "RETURN_TO_OFFICE" || body.logisticsAction === "REPAIR_TO_OFFICE"
          ? "OFFICE"
          : body.logisticsAction === "SITE_TO_REPAIRING"
          ? "REPAIRING"
          : "AT_SITE";

      const log = await prisma.$transaction(async (tx) => {
        await tx.machine.update({
          where: { id: machine.id },
          data: {
            currentStatus: nextStatus,
            currentSiteId: body.siteId || null,
          },
        });

        return tx.machineFleetLog.create({
          data: {
            companyId,
            machineId: machine.id,
            date: body.date || new Date().toISOString().slice(0, 10),
            logisticsAction: body.logisticsAction,
            fromLocation: body.fromLocation || "",
            toLocation: body.toLocation || "",
            operatorId: body.operatorId || null,
            remarks: body.remarks || null,
            createdById: user.id,
          },
        });
      });
      return NextResponse.json({ record: log });
    }

    if (action === "CREATE_REPAIR") {
      const machine = await prisma.machine.findUnique({ where: { id: body.machineId } });
      if (!machine || machine.companyId !== companyId) {
        return NextResponse.json({ error: "Machine not found in active company" }, { status: 404 });
      }

      const spareParts: Array<{ productId?: string; name: string; qty: number; unitCost: number; amount: number }> =
        body.spareParts || [];
      const sparesCost = spareParts.reduce((s, p) => s + Number(p.amount || p.qty * p.unitCost), 0);
      const laborCharge = Number(body.laborCharge || 0);
      const totalRepairCost = Number((sparesCost + laborCharge).toFixed(2));
      const date = body.date || new Date().toISOString().slice(0, 10);

      const repair = await prisma.$transaction(async (tx) => {
        const createdRepair = await tx.repairingUtilization.create({
          data: {
            companyId,
            machineId: machine.id,
            siteId: body.siteId || null,
            date,
            issueDescription: body.issueDescription,
            vendorOrInternal: body.vendorOrInternal || "INTERNAL",
            sparePartsJson: JSON.stringify(spareParts),
            sparesCost,
            laborCharge,
            totalRepairCost,
            loggedById: user.id,
          },
        });

        for (const sp of spareParts) {
          if (sp.productId && Number(sp.qty) > 0) {
            const prod = await tx.product.findUnique({ where: { id: sp.productId } });
            if (!prod || prod.companyId !== companyId) {
              throw new Error("Spare part product not found in active company.");
            }
            const qtyNum = Number(sp.qty);
            if (prod.currentStock < qtyNum) {
              throw new Error(
                `Insufficient spare stock for ${prod.name}: available ${prod.currentStock}, requested ${qtyNum}.`
              );
            }
            await tx.product.update({
              where: { id: prod.id },
              data: { currentStock: { decrement: qtyNum } },
            });
            await tx.stockMovement.create({
              data: {
                companyId,
                productId: prod.id,
                machineId: machine.id,
                repairId: createdRepair.id,
                date,
                direction: "OUTWARD",
                qty: qtyNum,
                unitCost: Number(sp.unitCost || 0),
                remarks: `Repairing utilization: ${body.issueDescription}`,
                createdById: user.id,
              },
            });
          }
        }
        return createdRepair;
      });

      await createAuditLog({
        entityType: "REPAIR_UTILIZATION",
        entityId: repair.id,
        action: "CREATE",
        summary: `Logged machine repair ₹${totalRepairCost} (${spareParts.length} spare items)`,
        user,
      });

      return NextResponse.json({ record: repair });
    }

    return NextResponse.json({ error: "Unknown procurement action" }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Procurement error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
