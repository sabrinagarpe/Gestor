import type { AppData } from '../types';
import { decryptJSON, deriveSyncKeys, encryptJSON, type EncryptedBlob, type SyncKeys } from './cloudCrypto';
import { parseAppData } from './storage';
import { canonical, mergeAppData } from './syncMerge';

const CONFIG_KEY = 'gestor.sync.v1';
const API = '/api/sync';
const MAX_ATTEMPTS = 4;

interface SyncConfig extends SyncKeys {
  /** Última versión de la nube que este dispositivo conoce */
  version: number;
  lastSync: number | null;
}

// ---------------------------------------------------------------- estado observable (para la UI)

export interface SyncStatus {
  enabled: boolean;
  state: 'idle' | 'syncing' | 'error' | 'offline';
  lastSync: number | null;
  error: string | null;
}

const listeners = new Set<() => void>();
let status: SyncStatus = initialStatus();

function initialStatus(): SyncStatus {
  const cfg = getSyncConfig();
  return { enabled: !!cfg, state: 'idle', lastSync: cfg?.lastSync ?? null, error: null };
}

function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  listeners.forEach((l) => l());
}

export const subscribeSync = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
export const getSyncStatus = () => status;

/** Pide una sincronización inmediata (la atiende useCloudSync) */
export function requestSync(): void {
  window.dispatchEvent(new Event('mg-sync-request'));
}

// ---------------------------------------------------------------- configuración local

export function getSyncConfig(): SyncConfig | null {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as SyncConfig;
    return c.vaultId && c.authKey && c.encKey ? c : null;
  } catch {
    return null;
  }
}

function saveConfig(c: SyncConfig) {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(c));
}

/** Desactiva la sincronización en este dispositivo (los datos locales se conservan) */
export function disableSyncLocal(): void {
  localStorage.removeItem(CONFIG_KEY);
  setStatus({ enabled: false, state: 'idle', lastSync: null, error: null });
}

// ---------------------------------------------------------------- API

class SyncHttpError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

async function api<T>(body: Record<string, unknown>, keys: SyncKeys): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ vaultId: keys.vaultId, authKey: keys.authKey, ...body }),
    });
  } catch {
    throw new SyncHttpError(0, 'network');
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new SyncHttpError(res.status, data.error ?? 'error');
  return data;
}

interface PullResult {
  version: number;
  blob: EncryptedBlob | null;
}

async function pull(keys: SyncKeys): Promise<PullResult | null> {
  try {
    return await api<PullResult>({ action: 'pull' }, keys);
  } catch (err) {
    if (err instanceof SyncHttpError && err.status === 404) return null;
    throw err;
  }
}

function friendlyError(err: unknown): string {
  if (err instanceof SyncHttpError) {
    if (err.code === 'network') return 'Sin conexión con el servidor.';
    if (err.code === 'not-configured') return 'La base de datos no está configurada en Vercel.';
    if (err.status === 403) return 'La contraseña no corresponde a esta copia.';
    if (err.status === 409) return 'Otro dispositivo está sincronizando; se reintentará.';
    return 'Error del servidor de sincronización.';
  }
  return (err as Error)?.message || 'Error al sincronizar.';
}

// ---------------------------------------------------------------- activar

/**
 * mode 'create': primera vez (crea la copia si no existe).
 * mode 'connect': ya se usa en otro dispositivo (la copia debe existir).
 */
export async function connectSync(password: string, mode: 'create' | 'connect'): Promise<void> {
  const keys = await deriveSyncKeys(password);
  let remote: PullResult | null;
  try {
    remote = await pull(keys);
  } catch (err) {
    throw new Error(friendlyError(err));
  }
  if (!remote && mode === 'connect') {
    throw new Error('No hay ninguna copia en la nube con esa contraseña. Revísala o elige «Primera vez».');
  }
  if (remote?.blob) {
    try {
      await decryptJSON(remote.blob, keys);
    } catch {
      throw new Error('No se pudo descifrar la copia de la nube con esa contraseña.');
    }
  }
  saveConfig({ ...keys, version: 0, lastSync: null });
  setStatus({ enabled: true, state: 'idle', error: null, lastSync: null });
}

/** Borra la copia de la nube y desactiva la sincronización en este dispositivo */
export async function deleteCloudCopy(): Promise<void> {
  const cfg = getSyncConfig();
  if (!cfg) return;
  try {
    await api({ action: 'delete' }, cfg);
  } catch (err) {
    throw new Error(friendlyError(err));
  }
  disableSyncLocal();
}

// ---------------------------------------------------------------- sincronizar

/**
 * Un ciclo de sincronización: baja la copia de la nube, la mezcla con la local
 * (applyRemote) y sube el resultado si la nube no lo tenía ya.
 */
export async function runSync(getLocal: () => AppData, applyRemote: (remote: AppData) => void): Promise<void> {
  const cfg = getSyncConfig();
  if (!cfg) return;
  if (!navigator.onLine) {
    setStatus({ state: 'offline' });
    return;
  }
  setStatus({ state: 'syncing', error: null });

  try {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const remote = await pull(cfg);

      if (!remote && cfg.version > 0) {
        disableSyncLocal();
        setStatus({ state: 'error', error: 'La copia de la nube se borró desde otro dispositivo. Sincronización desactivada.' });
        return;
      }

      let remoteData: AppData | null = null;
      if (remote?.blob) {
        let decrypted: unknown;
        try {
          decrypted = await decryptJSON(remote.blob, cfg);
        } catch {
          throw new Error('No se pudo descifrar la copia de la nube.');
        }
        remoteData = parseAppData(decrypted);
        if (!remoteData) throw new Error('La copia de la nube tiene un formato no válido.');
        applyRemote(remoteData);
      }

      const merged = remoteData ? mergeAppData(getLocal(), remoteData) : mergeAppData(getLocal(), getLocal());
      let version = remote?.version ?? 0;

      if (!remoteData || canonical(merged) !== canonical(remoteData)) {
        try {
          const res = await api<{ version: number }>(
            { action: 'push', baseVersion: version, blob: await encryptJSON(merged, cfg) },
            cfg,
          );
          version = res.version;
        } catch (err) {
          if (err instanceof SyncHttpError && err.status === 409) continue; // otro dispositivo escribió antes
          throw err;
        }
      }

      const now = Date.now();
      saveConfig({ ...cfg, version, lastSync: now });
      setStatus({ state: 'idle', lastSync: now, error: null });
      return;
    }
    throw new SyncHttpError(409, 'conflict');
  } catch (err) {
    setStatus({ state: 'error', error: friendlyError(err) });
  }
}
