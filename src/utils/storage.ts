import type { Account, AppData, Category, RecurringExpense, Transaction } from '../types';
import { createDefaultData } from './defaults';

const DATA_KEY = 'gestor.data.v1';

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;
const isStr = (x: unknown): x is string => typeof x === 'string';
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

function isCategory(x: unknown): x is Category {
  return isObj(x) && isStr(x.id) && isStr(x.name) && isStr(x.icon) && isStr(x.color);
}

function isAccount(x: unknown): x is Account {
  return isObj(x) && isStr(x.id) && isStr(x.name) && isStr(x.color);
}

const isAccountRef = (x: unknown) => x === undefined || isStr(x);

function isTransaction(x: unknown): x is Transaction {
  return (
    isObj(x) &&
    isStr(x.id) &&
    isAccountRef(x.accountId) &&
    (x.type === 'expense' || x.type === 'income') &&
    isNum(x.amount) &&
    (x.categoryId === null || isStr(x.categoryId)) &&
    isStr(x.date) &&
    /^\d{4}-\d{2}-\d{2}$/.test(x.date) &&
    isStr(x.note)
  );
}

function isRecurring(x: unknown): x is RecurringExpense {
  return (
    isObj(x) &&
    isStr(x.id) &&
    isAccountRef(x.accountId) &&
    isStr(x.name) &&
    isNum(x.amount) &&
    isStr(x.categoryId) &&
    (x.kind === undefined || x.kind === 'expense' || x.kind === 'income') &&
    ['monthly', 'quarterly', 'semiannual', 'yearly'].includes(x.frequency as string) &&
    isNum(x.day) &&
    (x.month === null || isNum(x.month)) &&
    isStr(x.startMonth) &&
    (x.endMonth === undefined || x.endMonth === null || isStr(x.endMonth)) &&
    (x.variableAmount === undefined || typeof x.variableAmount === 'boolean') &&
    (x.actualAmounts === undefined || (isObj(x.actualAmounts) && Object.values(x.actualAmounts).every(isNum))) &&
    (x.amountFrom === undefined || (isObj(x.amountFrom) && Object.values(x.amountFrom).every(isNum))) &&
    (x.skippedMonths === undefined || (Array.isArray(x.skippedMonths) && x.skippedMonths.every(isStr))) &&
    isObj(x.paidStatus)
  );
}

/** Valida y normaliza datos externos (localStorage o archivo importado). */
export function parseAppData(raw: unknown): AppData | null {
  if (!isObj(raw)) return null;
  const { categories, transactions, recurring } = raw;
  if (!Array.isArray(categories) || !Array.isArray(transactions) || !Array.isArray(recurring)) return null;
  if (!categories.every(isCategory) || !transactions.every(isTransaction) || !recurring.every(isRecurring)) {
    return null;
  }
  if (categories.length === 0) return null;
  const deleted: Record<string, number> = {};
  if (isObj(raw.deleted)) {
    for (const [id, ts] of Object.entries(raw.deleted)) if (isNum(ts)) deleted[id] = ts;
  }
  // Cuentas: las que no sean válidas se ignoran (sus movimientos se verán en la principal)
  const accounts = Array.isArray(raw.accounts)
    ? raw.accounts.filter(isAccount).map((a) => ({ ...a, createdAt: isNum(a.createdAt) ? a.createdAt : 0 }))
    : [];
  return {
    version: 1,
    categories,
    ...(accounts.length ? { accounts } : {}),
    transactions: transactions.map((t) => ({ ...t, createdAt: isNum(t.createdAt) ? t.createdAt : Date.now() })),
    recurring: recurring.map((r) => ({ ...r, createdAt: isNum(r.createdAt) ? r.createdAt : Date.now() })),
    deleted,
    ...(isObj(raw.settings) && typeof raw.settings.carryOver === 'boolean'
      ? {
          settings: {
            carryOver: raw.settings.carryOver,
            ...(isNum(raw.settings.updatedAt) ? { updatedAt: raw.settings.updatedAt } : {}),
          },
        }
      : {}),
  };
}

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(DATA_KEY);
    if (!raw) return createDefaultData();
    return parseAppData(JSON.parse(raw)) ?? createDefaultData();
  } catch {
    return createDefaultData();
  }
}

export function saveData(data: AppData): void {
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(data));
  } catch (err) {
    console.error('No se pudieron guardar los datos', err);
  }
}

export function clearData(): void {
  localStorage.removeItem(DATA_KEY);
}

/** Pide a Safari que no borre el almacenamiento por inactividad (si lo soporta). */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist) await navigator.storage.persist();
  } catch {
    /* sin soporte */
  }
}
