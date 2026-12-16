import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

function key(): Buffer {
  const configured = process.env.EDITORBAKIS_DATA_ENCRYPTION_KEY;
  if (!configured) throw new Error('STUDENT_ENCRYPTION_KEY_REQUIRED');
  const value = Buffer.from(configured, 'base64url');
  if (value.length !== 32) throw new Error('STUDENT_ENCRYPTION_KEY_INVALID');
  return value;
}

export function encryptText(value: string): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]);
}

export function decryptText(value: Buffer): string {
  if (value.length < 28) throw new Error('ENCRYPTED_VALUE_INVALID');
  const decipher = createDecipheriv('aes-256-gcm', key(), value.subarray(0, 12));
  decipher.setAuthTag(value.subarray(12, 28));
  return Buffer.concat([decipher.update(value.subarray(28)), decipher.final()]).toString('utf8');
}

