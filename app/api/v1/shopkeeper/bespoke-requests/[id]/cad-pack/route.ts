import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, requireRole } from '@/lib/server/auth';
import { getRequestMeta, withRouteHandler } from '@/lib/server/http';
import { Errors } from '@/lib/server/errors';
import { prisma } from '@/lib/server/db';
import { writeAuditLog } from '@/lib/server/audit';
import { downloadMeshyGlb, getMeshyTask } from '@/lib/bespoke/meshy';
import { upgradeJewelryGlb, type JewelryUpgradeStats } from '@/lib/bespoke/glb-pbr-upgrade';
import { buildShopkeeperCadZip } from '@/lib/bespoke/cad-export';
import { getAuthorizedBespokeDesign } from '@/lib/server/services/bespoke.service';

export const runtime = 'nodejs';
export const maxDuration = 60;

export const GET = withRouteHandler<{ params: Promise<{ id: string }> }>(
  async (req: NextRequest, context) => {
    const ctx = await requireAuth(req);
    requireRole(ctx, ['SHOPKEEPER']);
    const { id } = await context.params;
    const design = await getAuthorizedBespokeDesign(ctx, id);

    if (!design.meshyTaskId) {
      throw Errors.notFound('3D CAD source is not available for this design');
    }

    const task = await getMeshyTask(design.meshyTaskId);
    if (task.status !== 'SUCCEEDED' || !task.glbUrl) {
      throw Errors.conflict(`3D model is not ready yet (status: ${task.status})`);
    }

    const rawGlb = await downloadMeshyGlb(task.glbUrl);
    let finalGlb = rawGlb;
    let stats: JewelryUpgradeStats | null = null;
    try {
      const alloyHint = design.metalAlloy !== 'Keep Original' ? design.metalAlloy : '';
      const up = await upgradeJewelryGlb(rawGlb, alloyHint);
      finalGlb = up.upgradedGlb;
      stats = up.stats;
    } catch {
      finalGlb = rawGlb;
    }

    const zipBuf = await buildShopkeeperCadZip(finalGlb, stats, {
      taskId: design.meshyTaskId,
      title: design.title,
      ringSize: design.ringSize,
      ringDiameterMm: design.ringDiameterMm,
      mainShape: design.mainShape,
      mainSize: design.mainSize,
      mainColor: design.mainColor,
      sideShape: design.sideShape,
      sideSize: design.sideSize,
      sideColor: design.sideColor,
      metal: design.metalAlloy,
      customNote: design.customNote ?? '',
      approvedImageDataUrl: design.approvedImageBase64,
    });

    const { ipAddress } = getRequestMeta(req);
    await writeAuditLog(prisma, {
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: 'BESPOKE_CAD_PACK_DOWNLOADED',
      entityType: 'BespokeDesign',
      entityId: design.id,
      metadata: { referenceCode: design.referenceCode },
      ipAddress,
    });

    return new NextResponse(new Uint8Array(zipBuf), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${design.referenceCode}-CAD-Pack.zip"`,
        'Cache-Control': 'no-store',
      },
    });
  },
);
