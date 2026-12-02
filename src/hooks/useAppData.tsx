import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AppData, Category, RecurringExpense, Transaction } from '../types';
import { OTHER_CATEGORY_ID } from '../utils/defaults';
import { uid } from '../utils/id';
import { loadData, requestPersistentStorage, saveData } from '../utils/storage';

export type NewTransaction = Omit<Transaction, 'id' | 'createdAt'>;
export type NewRecurring = Omit<RecurringExpense, 'id' | 'createdAt' | 'paidStatus'>;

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
  addCategory: (c: Omit<Category, 'id'>) => void;
  updateCategory: (c: Category) => void;
  deleteCategory: (id: string) => void;
  replaceAll: (data: AppData) => void;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(() => loadData());

  useEffect(() => {
    saveData(data);
  }, [data]);

  useEffect(() => {
    void requestPersistentStorage();
  }, []);

  const getCategory = useCallback(
    (id: string | null) => (id ? data.categories.find((c) => c.id === id) : undefined),
    [data.categories],
  );

  const value = useMemo<AppDataContextValue>(
    () => ({
      data,
      getCategory,
      addTransaction: (t) =>
        setData((d) => ({ ...d, transactions: [...d.transactions, { ...t, id: uid(), createdAt: Date.now() }] })),
      updateTransaction: (t) =>
        setData((d) => ({ ...d, transactions: d.transactions.map((x) => (x.id === t.id ? t : x)) })),
      deleteTransaction: (id) =>
        setData((d) => ({ ...d, transactions: d.transactions.filter((x) => x.id !== id) })),
      addRecurring: (r) =>
        setData((d) => ({
          ...d,
          recurring: [...d.recurring, { ...r, id: uid(), createdAt: Date.now(), paidStatus: {} }],
        })),
      updateRecurring: (r) =>
        setData((d) => ({ ...d, recurring: d.recurring.map((x) => (x.id === r.id ? r : x)) })),
      deleteRecurring: (id) => setData((d) => ({ ...d, recurring: d.recurring.filter((x) => x.id !== id) })),
      setRecurringPaid: (id, monthKey, paid) =>
        setData((d) => ({
          ...d,
          recurring: d.recurring.map((r) => {
            if (r.id !== id) return r;
            const paidStatus = { ...r.paidStatus };
            if (paid === null) delete paidStatus[monthKey];
            else paidStatus[monthKey] = paid;
            return { ...r, paidStatus };
          }),
        })),
      addCategory: (c) => setData((d) => ({ ...d, categories: [...d.categories, { ...c, id: uid() }] })),
      updateCategory: (c) =>
        setData((d) => ({ ...d, categories: d.categories.map((x) => (x.id === c.id ? c : x)) })),
      deleteCategory: (id) =>
        setData((d) => {
          const remaining = d.categories.filter((c) => c.id !== id);
          if (remaining.length === 0) return d;
          // Los movimientos de la categoría borrada pasan a "Otros" (o a la primera disponible)
          const fallback =
            remaining.find((c) => c.id === OTHER_CATEGORY_ID) ??
            remaining.find((c) => c.name.toLowerCase() === 'otros') ??
            remaining[0];
          return {
            ...d,
            categories: remaining,
            transactions: d.transactions.map((t) => (t.categoryId === id ? { ...t, categoryId: fallback.id } : t)),
            recurring: d.recurring.map((r) => (r.categoryId === id ? { ...r, categoryId: fallback.id } : r)),
          };
        }),
      replaceAll: (next) => setData(next),
    }),
    [data, getCategory],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData debe usarse dentro de <AppDataProvider>');
  return ctx;
}
