import type { AppData } from '../types';
import { sha256Hex } from './sha256';
import { parseAppData } from './storage';
import { canonical } from './syncMerge';

/**
 * Copias de seguridad guardadas DENTRO del móvil (IndexedDB), independientes de la nube.
 * Se conservan aunque falle o se llene la nube, pero se borran si se elimina la app:
 * por eso también se pueden guardar en la app Archivos con un toque.
 */

export type BackupReason = 'auto' | 'manual' | 'before-restore';

export interface LocalBackup {
  id: string;
  createdAt: number;
  reason: BackupReason;
  /** Huella del contenido, para no duplicar copias idénticas */
  hash: string;
  transactions: number;
  recurring: number;
  data: AppData;
}

const DB_NAME = 'mis-gastos-backups';
const STORE = 'snapshots';
const MAX_AUTO = 14;
const MAX_OTHER = 10;
const AUTO_EVERY_MS = 20 * 3600 * 1000; // ~1 al día

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('Este navegador no permite copias en el dispositivo.'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('No se pudo abrir el almacén de copias.'));
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = run(t.objectStore(STORE));
      t.oncomplete = () => resolve(req.result);
      t.onerror = () => reject(t.error ?? req.error);
      t.onabort = () => reject(t.error ?? new Error('Operación cancelada (¿sin espacio en el móvil?).'));
    });
  } finally {
    db.close();
  }
}

const fingerprint = (data: AppData) => sha256Hex(canonical(data));

/** Lista de copias, de la más reciente a la más antigua */
export async function listBackups(): Promise<LocalBackup[]> {
  const all = await tx('readonly', (s) => s.getAll() as IDBRequest<LocalBackup[]>);
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteBackup(id: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(id));
}

/** Guarda una copia. Si la última ya tiene exactamente el mismo contenido, no duplica (salvo manual). */
export async function saveBackup(data: AppData, reason: BackupReason): Promise<LocalBackup | null> {
  const hash = fingerprint(data);
  const existing = await listBackups();
  if (reason !== 'manual' && existing[0]?.hash === hash) return null;

  const backup: LocalBackup = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
    reason,
    hash,
    transactions: data.transactions.length,
    recurring: data.recurring.length,
    data: JSON.parse(JSON.stringify(data)) as AppData,
  };
  await tx('readwrite', (s) => s.put(backup));

  // Rotación: las 14 automáticas más recientes y las 10 más recientes de los demás tipos
  const after = [backup, ...existing];
  const autos = after.filter((b) => b.reason === 'auto');
  const others = after.filter((b) => b.reason !== 'auto');
  const toDelete = [...autos.slice(MAX_AUTO), ...others.slice(MAX_OTHER)];
  for (const b of toDelete) await deleteBackup(b.id);
  return backup;
}

/** Copia automática como mucho una vez al día y solo si los datos han cambiado */
export async function autoBackupIfDue(data: AppData): Promise<LocalBackup | null> {
  if (data.transactions.length === 0 && data.recurring.length === 0) return null; // nada que guardar aún
  const existing = await listBackups();
  const lastAuto = existing.find((b) => b.reason === 'auto');
  if (lastAuto && Date.now() - lastAuto.createdAt < AUTO_EVERY_MS) return null;
  return saveBackup(data, 'auto');
}

/** Borra TODAS las copias del móvil (se usa al reiniciar la app por PIN olvidado) */
export function deleteAllBackups(): Promise<void> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

/** Devuelve los datos de una copia, validados */
export function backupData(b: LocalBackup): AppData {
  const parsed = parseAppData(b.data);
  if (!parsed) throw new Error('Esta copia está dañada y no se puede restaurar.');
  return parsed;
}
