import { prisma } from '../db/client';

export interface ClipRecord {
  id: string;
  content: string;
  label: string | null;
  userId: string;
  createdAt: Date;
}

export async function saveClip(content: string, label: string | undefined, userId: string): Promise<ClipRecord> {
  return prisma.clip.create({ data: { content, label: label ?? null, userId } }) as Promise<ClipRecord>;
}

export async function listClips(userId: string, limit = 10): Promise<ClipRecord[]> {
  return prisma.clip.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: limit,
  }) as Promise<ClipRecord[]>;
}

export async function getClip(index: number, userId: string): Promise<ClipRecord | null> {
  const clips = await listClips(userId, index + 1);
  return clips[index] ?? null;
}

export async function deleteClip(id: string): Promise<boolean> {
  try {
    await prisma.clip.delete({ where: { id } });
    return true;
  } catch {
    return false;
  }
}
