import type { AppData, Category, Frequency, RecurringExpense, Transaction, YearMonth } from '../types';
import { addMonths, daysInMonth, isInMonth, toISODate, ymFromKey, ymKey } from './date';

export const FREQUENCY_MONTHS: Record<Frequency, number> = { monthly: 1, quarterly: 3, semiannual: 6, yearly: 12 };
export const FREQUENCY_LABEL: Record<Frequency, string> = {
  monthly: 'Mensual',
  quarterly: 'Trimestral',
  semiannual: 'Semestral',
  yearly: 'Anual',
};

/** Mes de referencia (1-12) del ciclo: el guardado o, si falta, el del mes de inicio */
export function anchorMonth(r: Pick<RecurringExpense, 'month' | 'startMonth'>): number {
  return r.month ?? (Number(r.startMonth.slice(5, 7)) || 1);
}

/** Meses (1-12) del año en los que se cobra */
export function cycleMonths(frequency: Frequency, anchor: number): number[] {
  const step = FREQUENCY_MONTHS[frequency];
  return Array.from({ length: 12 / step }, (_, i) => ((anchor - 1 + i * step) % 12) + 1).sort((a, b) => a - b);
}

export function occursInMonth(r: RecurringExpense, ym: YearMonth): boolean {
  const key = ymKey(ym);
  if (key < r.startMonth) return false;
  if (r.endMonth && key > r.endMonth) return false;
  const step = FREQUENCY_MONTHS[r.frequency] ?? 1;
  if (step === 1) return true;
  return (((ym.month + 1 - anchorMonth(r)) % step) + step) % step === 0;
}

/** Meses (YYYY-MM) en los que toca entre el inicio y el fin, ambos incluidos (máx. 600) */
function occurrenceKeys(r: RecurringExpense, untilKey: string): string[] {
  const out: string[] = [];
  let cur = ymFromKey(r.startMonth);
  for (let i = 0; i < 600 && ymKey(cur) <= untilKey; i++) {
    if (occursInMonth(r, cur)) out.push(ymKey(cur));
    cur = addMonths(cur, 1);
  }
  return out;
}

/** Nº total de pagos de un fijo con fecha de fin (null si no tiene fin) */
export function totalInstallments(r: RecurringExpense): number | null {
  return r.endMonth ? occurrenceKeys(r, r.endMonth).length : null;
}

