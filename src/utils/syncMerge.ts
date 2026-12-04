import type { AppData } from '../types';

/**
 * Mezcla dos versiones de los datos (la del dispositivo y la de la nube) registro a registro:
 * de cada registro gana la versión cambiada más recientemente, y un borrado gana a cualquier
 * versión anterior a él. El resultado es el mismo se mezcle en el orden que se mezcle.
 */

const TOMBSTONE_TTL_MS = 180 * 24 * 3600 * 1000;

interface Rec {
  id: string;
  updatedAt?: number;
  createdAt?: number;
}

const ts = (r: Rec) => r.updatedAt ?? r.createdAt ?? 0;

/** Desempate determinista cuando dos versiones tienen la misma marca de tiempo */
function newer<T extends Rec>(a: T, b: T): T {
  const ta = ts(a);
  const tb = ts(b);
  if (ta !== tb) return ta > tb ? a : b;
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
}

function mergeList<T extends Rec>(local: T[], remote: T[], deleted: Record<string, number>): T[] {
  const byId = new Map<string, T>();
  const order: string[] = [];
  for (const item of [...local, ...remote]) {
    const cur = byId.get(item.id);
    if (!cur) order.push(item.id);
    byId.set(item.id, cur ? newer(cur, item) : item);
  }
  // Se respeta el orden local (importa en categorías); lo nuevo de la nube va al final
  return order.map((id) => byId.get(id)!).filter((r) => !(r.id in deleted) || deleted[r.id] < ts(r));
}

function mergeDeleted(a: Record<string, number> = {}, b: Record<string, number> = {}, now: number) {
  const out: Record<string, number> = {};
  for (const [id, t] of [...Object.entries(a), ...Object.entries(b)]) {
    if (now - t > TOMBSTONE_TTL_MS) continue;
    out[id] = Math.max(out[id] ?? 0, t);
  }
  return out;
}

export function mergeAppData(local: AppData, remote: AppData, now = Date.now()): AppData {
  const deleted = mergeDeleted(local.deleted, remote.deleted, now);
  const categories = mergeList(local.categories, remote.categories, deleted);
  // Preferencias: gana la cambiada más recientemente
  const settings =
    local.settings && remote.settings
      ? (remote.settings.updatedAt ?? 0) > (local.settings.updatedAt ?? 0)
        ? remote.settings
        : local.settings
      : (local.settings ?? remote.settings);
  const accounts = mergeList(local.accounts ?? [], remote.accounts ?? [], deleted);
  return {
    version: 1,
    ...(settings ? { settings } : {}),
    ...(accounts.length ? { accounts } : {}),
    // Nunca dejar la app sin categorías
    categories: categories.length ? categories : local.categories,
    transactions: mergeList(local.transactions, remote.transactions, deleted),
    recurring: mergeList(local.recurring, remote.recurring, deleted),
    deleted,
  };
}

/** Representación canónica para comparar contenidos sin que influya el orden */
export function canonical(data: AppData): string {
  const sortById = <T extends { id: string }>(xs: T[]) => [...xs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const sortKeys = (o: Record<string, number> = {}) =>
    Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
  return JSON.stringify({
    c: sortById(data.categories),
    a: sortById(data.accounts ?? []),
    t: sortById(data.transactions),
    r: sortById(data.recurring),
    d: sortKeys(data.deleted),
    s: data.settings ?? null,
  });
}
