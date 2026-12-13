import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/server/auth';
import { withRouteHandler } from '@/lib/server/http';
import { prisma } from '@/lib/server/db';
import { getMeshyTask } from '@/lib/bespoke/meshy';
import {
  getAuthorizedBespokeDesign,
  serializeBespokeDesign,
} from '@/lib/server/services/bespoke.service';

export const runtime = 'nodejs';

export const GET = withRouteHandler<{ params: Promise<{ id: string }> }>(
  async (req: NextRequest, context) => {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const design = await getAuthorizedBespokeDesign(ctx, id);

    if (!design.meshyTaskId) {
      return NextResponse.json({
        data: {
          design: serializeBespokeDesign(design),
          meshyStatus: 'UNKNOWN',
          progress: 0,
        },
      });
    }

    const task = await getMeshyTask(design.meshyTaskId);

    // Sync READY_3D status & thumbnailUrl into PostgreSQL automatically once Meshy finishes
    if (task.status === 'SUCCEEDED' && design.status === 'GENERATING_3D') {
      const updated = await prisma.bespokeDesign.update({
        where: { id: design.id },
        data: {
          status: 'READY_3D',
          ...(task.thumbnailUrl ? { thumbnailUrl: task.thumbnailUrl } : {}),
        },
        include: {
          customerUser: { select: { id: true, fullName: true, collectorAlias: true } },
          shopkeeperOrg: { select: { id: true, name: true, location: true } },
        },
      });
      return NextResponse.json({
        data: {
          design: serializeBespokeDesign(updated),
          meshyStatus: task.status,
          progress: 100,
          errorMessage: null,
        },
      });
    }

    return NextResponse.json({
      data: {
        design: serializeBespokeDesign(design),
        meshyStatus: task.status,
        progress: task.progress,
        errorMessage: task.errorMessage,
      },
    });
  },
);
