import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Account, AppData, AppSettings, Category, RecurringExpense, Transaction } from '../types';
import { accountOf, getAccounts, scopeToAccount } from '../utils/accounts';
import { MAIN_ACCOUNT_ID, OTHER_CATEGORY_ID } from '../utils/defaults';
import { uid } from '../utils/id';
import { loadData, requestPersistentStorage, saveData } from '../utils/storage';
import { canonical, mergeAppData } from '../utils/syncMerge';

export type NewTransaction = Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>;
export type NewRecurring = Omit<RecurringExpense, 'id' | 'createdAt' | 'updatedAt' | 'paidStatus'>;

interface AppDataContextValue {
  /** Todos los datos (todas las cuentas) */
  data: AppData;
  /** Los datos solo de la cuenta elegida: es lo que muestran Cuentas, Fijos e Historial */
  accountData: AppData;
  accounts: Account[];
  activeAccount: Account;
  setActiveAccount: (id: string) => void;
  /** Crea una cuenta y devuelve su id */
  addAccount: (a: Pick<Account, 'name' | 'color'>) => string;
  updateAccount: (a: Account) => void;
  /** Borra la cuenta con todos sus movimientos y fijos (la principal no se puede borrar) */
  deleteAccount: (id: string) => void;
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

/** La cuenta elegida es de cada dispositivo (no se sincroniza) */
const ACTIVE_ACCOUNT_KEY = 'gestor.activeAccount';
function loadActiveAccount(): string {
  try {
    return localStorage.getItem(ACTIVE_ACCOUNT_KEY) || MAIN_ACCOUNT_ID;
  } catch {
    return MAIN_ACCOUNT_ID;
  }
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
  const [activeId, setActiveId] = useState<string>(loadActiveAccount);

  const accounts = useMemo(() => getAccounts(data), [data]);
  // Si la cuenta elegida se borró (aquí o en otro dispositivo) se vuelve a la principal
  const activeAccount = accounts.find((a) => a.id === activeId) ?? accounts[0];
  const accountData = useMemo(() => scopeToAccount(data, activeAccount.id), [data, activeAccount.id]);

  const setActiveAccount = useCallback((id: string) => {
    setActiveId(id);
    try {
      localStorage.setItem(ACTIVE_ACCOUNT_KEY, id);
    } catch {
      /* ignorar */
    }
  }, []);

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
      accountData,
      accounts,
      activeAccount,
      setActiveAccount,
      addAccount: (a) => {
        const id = uid();
        setData((d) => {
          const now = stamp();
          return { ...d, accounts: [...(d.accounts ?? []), { ...a, id, createdAt: now, updatedAt: now }] };
        });
        return id;
      },
      updateAccount: (a) =>
        setData((d) => {
          const list = d.accounts ?? [];
          const next = { ...a, updatedAt: stamp() };
          // La principal solo se guarda en la lista cuando se cambia por primera vez
          return {
            ...d,
            accounts: list.some((x) => x.id === a.id) ? list.map((x) => (x.id === a.id ? next : x)) : [next, ...list],
          };
        }),
      deleteAccount: (id) =>
        setData((d) => {
          if (id === MAIN_ACCOUNT_ID) return d;
          const txIds = d.transactions.filter((t) => accountOf(t) === id).map((t) => t.id);
          const recIds = d.recurring.filter((r) => accountOf(r) === id).map((r) => r.id);
          return {
            ...d,
            accounts: (d.accounts ?? []).filter((a) => a.id !== id),
            transactions: d.transactions.filter((t) => accountOf(t) !== id),
            recurring: d.recurring.filter((r) => accountOf(r) !== id),
            deleted: tombstone(d, [id, ...txIds, ...recIds]),
          };
        }),
      getCategory,
      addTransaction: (t) =>
        setData((d) => {
          const now = stamp();
          return {
            ...d,
            transactions: [
              ...d.transactions,
              { accountId: activeAccount.id, ...t, id: uid(), createdAt: now, updatedAt: now },
            ],
          };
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
          return {
            ...d,
            recurring: [
              ...d.recurring,
              { accountId: activeAccount.id, ...r, id: uid(), createdAt: now, updatedAt: now, paidStatus: {} },
            ],
          };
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
          const nextAccounts = next.accounts ?? [];
          const keep = new Set(
            [...next.categories, ...nextAccounts, ...next.transactions, ...next.recurring].map((x) => x.id),
          );
          const removed = [...prev.categories, ...(prev.accounts ?? []), ...prev.transactions, ...prev.recurring]
            .map((x) => x.id)
            .filter((id) => !keep.has(id));
          const deleted = { ...(next.deleted ?? {}) };
          for (const id of removed) deleted[id] = now;
          for (const id of keep) delete deleted[id];
          return {
            version: 1,
            ...(next.settings ? { settings: { ...next.settings, updatedAt: now } } : {}),
            categories: next.categories.map((c) => ({ ...c, updatedAt: now })),
            ...(nextAccounts.length ? { accounts: nextAccounts.map((a) => ({ ...a, updatedAt: now })) } : {}),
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
    [data, accountData, accounts, activeAccount, setActiveAccount, getCategory, applySynced],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData debe usarse dentro de <AppDataProvider>');
  return ctx;
}
