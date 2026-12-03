import type { AppData, Category, RecurringExpense, YearMonth } from '../types';
import { addMonths, daysInMonth, isInMonth, toISODate, ymFromKey, ymKey } from './date';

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
  /** Saldo que llega del mes anterior (positivo: sobrante; negativo: déficit). 0 si está desactivado. */
  carryIn: number;
  income: number;
  fixed: number;
  fixedPaid: number;
  fixedPending: number;
  variable: number;
  totalExpenses: number;
  /** Previsto a fin de mes: saldo anterior + todos los ingresos − todos los gastos del mes */
  available: number;
  /** % del dinero del mes (saldo anterior + ingresos) ya comprometido/gastado (0-100+) */
  usedPct: number;
  byCategory: CategorySlice[];

  // ---- Lo ocurrido hasta hoy (incluido)
  /** Ingresos con fecha hasta hoy */
  incomeToDate: number;
  /** Gastos variables con fecha hasta hoy */
  variableToDate: number;
  /** Saldo actual: saldo anterior + ingresos hasta hoy − fijos pagados − variables hasta hoy */
  currentBalance: number;
  /** Lo que queda por pasar este mes (para explicar la diferencia entre ambos saldos) */
  pendingIncome: number;
  pendingVariable: number;
  /** % del dinero del mes ya gastado de verdad (para la barra) */
  spentPct: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

const MAX_CARRY_MONTHS = 600;

export const isCarryOverEnabled = (data: AppData) => data.settings?.carryOver ?? true;

/**
 * Saldo arrastrado hasta el inicio del mes `ym`: se encadena mes a mes desde el primer
 * mes con algún movimiento (ingresos − gastos fijos − gastos variables de cada mes).
 */
export function computeCarryIn(data: AppData, ym: YearMonth): number {
  if (!isCarryOverEnabled(data) || data.transactions.length === 0) return 0;

  const income = new Map<string, number>();
  const variable = new Map<string, number>();
  let firstKey = ymKey(ym);
  for (const t of data.transactions) {
    const key = t.date.slice(0, 7);
    if (key < firstKey) firstKey = key;
    const target = t.type === 'income' ? income : variable;
    target.set(key, (target.get(key) ?? 0) + t.amount);
  }

  const targetKey = ymKey(ym);
  let cur = ymFromKey(firstKey);
  let carry = 0;
  for (let i = 0; i < MAX_CARRY_MONTHS && ymKey(cur) < targetKey; i++) {
    const key = ymKey(cur);
    const fixed = recurringForMonth(data, cur).reduce((s, r) => s + r.amount, 0);
    carry = round2(carry + (income.get(key) ?? 0) - (variable.get(key) ?? 0) - fixed);
    cur = addMonths(cur, 1);
  }
  return carry;
}

export function computeMonthSummary(data: AppData, ym: YearMonth, today = new Date()): MonthSummary {
  const todayISO = toISODate(today);
  const sum = (xs: { amount: number }[]) => xs.reduce((s, x) => s + x.amount, 0);

  const monthTx = data.transactions.filter((t) => isInMonth(t.date, ym));
  const incomeTx = monthTx.filter((t) => t.type === 'income');
  const income = sum(incomeTx);
  const incomeToDate = sum(incomeTx.filter((t) => t.date <= todayISO));
  const variableTx = monthTx.filter((t) => t.type === 'expense');
  const variable = sum(variableTx);
  const variableToDate = sum(variableTx.filter((t) => t.date <= todayISO));

  const recurring = recurringForMonth(data, ym);
  const fixed = sum(recurring);
  // Pagado = ya llegó su día o se marcó a mano como pagado en el calendario
  const fixedPaid = sum(recurring.filter((r) => isPaid(r, ym, today)));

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

  const carryIn = computeCarryIn(data, ym);
  const budget = carryIn + income;
  const spentToDate = fixedPaid + variableToDate;

  return {
    incomeToDate: round2(incomeToDate),
    variableToDate: round2(variableToDate),
    currentBalance: round2(carryIn + incomeToDate - spentToDate),
    pendingIncome: round2(income - incomeToDate),
    pendingVariable: round2(variable - variableToDate),
    spentPct: budget > 0 ? (spentToDate / budget) * 100 : spentToDate > 0 ? 100 : 0,
    carryIn,
    income: round2(income),
    fixed: round2(fixed),
    fixedPaid: round2(fixedPaid),
    fixedPending: round2(fixed - fixedPaid),
    variable: round2(variable),
    totalExpenses: round2(totalExpenses),
    available: round2(budget - totalExpenses),
    usedPct: budget > 0 ? (totalExpenses / budget) * 100 : totalExpenses > 0 ? 100 : 0,
    byCategory,
  };
}
