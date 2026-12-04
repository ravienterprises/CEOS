import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser, getActiveCompanyId } from "@/lib/auth";
import { addDaysToDateStr, computeCountdownDays } from "@/lib/domain";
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

  const companyId = await getActiveCompanyId(user);
  const body = await req.json();
  const { action } = body;

  try {
    if (action === "CREATE_PRODUCT") {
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
      const taxableAmount = items.reduce((s, it) => s + Number(it.amount || it.qty * it.rate), 0);
      const gstRate = Number(body.gstRate ?? 18);
      const gstAmount = Number(((taxableAmount * gstRate) / 100).toFixed(2));
      const totalAmount = Number((taxableAmount + gstAmount).toFixed(2));
      const billDate = body.billDate || new Date().toISOString().slice(0, 10);
      const dueDate = addDaysToDateStr(billDate, 45);

      const vendor = await prisma.vendor.findUnique({ where: { id: body.vendorId } });

      const bill = await prisma.purchaseBill.create({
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

      // Inward stock movements
      for (const it of items) {
        if (it.productId && Number(it.qty) > 0) {
          await prisma.product.update({
            where: { id: it.productId },
            data: {
              currentStock: { increment: Number(it.qty) },
              avgCost: Number(it.rate || 0),
            },
          });
          await prisma.stockMovement.create({
            data: {
              companyId,
              productId: it.productId,
              purchaseBillId: bill.id,
              date: billDate,
              direction: "INWARD",
              qty: Number(it.qty),
              unitCost: Number(it.rate || 0),
              remarks: `Purchase Bill ${bill.billNo}`,
              createdById: user.id,
            },
          });
        }
      }

      // Create Admin Approval-Gated Payable Request
      await prisma.payableRequest.create({
        data: {
          companyId,
          payableType: "MATERIAL_PURCHASE",
          referenceId: bill.id,
          referenceNo: bill.billNo,
          partyName: vendor?.name || "Vendor",
          amount: totalAmount,
          dueDate,
          description: `Material Purchase (${bill.category}) - 45 day payment cycle`,
          approvalStatus: "PENDING_ADMIN",
          paymentStatus: "LOCKED_UNTIL_APPROVED",
          createdById: user.id,
        },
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
      const count = await prisma.deliveryChallan.count({ where: { companyId } });
      const dcNo = body.dcNo || `${company?.dcPrefix || "CE/DC/26-27/"}${String(count + 1).padStart(3, "0")}`;
      const items: Array<{ productId?: string; name: string; qty: number; unit: string }> =
        body.items || [];
      const machineIds: string[] = body.machineIds || [];
      const date = body.date || new Date().toISOString().slice(0, 10);

      const dc = await prisma.deliveryChallan.create({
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

      const isOutward = body.direction === "OUTWARD_TO_SITE" || body.direction === "FOR_REPAIR";
      for (const it of items) {
        if (it.productId && Number(it.qty) > 0) {
          await prisma.product.update({
            where: { id: it.productId },
            data: {
              currentStock: isOutward
                ? { decrement: Number(it.qty) }
                : { increment: Number(it.qty) },
            },
          });
          await prisma.stockMovement.create({
            data: {
              companyId,
              productId: it.productId,
              siteId: body.siteId || null,
              challanId: dc.id,
              date,
              direction: isOutward ? "OUTWARD" : "INWARD",
              qty: Number(it.qty),
              remarks: `Delivery Challan ${dc.dcNo}`,
              createdById: user.id,
            },
          });
        }
      }

      for (const mId of machineIds) {
        const nextStatus =
          body.direction === "RETURN_TO_OFFICE"
            ? "OFFICE"
            : body.direction === "FOR_REPAIR"
            ? "REPAIRING"
            : "AT_SITE";
        await prisma.machine.update({
          where: { id: mId },
          data: {
            currentStatus: nextStatus,
            currentSiteId: nextStatus === "AT_SITE" ? body.siteId || null : null,
          },
        });
        await prisma.machineFleetLog.create({
          data: {
            companyId,
            machineId: mId,
            date,
            logisticsAction: body.direction,
            fromLocation: body.direction === "RETURN_TO_OFFICE" ? "Site" : "Office Store",
            toLocation: body.direction === "RETURN_TO_OFFICE" ? "Office Store" : "Site",
            operatorId: body.operatorId || null,
            challanId: dc.id,
            remarks: body.remarks || null,
            createdById: user.id,
          },
        });
      }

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
      const nextStatus =
        body.logisticsAction === "RETURN_TO_OFFICE" || body.logisticsAction === "REPAIR_TO_OFFICE"
          ? "OFFICE"
          : body.logisticsAction === "SITE_TO_REPAIRING"
          ? "REPAIRING"
          : "AT_SITE";

      await prisma.machine.update({
        where: { id: body.machineId },
        data: {
          currentStatus: nextStatus,
          currentSiteId: body.siteId || null,
        },
      });

      const log = await prisma.machineFleetLog.create({
        data: {
          companyId,
          machineId: body.machineId,
          date: body.date || new Date().toISOString().slice(0, 10),
          logisticsAction: body.logisticsAction,
          fromLocation: body.fromLocation || "",
          toLocation: body.toLocation || "",
          operatorId: body.operatorId || null,
          remarks: body.remarks || null,
          createdById: user.id,
        },
      });
      return NextResponse.json({ record: log });
    }

    if (action === "CREATE_REPAIR") {
      const spareParts: Array<{ productId?: string; name: string; qty: number; unitCost: number; amount: number }> =
        body.spareParts || [];
      const sparesCost = spareParts.reduce((s, p) => s + Number(p.amount || p.qty * p.unitCost), 0);
      const laborCharge = Number(body.laborCharge || 0);
      const totalRepairCost = Number((sparesCost + laborCharge).toFixed(2));
      const date = body.date || new Date().toISOString().slice(0, 10);

      const repair = await prisma.repairingUtilization.create({
        data: {
          companyId,
          machineId: body.machineId,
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
          await prisma.product.update({
            where: { id: sp.productId },
            data: { currentStock: { decrement: Number(sp.qty) } },
          });
          await prisma.stockMovement.create({
            data: {
              companyId,
              productId: sp.productId,
              machineId: body.machineId,
              repairId: repair.id,
              date,
              direction: "OUTWARD",
              qty: Number(sp.qty),
              unitCost: Number(sp.unitCost || 0),
              remarks: `Repairing utilization: ${body.issueDescription}`,
              createdById: user.id,
            },
          });
        }
      }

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
