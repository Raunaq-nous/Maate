// ============================================
// Seal — AES-256-GCM for small secrets at rest
// Each use gets its own key, made from MFA_ENCRYPTION_KEY
// ============================================

import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'crypto';

const keyFor = (use: string): Buffer => {
  const root = process.env['MFA_ENCRYPTION_KEY'];
  if (!root && process.env['NODE_ENV'] === 'production')
    throw new Error('MFA_ENCRYPTION_KEY must be set in production');
  return Buffer.from(hkdfSync('sha256', root || 'maate-dev-only', '', `maate:${use}`, 32));
};

/** `owner` is checked on opening, so a sealed value copied to another person's row does not open */
export const seal = (use: string, owner: string, plain: string): string => {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyFor(use), iv).setAAD(Buffer.from(owner));
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
};

export const unseal = (use: string, owner: string, sealed: string): string => {
  const raw = Buffer.from(sealed, 'base64');
  const open = createDecipheriv('aes-256-gcm', keyFor(use), raw.subarray(0, 12), { authTagLength: 16 })
    .setAAD(Buffer.from(owner))
    .setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([open.update(raw.subarray(28)), open.final()]).toString('utf8');
};
