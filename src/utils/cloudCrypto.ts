/**
 * Cifrado extremo a extremo de la sincronización.
 *
 * De la contraseña de sincronización se derivan (PBKDF2-SHA256, 600.000 iteraciones) tres valores:
 *  - vaultId: identifica tu copia en el servidor
 *  - authKey: demuestra al servidor que puedes leer/escribir esa copia (él solo guarda su hash)
 *  - encKey:  clave AES-256-GCM que cifra los datos. NUNCA sale del dispositivo.
 * Así el servidor (Vercel/Upstash) solo ve datos cifrados que no puede leer.
 */

const SALT = 'mis-gastos/sync/v1';
const ITERATIONS = 600_000;
export const MIN_PASSWORD_LENGTH = 10;

export interface SyncKeys {
  vaultId: string;
  authKey: string;
  /** Clave AES en base64 */
  encKey: string;
}

export interface EncryptedBlob {
  iv: string;
  ct: string;
}

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

function toB64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromB64(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

export function isCryptoAvailable(): boolean {
  return typeof crypto !== 'undefined' && !!crypto.subtle;
}

export async function deriveSyncKeys(password: string): Promise<SyncKeys> {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(SALT), iterations: ITERATIONS },
      base,
      80 * 8,
    ),
  );
  return {
    vaultId: hex(bits.subarray(0, 16)),
    authKey: hex(bits.subarray(16, 48)),
    encKey: toB64(bits.subarray(48, 80)),
  };
}

async function aesKey(encKey: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', fromB64(encKey), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function encryptJSON(value: unknown, keys: SyncKeys): Promise<EncryptedBlob> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(keys.vaultId) },
    await aesKey(keys.encKey),
    new TextEncoder().encode(JSON.stringify(value)),
  );
  return { iv: toB64(iv), ct: toB64(new Uint8Array(ct)) };
}

export async function decryptJSON(blob: EncryptedBlob, keys: SyncKeys): Promise<unknown> {
  const pt = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromB64(blob.iv), additionalData: new TextEncoder().encode(keys.vaultId) },
    await aesKey(keys.encKey),
    fromB64(blob.ct),
  );
  return JSON.parse(new TextDecoder().decode(pt));
}
