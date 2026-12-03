/**
 * Desbloqueo con Face ID / Touch ID mediante WebAuthn (passkey de plataforma).
 *
 * Se crea una credencial en el llavero del dispositivo que exige verificación
 * del usuario (biometría). Para desbloquear se pide al sistema que la use: si
 * iOS devuelve la aserción con el bit "User Verified", la cara/huella era válida.
 * Todo ocurre en el dispositivo, sin servidor. Requiere HTTPS (o localhost).
 */

import { biometricTexts } from './platform';

const BIO_KEY = 'gestor.bio.v1';

interface StoredBio {
  credentialId: string;
}

/**
 * Mientras el diálogo del sistema está abierto no se debe re-bloquear la app. iOS puede
 * notificar que la página "se ocultó" justo DESPUÉS de reconocerte (al cerrarse el diálogo),
 * así que tras un reconocimiento correcto se da un pequeño margen.
 */
let inProgress = false;
let lastSuccessAt = 0;
const AFTER_SUCCESS_GRACE_MS = 2500;
export const isBiometricInProgress = () => inProgress || Date.now() - lastSuccessAt < AFTER_SUCCESS_GRACE_MS;

/** Petición de Face ID en curso, para poder cancelarla (cierra el diálogo del sistema) */
let pending: AbortController | null = null;

export function cancelBiometric(): void {
  pending?.abort();
  pending = null;
  inProgress = false;
}

function toBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function randomBytes(n: number): Uint8Array {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

function readStored(): StoredBio | null {
  try {
    const raw = localStorage.getItem(BIO_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredBio;
    return parsed.credentialId ? parsed : null;
  } catch {
    return null;
  }
}

export function isBiometricEnabled(): boolean {
  return readStored() !== null;
}

export function disableBiometric(): void {
  localStorage.removeItem(BIO_KEY);
}

/** ¿Hay Face ID / Touch ID (u otro autenticador biométrico del dispositivo) disponible? */
export async function isBiometricAvailable(): Promise<boolean> {
  try {
    if (!window.isSecureContext || !window.PublicKeyCredential) return false;
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/** Bit UV (User Verified) de authenticatorData: byte 32, máscara 0x04 */
function userVerified(authData: ArrayBuffer): boolean {
  const bytes = new Uint8Array(authData);
  return bytes.length > 32 && (bytes[32] & 0x04) !== 0;
}

/** Crea la credencial biométrica. Debe llamarse desde un toque del usuario. */
export async function enableBiometric(): Promise<void> {
  inProgress = true;
  try {
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: randomBytes(32),
        rp: { name: 'Mis Gastos' },
        user: { id: randomBytes(16), name: 'Mis Gastos', displayName: 'Mis Gastos' },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256
          { type: 'public-key', alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        attestation: 'none',
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!cred) throw new Error(`No se pudo activar ${biometricTexts().name}.`);
    const response = cred.response as AuthenticatorAttestationResponse;
    const authData = response.getAuthenticatorData?.();
    if (authData && !userVerified(authData)) throw new Error('No se verificó la biometría.');

    localStorage.setItem(BIO_KEY, JSON.stringify({ credentialId: toBase64Url(cred.rawId) } satisfies StoredBio));
    lastSuccessAt = Date.now();
  } finally {
    inProgress = false;
  }
}

/**
 * Pide Face ID / Touch ID. Devuelve true si el usuario se ha verificado.
 * Lanza si el usuario cancela o el sistema lo bloquea (p. ej. sin toque previo).
 */
export async function verifyBiometric(): Promise<boolean> {
  const stored = readStored();
  if (!stored) return false;
  // Solo una petición a la vez: si había otra colgada, se cancela
  pending?.abort();
  const controller = new AbortController();
  pending = controller;
  inProgress = true;
  try {
    const cred = (await navigator.credentials.get({
      signal: controller.signal,
      publicKey: {
        challenge: randomBytes(32),
        allowCredentials: [{ type: 'public-key', id: fromBase64Url(stored.credentialId), transports: ['internal'] }],
        userVerification: 'required',
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!cred || toBase64Url(cred.rawId) !== stored.credentialId) return false;
    const response = cred.response as AuthenticatorAssertionResponse;
    const ok = userVerified(response.authenticatorData);
    if (ok) lastSuccessAt = Date.now();
    return ok;
  } finally {
    if (pending === controller) {
      pending = null;
      inProgress = false;
    }
  }
}

/** Traduce los errores de WebAuthn a un mensaje para el usuario (null = cancelado, no mostrar nada) */
export function biometricErrorMessage(err: unknown): string | null {
  const name = (err as DOMException)?.name;
  if (name === 'NotAllowedError' || name === 'AbortError') return null;
  const bio = biometricTexts().name;
  if (name === 'InvalidStateError') return `${bio} ya estaba configurado en este dispositivo.`;
  if (name === 'SecurityError') return `${bio} solo funciona con la app servida por HTTPS.`;
  return (err as Error)?.message || `No se pudo usar ${bio}.`;
}
