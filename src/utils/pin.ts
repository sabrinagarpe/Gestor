import { sha256Hex } from './sha256';

const PIN_KEY = 'gestor.pin.v1';
const ITERATIONS = 3000;

interface StoredPin {
  salt: string;
  hash: string;
}

function randomSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** El PIN nunca se guarda en claro: solo un hash SHA-256 iterado con sal aleatoria. */
function hashPin(pin: string, salt: string): string {
  let h = sha256Hex(`${salt}:${pin}`);
  for (let i = 0; i < ITERATIONS; i++) h = sha256Hex(h + salt);
  return h;
}

function readStored(): StoredPin | null {
  try {
    const raw = localStorage.getItem(PIN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredPin;
    return parsed.salt && parsed.hash ? parsed : null;
  } catch {
    return null;
  }
}

export function hasPin(): boolean {
  return readStored() !== null;
}

export function savePin(pin: string): void {
  const salt = randomSalt();
  localStorage.setItem(PIN_KEY, JSON.stringify({ salt, hash: hashPin(pin, salt) }));
}

export function verifyPin(pin: string): boolean {
  const stored = readStored();
  if (!stored) return false;
  return hashPin(pin, stored.salt) === stored.hash;
}

export function clearPin(): void {
  localStorage.removeItem(PIN_KEY);
  localStorage.removeItem(LOCK_ENABLED_KEY);
}

/**
 * Pedir PIN/Face ID al abrir la app. Es una preferencia de ESTE dispositivo (no se sincroniza).
 * Por defecto, activado. Desactivarlo no borra el PIN, para poder reactivarlo sin crear otro.
 */
const LOCK_ENABLED_KEY = 'gestor.lock.enabled';

export function isLockEnabled(): boolean {
  try {
    return localStorage.getItem(LOCK_ENABLED_KEY) !== '0';
  } catch {
    return true;
  }
}

export function saveLockEnabled(enabled: boolean): void {
  if (enabled) localStorage.removeItem(LOCK_ENABLED_KEY);
  else localStorage.setItem(LOCK_ENABLED_KEY, '0');
}
