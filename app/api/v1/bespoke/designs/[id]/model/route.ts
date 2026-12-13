import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/server/auth';
import { withRouteHandler } from '@/lib/server/http';
import { Errors } from '@/lib/server/errors';
import { downloadMeshyGlb, getMeshyTask } from '@/lib/bespoke/meshy';
import { upgradeJewelryGlb } from '@/lib/bespoke/glb-pbr-upgrade';
import { getAuthorizedBespokeDesign } from '@/lib/server/services/bespoke.service';

export const runtime = 'nodejs';
export const maxDuration = 60;

export const GET = withRouteHandler<{ params: Promise<{ id: string }> }>(
  async (req: NextRequest, context) => {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const design = await getAuthorizedBespokeDesign(ctx, id);

    if (!design.meshyTaskId) {
      throw Errors.notFound('3D model is not available for this design');
    }

    const task = await getMeshyTask(design.meshyTaskId);
    if (task.status !== 'SUCCEEDED' || !task.glbUrl) {
      throw Errors.conflict(`3D model is not ready yet (status: ${task.status})`);
    }

    const rawGlb = await downloadMeshyGlb(task.glbUrl);
    let finalGlb = rawGlb;
    let statsHeader = '';
    try {
      const alloyHint = design.metalAlloy !== 'Keep Original' ? design.metalAlloy : '';
      const up = await upgradeJewelryGlb(rawGlb, alloyHint);
      finalGlb = up.upgradedGlb;
      statsHeader = JSON.stringify(up.stats);
    } catch {
      finalGlb = rawGlb;
    }

    return new NextResponse(new Uint8Array(finalGlb), {
      status: 200,
      headers: {
        'Content-Type': 'model/gltf-binary',
        'Content-Disposition': `inline; filename="${design.referenceCode}.glb"`,
        'Cache-Control': 'private, max-age=1800',
        ...(statsHeader ? { 'X-Jewel-Stats': statsHeader } : {}),
      },
    });
  },
);
