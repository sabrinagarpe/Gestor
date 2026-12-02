import type { AppData, Category, RecurringExpense, YearMonth } from '../types';
import { daysInMonth, isInMonth, toISODate, ymKey } from './date';

export function occursInMonth(r: RecurringExpense, ym: YearMonth): boolean {
  if (ymKey(ym) < r.startMonth) return false;
  if (r.frequency === 'yearly') return r.month === ym.month + 1;
  return true;
}

/** Día real de cobro (si el día no existe en el mes, el último día) */
export function dueDay(r: RecurringExpense, ym: YearMonth): number {
  return Math.min(r.day, daysInMonth(ym));
}

export function dueDateISO(r: RecurringExpense, ym: YearMonth): string {
  return toISODate(new Date(ym.year, ym.month, dueDay(r, ym)));
}

/** Pagado si se confirmó manualmente; si no, pagado cuando la fecha de cobro ya ha llegado. */
export function isPaid(r: RecurringExpense, ym: YearMonth, today = new Date()): boolean {
  const key = ymKey(ym);
  if (key in r.paidStatus) return r.paidStatus[key];
  return dueDateISO(r, ym) <= toISODate(today);
}

export function isManualStatus(r: RecurringExpense, ym: YearMonth): boolean {
  return ymKey(ym) in r.paidStatus;
}

export function recurringForMonth(data: AppData, ym: YearMonth): RecurringExpense[] {
  return data.recurring
    .filter((r) => occursInMonth(r, ym))
    .sort((a, b) => dueDay(a, ym) - dueDay(b, ym) || a.name.localeCompare(b.name));
}

export interface CategorySlice {
  category: Category;
  amount: number;
  pct: number;
}

export interface MonthSummary {
  income: number;
  fixed: number;
  fixedPaid: number;
  fixedPending: number;
  variable: number;
  totalExpenses: number;
  available: number;
  /** % del ingreso ya comprometido/gastado (0-100+) */
  usedPct: number;
  byCategory: CategorySlice[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function computeMonthSummary(data: AppData, ym: YearMonth): MonthSummary {
  const monthTx = data.transactions.filter((t) => isInMonth(t.date, ym));
  const income = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const variableTx = monthTx.filter((t) => t.type === 'expense');
  const variable = variableTx.reduce((s, t) => s + t.amount, 0);

  const recurring = recurringForMonth(data, ym);
  const fixed = recurring.reduce((s, r) => s + r.amount, 0);
  const fixedPaid = recurring.filter((r) => isPaid(r, ym)).reduce((s, r) => s + r.amount, 0);

  const totals = new Map<string, number>();
  for (const t of variableTx) {
    const key = t.categoryId ?? '__none__';
    totals.set(key, (totals.get(key) ?? 0) + t.amount);
  }
  for (const r of recurring) totals.set(r.categoryId, (totals.get(r.categoryId) ?? 0) + r.amount);

  const totalExpenses = fixed + variable;
  const fallback: Category = { id: '__none__', name: 'Sin categoría', icon: 'tag', color: '#AEAEB2' };
  const byCategory: CategorySlice[] = [...totals.entries()]
    .map(([id, amount]) => ({
      category: data.categories.find((c) => c.id === id) ?? fallback,
      amount: round2(amount),
      pct: totalExpenses > 0 ? (amount / totalExpenses) * 100 : 0,
    }))
    .filter((s) => s.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  return {
    income: round2(income),
    fixed: round2(fixed),
    fixedPaid: round2(fixedPaid),
    fixedPending: round2(fixed - fixedPaid),
    variable: round2(variable),
    totalExpenses: round2(totalExpenses),
    available: round2(income - totalExpenses),
    usedPct: income > 0 ? (totalExpenses / income) * 100 : totalExpenses > 0 ? 100 : 0,
    byCategory,
  };
}
