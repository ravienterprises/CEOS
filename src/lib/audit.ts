import { prisma } from "./prisma";
import type { SessionUser } from "./auth";

export type VersionedEntityType =
  | "BILLING_DOC"
  | "QUOTATION"
  | "WORK_ORDER"
  | "VARIATION_SHEET";

export async function createDocumentVersion(params: {
  entityType: VersionedEntityType;
  entityId: string;
  versionNo: number;
  snapshot: unknown;
  changeNote?: string;
  variationSheetId?: string | null;
  user: Pick<SessionUser, "id" | "name">;
}) {
  return prisma.documentVersion.create({
    data: {
      entityType: params.entityType,
      entityId: params.entityId,
      versionNo: params.versionNo,
      snapshotJson: JSON.stringify(params.snapshot),
      changeNote: params.changeNote || null,
      variationSheetId: params.variationSheetId || null,
      editedById: params.user.id,
      editedByName: params.user.name,
    },
  });
}

export async function createAuditLog(params: {
  entityType: string;
  entityId: string;
  action: string;
  summary: string;
  diff?: unknown;
  user: Pick<SessionUser, "id" | "name">;
}) {
  return prisma.auditLog.create({
    data: {
      entityType: params.entityType,
      entityId: params.entityId,
      action: params.action,
      summary: params.summary,
      diffJson: params.diff ? JSON.stringify(params.diff) : null,
      userId: params.user.id,
      userName: params.user.name,
    },
  });
}
