import { prisma } from '../db/client';
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'crypto';
import { getConfig } from '../config';

function getMasterKey(): Buffer {
  const config = getConfig();
  const secret = (config as unknown as Record<string, string>).VAULT_SECRET ?? config.TELEGRAM_BOT_TOKEN;
  return scryptSync(secret, 'commandcore-vault-salt', 32) as Buffer;
}

function encrypt(plaintext: string): string {
  const key = getMasterKey();
  const iv = randomBytes(16);
  const cipher = createCipheriv('aes-256-cbc', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return `${iv.toString('hex')}:${encrypted.toString('hex')}`;
}

function decrypt(ciphertext: string): string {
  const key = getMasterKey();
  const [ivHex, encHex] = ciphertext.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const encrypted = Buffer.from(encHex, 'hex');
  const decipher = createDecipheriv('aes-256-cbc', key, iv);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}

export async function vaultSet(key: string, value: string, userId: string): Promise<void> {
  const encryptedValue = encrypt(value);
  await prisma.vaultEntry.upsert({
    where: { key },
    create: { key, encryptedValue, userId },
    update: { encryptedValue, userId },
  });
}

export async function vaultGet(key: string): Promise<string | null> {
  const entry = await prisma.vaultEntry.findUnique({ where: { key } });
  if (!entry) return null;
  return decrypt(entry.encryptedValue);
}

export async function vaultList(): Promise<string[]> {
  const entries = await prisma.vaultEntry.findMany({ orderBy: { key: 'asc' }, select: { key: true } });
  return entries.map((e) => e.key);
}

export async function vaultDelete(key: string): Promise<boolean> {
  try {
    await prisma.vaultEntry.delete({ where: { key } });
    return true;
  } catch {
    return false;
  }
}