/** Qué plazo es el del mes `ym` (1 = el primero); null si no aplica */
export function installmentNumber(r: RecurringExpense, ym: YearMonth): number | null {
  if (!r.endMonth || !occursInMonth(r, ym)) return null;
  return occurrenceKeys(r, ymKey(ym)).length;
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

export const isRecurringIncome = (r: RecurringExpense) => r.kind === 'income';

/**
 * Importe «normal» de un fijo en un mes, sin contar los cambios de un solo mes:
 * el último cambio «de este mes en adelante» hecho hasta ese mes o, si no hay, el original.
 */
export function baseAmountFor(r: RecurringExpense, ym: YearMonth): number {
  const key = ymKey(ym);
  let best: string | null = null;
  for (const k of Object.keys(r.amountFrom ?? {})) if (k <= key && (!best || k > best)) best = k;
  return best ? r.amountFrom![best] : r.amount;
}

/**
 * Importe de un fijo en un mes: el de ese mes si se apuntó (real de un importe variable o
 * cambiado «solo este mes»); si no, el normal de ese mes (fijado o aproximado).
 */
export function amountFor(r: RecurringExpense, ym: YearMonth): number {
  return r.actualAmounts?.[ymKey(ym)] ?? baseAmountFor(r, ym);
}

/** ¿Se quitó este fijo solo en ese mes? */
export function isSkipped(r: RecurringExpense, ym: YearMonth): boolean {
  return !!r.skippedMonths?.includes(ymKey(ym));
}

/** ¿Se está usando el importe aproximado (importe variable sin real apuntado ese mes)? */
export function isEstimated(r: RecurringExpense, ym: YearMonth): boolean {
  return !!r.variableAmount && r.actualAmounts?.[ymKey(ym)] === undefined;
}

export function recurringForMonth(data: AppData, ym: YearMonth): RecurringExpense[] {
  return data.recurring
    .filter((r) => occursInMonth(r, ym) && !isSkipped(r, ym))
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
  /** Todos los ingresos del mes (apuntados + fijos) */
  income: number;
  /** Parte de los ingresos que son fijos (nómina…) y cuánto de eso ya se ha cobrado */
  fixedIncome: number;
  fixedIncomeReceived: number;
  /** Gastos fijos del mes */
  fixed: number;
  /** Parte de los gastos fijos que es aproximada (importe variable sin importe real aún) */
  fixedEstimated: number;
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
  /** Suma de los ajustes de saldo del mes (positivo: suben el saldo; negativo: lo bajan) */
  adjustments: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

const MAX_CARRY_MONTHS = 600;

export const isCarryOverEnabled = (data: AppData) => data.settings?.carryOver ?? true;

/**
 * Saldo arrastrado hasta el inicio del mes `ym`: se encadena mes a mes desde el primer
 * mes con algún movimiento o ingreso fijo (ingresos − gastos fijos − gastos variables de cada mes).
 */
export function computeCarryIn(data: AppData, ym: YearMonth): number {
  if (!isCarryOverEnabled(data)) return 0;
  const targetKey = ymKey(ym);

  const income = new Map<string, number>();
  const variable = new Map<string, number>();
  let firstKey: string | null = null;
  for (const t of data.transactions) {
    const key = t.date.slice(0, 7);
    if (!firstKey || key < firstKey) firstKey = key;
    // Un ajuste de saldo cuenta igual que un ingreso (si sube) o un gasto (si baja)
    const target = t.type === 'income' ? income : variable;
    target.set(key, (target.get(key) ?? 0) + t.amount);
  }
  // Un ingreso fijo (nómina) también marca el inicio, aunque aún no haya movimientos apuntados
  for (const r of data.recurring) {
    if (isRecurringIncome(r) && (!firstKey || r.startMonth < firstKey)) firstKey = r.startMonth;
  }
  if (!firstKey || firstKey >= targetKey) return 0;

  let cur = ymFromKey(firstKey);
  let carry = 0;
  for (let i = 0; i < MAX_CARRY_MONTHS && ymKey(cur) < targetKey; i++) {
    const key = ymKey(cur);
    const net = recurringForMonth(data, cur).reduce(
      (s, r) => s + (isRecurringIncome(r) ? amountFor(r, cur) : -amountFor(r, cur)),
      0,
    );
    carry = round2(carry + (income.get(key) ?? 0) - (variable.get(key) ?? 0) + net);
    cur = addMonths(cur, 1);
  }
  return carry;
}

export function computeMonthSummary(data: AppData, ym: YearMonth, today = new Date()): MonthSummary {
  const todayISO = toISODate(today);
  const sum = (xs: { amount: number }[]) => xs.reduce((s, x) => s + x.amount, 0);

  const allMonthTx = data.transactions.filter((t) => isInMonth(t.date, ym));
  // Los ajustes de saldo van aparte: cuentan en el saldo, pero no son ni ingresos ni gastos
  const adjustTx = allMonthTx.filter((t) => t.adjustment);
  const signed = (t: { type: string; amount: number }) => (t.type === 'income' ? t.amount : -t.amount);
  const adjustments = adjustTx.reduce((s, t) => s + signed(t), 0);
  const adjustmentsToDate = adjustTx.filter((t) => t.date <= todayISO).reduce((s, t) => s + signed(t), 0);
  const monthTx = allMonthTx.filter((t) => !t.adjustment);
  const variableTx = monthTx.filter((t) => t.type === 'expense');
  const variable = sum(variableTx);
  const variableToDate = sum(variableTx.filter((t) => t.date <= todayISO));

  const allRecurring = recurringForMonth(data, ym);
  const recurring = allRecurring.filter((r) => !isRecurringIncome(r));
  const recurringIncome = allRecurring.filter(isRecurringIncome);
  // Los fijos de importe variable cuentan con su importe real del mes o, si aún no está, con el aproximado
  const rsum = (xs: RecurringExpense[]) => xs.reduce((s, r) => s + amountFor(r, ym), 0);
  const fixed = rsum(recurring);
  // Pagado/cobrado = ya llegó su día o se marcó a mano en el calendario
  const fixedPaid = rsum(recurring.filter((r) => isPaid(r, ym, today)));
  const fixedEstimated = rsum(recurring.filter((r) => isEstimated(r, ym)));
  const fixedIncome = rsum(recurringIncome);
  const fixedIncomeReceived = rsum(recurringIncome.filter((r) => isPaid(r, ym, today)));

  const incomeTx = monthTx.filter((t) => t.type === 'income');
  const income = sum(incomeTx) + fixedIncome;
  const incomeToDate = sum(incomeTx.filter((t) => t.date <= todayISO)) + fixedIncomeReceived;

  const totals = new Map<string, number>();
  for (const t of variableTx) {
    const key = t.categoryId ?? '__none__';
    totals.set(key, (totals.get(key) ?? 0) + t.amount);
  }
  for (const r of recurring) totals.set(r.categoryId, (totals.get(r.categoryId) ?? 0) + amountFor(r, ym));
  // Las categorías borradas o inexistentes se agrupan en una sola porción «Sin categoría»
  const known = new Set(data.categories.map((c) => c.id));
  for (const [id, amount] of [...totals.entries()]) {
    if (id === '__none__' || known.has(id)) continue;
    totals.delete(id);
    totals.set('__none__', (totals.get('__none__') ?? 0) + amount);
  }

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
  const budget = carryIn + income + adjustments;
  const spentToDate = fixedPaid + variableToDate;

  return {
    incomeToDate: round2(incomeToDate),
    variableToDate: round2(variableToDate),
    currentBalance: round2(carryIn + incomeToDate + adjustmentsToDate - spentToDate),
    adjustments: round2(adjustments),
    pendingIncome: round2(income - incomeToDate),
    pendingVariable: round2(variable - variableToDate),
    spentPct: budget > 0 ? (spentToDate / budget) * 100 : spentToDate > 0 ? 100 : 0,
    carryIn,
    income: round2(income),
    fixedIncome: round2(fixedIncome),
    fixedIncomeReceived: round2(fixedIncomeReceived),
    fixed: round2(fixed),
    fixedEstimated: round2(fixedEstimated),
    fixedPaid: round2(fixedPaid),
    fixedPending: round2(fixed - fixedPaid),
    variable: round2(variable),
    totalExpenses: round2(totalExpenses),
    available: round2(budget - totalExpenses),
    usedPct: budget > 0 ? (totalExpenses / budget) * 100 : totalExpenses > 0 ? 100 : 0,
    byCategory,
  };
}

/** Un gasto (suelto o fijo) que forma parte del total de una categoría en un mes */
export interface CategoryItem {
  id: string;
  kind: 'tx' | 'fixed';
  label: string;
  /** Fecha YYYY-MM-DD (en los fijos, la de cobro de ese mes) */
  date: string;
  amount: number;
  /** Fijo de importe variable que aún usa el aproximado */
  estimated: boolean;
  /** Todavía no ha pasado (fecha futura o fijo sin pagar) */
  pending: boolean;
  /** El movimiento original, para poder editarlo */
  tx?: Transaction;
}

/**
 * Los gastos que forman una porción del gráfico «¿En qué se va el dinero?», con la misma
 * regla que su total: gastos sueltos del mes (sin ajustes) y gastos fijos de ese mes.
 * `categoryId` es el de la porción ('__none__' = sin categoría o categoría borrada).
 */
export function categoryItems(data: AppData, ym: YearMonth, categoryId: string, today = new Date()): CategoryItem[] {
  const todayISO = toISODate(today);
  const known = new Set(data.categories.map((c) => c.id));
  const keyOf = (id: string | null) => (id && known.has(id) ? id : '__none__');
  const items: CategoryItem[] = [];

  for (const t of data.transactions) {
    if (t.type !== 'expense' || t.adjustment || !isInMonth(t.date, ym) || keyOf(t.categoryId) !== categoryId) continue;
    items.push({
      id: t.id,
      kind: 'tx',
      label: t.note || data.categories.find((c) => c.id === t.categoryId)?.name || 'Gasto',
      date: t.date,
      amount: t.amount,
      estimated: false,
      pending: t.date > todayISO,
      tx: t,
    });
  }
  for (const r of recurringForMonth(data, ym)) {
    if (isRecurringIncome(r) || keyOf(r.categoryId) !== categoryId) continue;
    items.push({
      id: r.id,
      kind: 'fixed',
      label: r.name,
      date: dueDateISO(r, ym),
      amount: amountFor(r, ym),
      estimated: isEstimated(r, ym),
      pending: !isPaid(r, ym, today),
    });
  }
  return items.sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);
}

/** Hasta qué meses afecta un cambio o un borrado hecho viendo un mes concreto */
export type ChangeScope = 'month' | 'forward';

/**
 * Cambia el importe de un fijo sin tocar los meses anteriores:
 * - 'month': solo en ese mes.
 * - 'forward': desde ese mes en adelante (los meses anteriores conservan su importe).
 */
export function withAmountChange(r: RecurringExpense, key: string, amount: number, scope: ChangeScope): RecurringExpense {
  if (scope === 'month') return { ...r, actualAmounts: { ...(r.actualAmounts ?? {}), [key]: amount } };

  // Los cambios de un solo mes que había a partir de aquí quedan sustituidos por el nuevo importe
  // (en los de importe variable son importes reales del recibo y se conservan)
  const actualAmounts = r.variableAmount
    ? r.actualAmounts
    : Object.fromEntries(Object.entries(r.actualAmounts ?? {}).filter(([k]) => k < key));
  const earlier = Object.entries(r.amountFrom ?? {}).filter(([k]) => k < key);

  // Si el cambio es desde el primer mes, simplemente cambia el importe de siempre
  if (key <= r.startMonth) return { ...r, amount, amountFrom: undefined, actualAmounts };
  return { ...r, amountFrom: { ...Object.fromEntries(earlier), [key]: amount }, actualAmounts };
}

/**
 * Quita un fijo sin tocar los meses anteriores:
 * - 'month': solo en ese mes.
 * - 'forward': desde ese mes en adelante (termina el mes anterior).
 * Devuelve null si no queda ningún mes y hay que borrarlo del todo.
 */
export function withRemoval(r: RecurringExpense, key: string, scope: ChangeScope): RecurringExpense | null {
  if (scope === 'month') {
    const skippedMonths = [...new Set([...(r.skippedMonths ?? []), key])].sort();
    return { ...r, skippedMonths };
  }
  if (key <= r.startMonth) return null;
  const lastKey = ymKey(addMonths(ymFromKey(key), -1));
  if (r.endMonth && r.endMonth <= lastKey) return r;
  return { ...r, endMonth: lastKey };
}
