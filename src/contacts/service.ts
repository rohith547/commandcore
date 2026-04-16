import { prisma } from '../db/client';

export interface ContactRecord {
  id: string;
  name: string;
  email: string;
  userId: string;
  notes: string | null;
  createdAt: Date;
}

export async function addContact(name: string, email: string, userId: string, notes?: string): Promise<ContactRecord> {
  return prisma.contact.upsert({
    where: { name_userId: { name: name.toLowerCase(), userId } },
    create: { name: name.toLowerCase(), email, userId, notes: notes ?? null },
    update: { email, notes: notes ?? null },
  }) as Promise<ContactRecord>;
}

export async function findContact(nameOrEmail: string, userId: string): Promise<ContactRecord | null> {
  const lower = nameOrEmail.toLowerCase();
  const byName = await prisma.contact.findFirst({
    where: { userId, name: { contains: lower } },
  });
  if (byName) return byName as ContactRecord;
  return prisma.contact.findFirst({
    where: { userId, email: { contains: lower } },
  }) as Promise<ContactRecord | null>;
}

export async function listContacts(userId: string): Promise<ContactRecord[]> {
  return prisma.contact.findMany({
    where: { userId },
    orderBy: { name: 'asc' },
  }) as Promise<ContactRecord[]>;
}

export async function deleteContact(name: string, userId: string): Promise<boolean> {
  try {
    await prisma.contact.delete({ where: { name_userId: { name: name.toLowerCase(), userId } } });
    return true;
  } catch {
    return false;
  }
}
