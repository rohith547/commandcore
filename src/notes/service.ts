import { prisma } from '../db/client';

export interface NoteRecord {
  id: string;
  content: string;
  userId: string;
  createdAt: Date;
}

export async function createNote(content: string, userId: string): Promise<NoteRecord> {
  return prisma.note.create({ data: { content, userId } }) as Promise<NoteRecord>;
}

export async function listNotes(userId: string, limit = 20): Promise<NoteRecord[]> {
  return prisma.note.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: limit,
  }) as Promise<NoteRecord[]>;
}

export async function deleteNote(id: string): Promise<boolean> {
  try {
    await prisma.note.delete({ where: { id } });
    return true;
  } catch {
    return false;
  }
}
