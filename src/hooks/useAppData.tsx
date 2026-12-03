import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AppData, AppSettings, Category, RecurringExpense, Transaction } from '../types';
import { OTHER_CATEGORY_ID } from '../utils/defaults';
import { uid } from '../utils/id';
import { loadData, requestPersistentStorage, saveData } from '../utils/storage';
import { canonical, mergeAppData } from '../utils/syncMerge';

export type NewTransaction = Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>;
export type NewRecurring = Omit<RecurringExpense, 'id' | 'createdAt' | 'updatedAt' | 'paidStatus'>;

interface AppDataContextValue {
  data: AppData;
  getCategory: (id: string | null) => Category | undefined;
  addTransaction: (t: NewTransaction) => void;
  updateTransaction: (t: Transaction) => void;
  deleteTransaction: (id: string) => void;
  addRecurring: (r: NewRecurring) => void;
  updateRecurring: (r: RecurringExpense) => void;
  deleteRecurring: (id: string) => void;
  /** paid = null elimina la confirmación manual (vuelve al estado automático) */
  setRecurringPaid: (id: string, monthKey: string, paid: boolean | null) => void;
  addCategory: (c: Omit<Category, 'id' | 'updatedAt'>) => void;
  updateCategory: (c: Category) => void;
  deleteCategory: (id: string) => void;
  /** Restaurar una copia: sustituye todo y lo marca como cambio nuevo (se propaga al sincronizar) */
  replaceAll: (data: AppData) => void;
  /** Mezcla con los datos actuales una copia que llega de la nube (sin marcar cambios) */
  applySynced: (remote: AppData) => void;
  updateSettings: (patch: Partial<Omit<AppSettings, 'updatedAt'>>) => void;
}

export const DEFAULT_SETTINGS: AppSettings = { carryOver: true };

export function getSettings(data: AppData): AppSettings {
  return { ...DEFAULT_SETTINGS, ...data.settings };
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

/** Marca de tiempo de cambio; siempre creciente aunque haya dos cambios en el mismo ms */
let lastStamp = 0;
function stamp(): number {
  lastStamp = Math.max(Date.now(), lastStamp + 1);
  return lastStamp;
}

const tombstone = (d: AppData, ids: string[]): Record<string, number> => {
  const now = stamp();
  const deleted = { ...(d.deleted ?? {}) };
  for (const id of ids) deleted[id] = now;
  return deleted;
};

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(() => loadData());

  useEffect(() => {
    saveData(data);
  }, [data]);

  useEffect(() => {
    void requestPersistentStorage();
  }, []);

  // Se mezcla sobre el estado más reciente para no pisar un cambio hecho mientras se sincronizaba
  const applySynced = useCallback(
    (remote: AppData) =>
      setData((cur) => {
        const merged = mergeAppData(cur, remote);
        return canonical(merged) === canonical(cur) ? cur : merged;
      }),
    [],
  );

  const getCategory = useCallback(
    (id: string | null) => (id ? data.categories.find((c) => c.id === id) : undefined),
    [data.categories],
  );

  const value = useMemo<AppDataContextValue>(
    () => ({
      data,
      getCategory,
      addTransaction: (t) =>
        setData((d) => {
          const now = stamp();
          return { ...d, transactions: [...d.transactions, { ...t, id: uid(), createdAt: now, updatedAt: now }] };
        }),
      updateTransaction: (t) =>
        setData((d) => ({
          ...d,
          transactions: d.transactions.map((x) => (x.id === t.id ? { ...t, updatedAt: stamp() } : x)),
        })),
      deleteTransaction: (id) =>
        setData((d) => ({ ...d, transactions: d.transactions.filter((x) => x.id !== id), deleted: tombstone(d, [id]) })),
      addRecurring: (r) =>
        setData((d) => {
          const now = stamp();
          return { ...d, recurring: [...d.recurring, { ...r, id: uid(), createdAt: now, updatedAt: now, paidStatus: {} }] };
        }),
      updateRecurring: (r) =>
        setData((d) => ({
          ...d,
          recurring: d.recurring.map((x) => (x.id === r.id ? { ...r, updatedAt: stamp() } : x)),
        })),
      deleteRecurring: (id) =>
        setData((d) => ({ ...d, recurring: d.recurring.filter((x) => x.id !== id), deleted: tombstone(d, [id]) })),
      setRecurringPaid: (id, monthKey, paid) =>
        setData((d) => ({
          ...d,
          recurring: d.recurring.map((r) => {
            if (r.id !== id) return r;
            const paidStatus = { ...r.paidStatus };
            if (paid === null) delete paidStatus[monthKey];
            else paidStatus[monthKey] = paid;
            return { ...r, paidStatus, updatedAt: stamp() };
          }),
        })),
      addCategory: (c) =>
        setData((d) => ({ ...d, categories: [...d.categories, { ...c, id: uid(), updatedAt: stamp() }] })),
      updateCategory: (c) =>
        setData((d) => ({
          ...d,
          categories: d.categories.map((x) => (x.id === c.id ? { ...c, updatedAt: stamp() } : x)),
        })),
      deleteCategory: (id) =>
        setData((d) => {
          const remaining = d.categories.filter((c) => c.id !== id);
          if (remaining.length === 0) return d;
          // Los movimientos de la categoría borrada pasan a "Otros" (o a la primera disponible)
          const fallback =
            remaining.find((c) => c.id === OTHER_CATEGORY_ID) ??
            remaining.find((c) => c.name.toLowerCase() === 'otros') ??
            remaining[0];
          const now = stamp();
          return {
            ...d,
            categories: remaining,
            transactions: d.transactions.map((t) =>
              t.categoryId === id ? { ...t, categoryId: fallback.id, updatedAt: now } : t,
            ),
            recurring: d.recurring.map((r) => (r.categoryId === id ? { ...r, categoryId: fallback.id, updatedAt: now } : r)),
            deleted: tombstone(d, [id]),
          };
        }),
      replaceAll: (next) =>
        setData((prev) => {
          const now = stamp();
          const keep = new Set([...next.categories, ...next.transactions, ...next.recurring].map((x) => x.id));
          const removed = [...prev.categories, ...prev.transactions, ...prev.recurring]
            .map((x) => x.id)
            .filter((id) => !keep.has(id));
          const deleted = { ...(next.deleted ?? {}) };
          for (const id of removed) deleted[id] = now;
          for (const id of keep) delete deleted[id];
          return {
            version: 1,
            ...(next.settings ? { settings: { ...next.settings, updatedAt: now } } : {}),
            categories: next.categories.map((c) => ({ ...c, updatedAt: now })),
            transactions: next.transactions.map((t) => ({ ...t, updatedAt: now })),
            recurring: next.recurring.map((r) => ({ ...r, updatedAt: now })),
            deleted,
          };
        }),
      applySynced,
      updateSettings: (patch) =>
        setData((d) => ({
          ...d,
          settings: { ...DEFAULT_SETTINGS, ...d.settings, ...patch, updatedAt: stamp() },
        })),
    }),
    [data, getCategory, applySynced],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData debe usarse dentro de <AppDataProvider>');
  return ctx;
}
