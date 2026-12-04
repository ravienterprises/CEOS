import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getSessionUser,
  getActiveCompanyId,
  hashPassword,
  requireRole,
  MANAGEMENT_ROLES,
  OPS_ROLES,
} from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const companyId = await getActiveCompanyId(user);
  const type = req.nextUrl.searchParams.get("type") || "all";

  if (type === "companies") {
    const companies = await prisma.company.findMany({ orderBy: { createdAt: "asc" } });
    return NextResponse.json({ companies });
  }

  const [companies, clients, sites, vendors, workers, machines, users, circulars] =
    await Promise.all([
      prisma.company.findMany({ orderBy: { createdAt: "asc" } }),
      prisma.client.findMany({
        where: { companyId },
        include: { sites: true },
        orderBy: { name: "asc" },
      }),
      prisma.site.findMany({
        where: { companyId },
        include: { client: true },
        orderBy: { name: "asc" },
      }),
      prisma.vendor.findMany({ where: { companyId }, orderBy: { name: "asc" } }),
      prisma.worker.findMany({ where: { companyId }, orderBy: { empCode: "asc" } }),
      prisma.machine.findMany({ where: { companyId }, orderBy: { assetCode: "asc" } }),
      prisma.user.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          linkedWorkerId: true,
          defaultCompanyId: true,
          isActive: true,
          createdAt: true,
        },
        orderBy: { name: "asc" },
      }),
      prisma.circular.findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
      }),
    ]);

  return NextResponse.json({
    companies,
    clients,
    sites,
    vendors,
    workers,
    machines,
    users,
    circulars,
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const companyId = await getActiveCompanyId(user);
  const body = await req.json();
  const { entity, data } = body;

  try {
    if (entity === "COMPANY") {
      const denied = requireRole(user, ["ADMIN"], "create company profiles");
      if (denied) return denied;

      const created = await prisma.company.create({
        data: {
          code: data.code,
          name: data.name,
          tradeName: data.tradeName || data.name,
          gstin: data.gstin || null,
          pan: data.pan || null,
          tan: data.tan || null,
          stateCode: data.stateCode || "27",
          address: data.address || null,
          phone: data.phone || null,
          email: data.email || null,
          bankName: data.bankName || null,
          accountNo: data.accountNo || null,
          ifsc: data.ifsc || null,
          branch: data.branch || null,
        },
      });
      await createAuditLog({
        entityType: "COMPANY",
        entityId: created.id,
        action: "CREATE",
        summary: `Created company profile ${created.name}`,
        user,
      });
      return NextResponse.json({ record: created });
    }

    if (entity === "CLIENT") {
      const denied = requireRole(user, MANAGEMENT_ROLES, "create clients");
      if (denied) return denied;

      const created = await prisma.client.create({
        data: {
          companyId,
          name: data.name,
          gstin: data.gstin || null,
          pan: data.pan || null,
          stateCode: data.stateCode || "27",
          billingAddress: data.billingAddress || null,
          contactPerson: data.contactPerson || null,
          phone: data.phone || null,
          email: data.email || null,
          defaultTdsPercent: Number(data.defaultTdsPercent ?? 2),
          creditDays: Number(data.creditDays ?? 30),
          contactsJson: JSON.stringify(data.contacts || []),
        },
      });
      await createAuditLog({
        entityType: "CLIENT",
        entityId: created.id,
        action: "CREATE",
        summary: `Created client ${created.name}`,
        user,
      });
      return NextResponse.json({ record: created });
    }

    if (entity === "SITE") {
      const denied = requireRole(user, MANAGEMENT_ROLES, "create sites");
      if (denied) return denied;

      const client = await prisma.client.findUnique({ where: { id: data.clientId } });
      if (!client || client.companyId !== companyId) {
        return NextResponse.json({ error: "Client not found in active company" }, { status: 404 });
      }

      const created = await prisma.site.create({
        data: {
          companyId,
          clientId: data.clientId,
          code: data.code,
          name: data.name,
          location: data.location || null,
          contactName: data.contactName || null,
          contactPhone: data.contactPhone || null,
          contactEmail: data.contactEmail || null,
          retentionPercent: Number(data.retentionPercent ?? 5),
          status: data.status || "ACTIVE",
        },
      });
      await createAuditLog({
        entityType: "SITE",
        entityId: created.id,
        action: "CREATE",
        summary: `Created site ${created.name} (${created.code})`,
        user,
      });
      return NextResponse.json({ record: created });
    }

    if (entity === "VENDOR") {
      const denied = requireRole(user, MANAGEMENT_ROLES, "create vendors");
      if (denied) return denied;

      const created = await prisma.vendor.create({
        data: {
          companyId,
          name: data.name,
          gstin: data.gstin || null,
          pan: data.pan || null,
          category: data.category || "SPARES",
          address: data.address || null,
          contactPerson: data.contactPerson || null,
          phone: data.phone || null,
          email: data.email || null,
          bankName: data.bankName || null,
          accountNo: data.accountNo || null,
          ifsc: data.ifsc || null,
          paymentTermsDays: Number(data.paymentTermsDays ?? 45),
          contactsJson: JSON.stringify(data.contacts || []),
        },
      });
      await createAuditLog({
        entityType: "VENDOR",
        entityId: created.id,
        action: "CREATE",
        summary: `Created vendor ${created.name}`,
        user,
      });
      return NextResponse.json({ record: created });
    }

    if (entity === "WORKER") {
      const denied = requireRole(user, MANAGEMENT_ROLES, "onboard workers");
      if (denied) return denied;

      const created = await prisma.worker.create({
        data: {
          companyId,
          empCode: data.empCode,
          fullName: data.fullName,
          phone: data.phone,
          emergencyPhone: data.emergencyPhone || null,
          roleType: data.roleType || "OPERATOR",
          skills: data.skills || "Core Cutting",
          baseShiftWage: Number(data.baseShiftWage ?? 850),
          ot15Multiplier: Number(data.ot15Multiplier ?? 1.5),
          ot20Multiplier: Number(data.ot20Multiplier ?? 2.0),
          dailyBhatta: Number(data.dailyBhatta ?? 150),
          aadhaarNo: data.aadhaarNo || null,
          pan: data.pan || null,
          licenseNo: data.licenseNo || null,
          licenseExpiry: data.licenseExpiry || null,
          bankAccount: data.bankAccount || null,
          ifsc: data.ifsc || null,
          upiId: data.upiId || null,
          onboardingStatus: data.onboardingStatus || "ACTIVE",
          joinedAt: data.joinedAt || new Date().toISOString().slice(0, 10),
          notes: data.notes || null,
        },
      });
      await createAuditLog({
        entityType: "WORKER",
        entityId: created.id,
        action: "CREATE",
        summary: `Onboarded ${created.roleType} ${created.fullName} (${created.empCode})`,
        user,
      });
      return NextResponse.json({ record: created });
    }

    if (entity === "MACHINE") {
      const denied = requireRole(user, MANAGEMENT_ROLES, "add machinery");
      if (denied) return denied;

      const created = await prisma.machine.create({
        data: {
          companyId,
          assetCode: data.assetCode,
          name: data.name,
          type: data.type || "Core Cutting Machine",
          serialNo: data.serialNo || null,
          ownership: data.ownership || "OWNED",
          currentStatus: data.currentStatus || "OFFICE",
          currentSiteId: data.currentSiteId || null,
          hourlyCost: Number(data.hourlyCost ?? 250),
        },
      });
      await createAuditLog({
        entityType: "MACHINE",
        entityId: created.id,
        action: "CREATE",
        summary: `Added machine ${created.assetCode} - ${created.name}`,
        user,
      });
      return NextResponse.json({ record: created });
    }

    if (entity === "USER") {
      const denied = requireRole(user, ["ADMIN"], "create users");
      if (denied) return denied;

      const passwordHash = await hashPassword(data.password || "ceos123");
      const created = await prisma.user.create({
        data: {
          name: data.name,
          email: String(data.email).trim().toLowerCase(),
          phone: data.phone || null,
          passwordHash,
          role: data.role || "SITE_ENGINEER",
          linkedWorkerId: data.linkedWorkerId || null,
          defaultCompanyId: companyId,
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          isActive: true,
        },
      });
      await createAuditLog({
        entityType: "USER",
        entityId: created.id,
        action: "CREATE",
        summary: `Created user ${created.name} (${created.role})`,
        user,
      });
      return NextResponse.json({ record: created });
    }

    if (entity === "CIRCULAR") {
      const denied = requireRole(user, OPS_ROLES, "publish circulars");
      if (denied) return denied;

      const created = await prisma.circular.create({
        data: {
          companyId,
          title: data.title,
          message: data.message,
          priority: data.priority || "NORMAL",
          publishedById: user.id,
          publishedBy: user.name,
        },
      });
      return NextResponse.json({ record: created });
    }

    return NextResponse.json({ error: "Unknown entity" }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to save master record";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const companyId = await getActiveCompanyId(user);
  const body = await req.json();
  const { entity, id, data } = body;

  try {
    if (entity === "WORKER") {
      const denied = requireRole(user, MANAGEMENT_ROLES, "update worker records");
      if (denied) return denied;

      const existing = await prisma.worker.findUnique({ where: { id } });
      if (!existing || existing.companyId !== companyId) {
        return NextResponse.json({ error: "Worker not found in active company" }, { status: 404 });
      }

      const updated = await prisma.worker.update({
        where: { id },
        data: {
          fullName: data.fullName,
          phone: data.phone,
          roleType: data.roleType,
          skills: data.skills,
          baseShiftWage: Number(data.baseShiftWage),
          dailyBhatta: Number(data.dailyBhatta),
          onboardingStatus: data.onboardingStatus,
          aadhaarNo: data.aadhaarNo,
          pan: data.pan,
          licenseNo: data.licenseNo,
          licenseExpiry: data.licenseExpiry,
          upiId: data.upiId,
        },
      });
      await createAuditLog({
        entityType: "WORKER",
        entityId: id,
        action: "UPDATE",
        summary: `Updated worker ${updated.fullName}`,
        user,
      });
      return NextResponse.json({ record: updated });
    }

    if (entity === "COMPANY") {
      const denied = requireRole(user, ["ADMIN"], "update company profiles");
      if (denied) return denied;

      const existing = await prisma.company.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json({ error: "Company not found" }, { status: 404 });
      }

      const updated = await prisma.company.update({
        where: { id },
        data: {
          name: data.name,
          tradeName: data.tradeName,
          gstin: data.gstin,
          pan: data.pan,
          stateCode: data.stateCode,
          address: data.address,
          bankName: data.bankName,
          accountNo: data.accountNo,
          ifsc: data.ifsc,
        },
      });
      await createAuditLog({
        entityType: "COMPANY",
        entityId: id,
        action: "UPDATE",
        summary: `Updated company ${updated.name}`,
        user,
      });
      return NextResponse.json({ record: updated });
    }

    return NextResponse.json({ error: "Unsupported PATCH entity" }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
