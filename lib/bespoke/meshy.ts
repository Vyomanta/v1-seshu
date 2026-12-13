/**
 * Stateless Meshy-6 Image-to-3D API client (Vercel Serverless compatible).
 * Reads `MESHY_API_KEY` exclusively from server environment variables.
 */

const MESHY_BASE = 'https://api.meshy.ai/openapi/v1';

export type MeshyTaskStatus = {
  id: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'SUCCEEDED' | 'FAILED' | 'EXPIRED' | string;
  progress: number;
  glbUrl: string | null;
  thumbnailUrl: string | null;
  errorMessage: string | null;
  createdAt: number | null;
};

export type MeshyBalance = {
  balance: number;
  monthlyCredits: number;
  permanentCredits: number;
};

function getApiKey(): string {
  const key = process.env.MESHY_API_KEY?.trim();
  if (!key) {
    throw new Error('MESHY_API_KEY is not set in environment variables.');
  }
  return key;
}

export function isMeshyConfigured(): boolean {
  return Boolean(process.env.MESHY_API_KEY?.trim());
}

/**
 * 0-credit balance check.
 */
export async function getMeshyBalance(): Promise<MeshyBalance> {
  const res = await fetch(`${MESHY_BASE}/balance`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${getApiKey()}` },
    cache: 'no-store',
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Meshy balance failed (${res.status}): ${text.slice(0, 200)}`);
  }
  const data = (await res.json()) as {
    balance?: number;
    monthly_credits?: number;
    permanent_credits?: number;
  };
  return {
    balance: Number(data.balance ?? 0),
    monthlyCredits: Number(data.monthly_credits ?? 0),
    permanentCredits: Number(data.permanent_credits ?? 0),
  };
}

/**
 * 0-credit list of recent Image-to-3D tasks (so previously generated models can be re-opened for free).
 */
export async function listRecentMeshyTasks(pageSize = 12): Promise<MeshyTaskStatus[]> {
  const res = await fetch(`${MESHY_BASE}/image-to-3d?page_size=${pageSize}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${getApiKey()}` },
    cache: 'no-store',
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Meshy list tasks failed (${res.status}): ${text.slice(0, 200)}`);
  }
  const items = (await res.json()) as Array<{
    id?: string;
    status?: string;
    progress?: number;
    model_urls?: { glb?: string };
    thumbnail_url?: string;
    task_error?: { message?: string };
    created_at?: number;
  }>;
  return (Array.isArray(items) ? items : []).map(item => ({
    id: String(item.id ?? ''),
    status: String(item.status ?? 'UNKNOWN').toUpperCase(),
    progress: typeof item.progress === 'number' ? item.progress : 0,
    glbUrl: item.model_urls?.glb ?? null,
    thumbnailUrl: item.thumbnail_url ?? null,
    errorMessage: item.task_error?.message ?? null,
    createdAt: typeof item.created_at === 'number' ? item.created_at : null,
  }));
}

/**
 * Submits a normalized PNG image to Meshy-6 Image-to-3D (30 credits per textured model).
 * Uses `should_remesh: true` + `target_polycount: 100000` for crisp ~5 MB web-ready GLBs.
 */
export async function createMeshyTask(imagePngBuffer: Buffer): Promise<string> {
  const dataUri = `data:image/png;base64,${imagePngBuffer.toString('base64')}`;
  const res = await fetch(`${MESHY_BASE}/image-to-3d`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${getApiKey()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      image_url: dataUri,
      ai_model: 'latest',
      topology: 'triangle',
      should_remesh: true,
      target_polycount: 100000,
      should_texture: true,
      enable_pbr: true,
      symmetry_mode: 'auto',
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Meshy create task failed (${res.status}): ${text.slice(0, 300)}`);
  }
  const data = (await res.json()) as { result?: string };
  if (!data.result) {
    throw new Error('Meshy API did not return a task ID.');
  }
  return data.result;
}

/**
 * 0-credit stateless poll of a Meshy-6 task.
 */
export async function getMeshyTask(taskId: string): Promise<MeshyTaskStatus> {
  const res = await fetch(`${MESHY_BASE}/image-to-3d/${encodeURIComponent(taskId)}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${getApiKey()}` },
    cache: 'no-store',
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Meshy task poll failed (${res.status}): ${text.slice(0, 200)}`);
  }
  const task = (await res.json()) as {
    id?: string;
    status?: string;
    progress?: number;
    model_urls?: { glb?: string };
    thumbnail_url?: string;
    task_error?: { message?: string };
    created_at?: number;
  };
  return {
    id: String(task.id ?? taskId),
    status: String(task.status ?? 'IN_PROGRESS').toUpperCase(),
    progress: typeof task.progress === 'number' ? task.progress : 0,
    glbUrl: task.model_urls?.glb ?? null,
    thumbnailUrl: task.thumbnail_url ?? null,
    errorMessage: task.task_error?.message ?? null,
    createdAt: typeof task.created_at === 'number' ? task.created_at : null,
  };
}

/**
 * Downloads the generated GLB binary from Meshy CDN.
 */
export async function downloadMeshyGlb(glbUrl: string): Promise<Buffer> {
  const res = await fetch(glbUrl, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Failed to download Meshy GLB (${res.status}).`);
  }
  return Buffer.from(await res.arrayBuffer());
}
