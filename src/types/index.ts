export type TxType = 'expense' | 'income';

export interface Category {
  id: string;
  name: string;
  /** Clave de la paleta de iconos (ver utils/icons.ts) */
  icon: string;
  /** Color hexadecimal #RRGGBB */
  color: string;
  /** Último cambio (ms). Sirve para mezclar datos entre dispositivos. */
  updatedAt?: number;
}

/** Cuenta de gastos independiente (cada una con sus movimientos, fijos y saldo) */
export interface Account {
  id: string;
  name: string;
  /** Color hexadecimal #RRGGBB */
  color: string;
  createdAt: number;
  updatedAt?: number;
}

export interface Transaction {
  id: string;
  /** Cuenta a la que pertenece; si falta (datos antiguos), la principal */
  accountId?: string;
  type: TxType;
  /** Importe positivo en euros */
  amount: number;
  /** Solo para gastos; los ingresos usan null */
  categoryId: string | null;
  /** Fecha local YYYY-MM-DD */
  date: string;
  /** Concepto / nota */
  note: string;
  /** Ajuste de saldo para cuadrar con el banco: cuenta en el saldo, pero no como ingreso ni gasto */
  adjustment?: boolean;
  createdAt: number;
  updatedAt?: number;
}

export type Frequency = 'monthly' | 'quarterly' | 'semiannual' | 'yearly';

/** Movimiento fijo/recurrente: un gasto (por defecto) o un ingreso (p. ej. la nómina) */
export interface RecurringExpense {
  id: string;
  /** Cuenta a la que pertenece; si falta (datos antiguos), la principal */
  accountId?: string;
  /** 'expense' si falta (datos antiguos) */
  kind?: TxType;
  name: string;
  amount: number;
  /** Categoría del gasto; cadena vacía en los ingresos */
  categoryId: string;
  frequency: Frequency;
  /** Día del mes de cobro (1-31). Si el mes es más corto se usa el último día. */
  day: number;
  /** Mes de cobro (1-12): el del cobro anual, o el primero del ciclo trimestral/semestral; null si es mensual */
  month: number | null;
  /** Primer mes en el que computa (YYYY-MM) */
  startMonth: string;
  /** Último mes en el que computa (YYYY-MM), p. ej. el último plazo; null o ausente = sin fin */
  endMonth?: string | null;
  /** Importe variable (luz, agua, gas…): `amount` es el aproximado y cada mes puede tener su importe real */
  variableAmount?: boolean;
  /**
   * Importe de un mes concreto (clave YYYY-MM): el real en los fijos de importe variable,
   * o el cambiado «solo este mes» en los demás
   */
  actualAmounts?: Record<string, number>;
  /** Cambios de importe «de este mes en adelante»: mes YYYY-MM → nuevo importe desde ese mes */
  amountFrom?: Record<string, number>;
  /** Meses (YYYY-MM) en los que se quitó solo ese mes: no cuentan */
  skippedMonths?: string[];
  /** Estado manual por mes: clave YYYY-MM → pagado (true) / pendiente (false) */
  paidStatus: Record<string, boolean>;
  createdAt: number;
  updatedAt?: number;
}

export interface AppSettings {
  /** Pasar el saldo sobrante (o el déficit) de cada mes al siguiente */
  carryOver: boolean;
  updatedAt?: number;
}

export interface AppData {
  version: 1;
  categories: Category[];
  /** Cuentas creadas o renombradas; la principal existe siempre aunque no esté aquí */
  accounts?: Account[];
  transactions: Transaction[];
  recurring: RecurringExpense[];
  /** Preferencias que se sincronizan entre dispositivos (si falta, valores por defecto) */
  settings?: AppSettings;
  /** Registros borrados: id → momento del borrado (para propagarlo al sincronizar) */
  deleted?: Record<string, number>;
}

/** month: 0-11 */
export interface YearMonth {
  year: number;
  month: number;
}

/** Datos mínimos de un gasto fijo que se envían al servidor de notificaciones */
export interface PushScheduleItem {
  name: string;
  amount: number;
  day: number;
  month: number | null;
  /** Cada cuántos meses se repite (1, 3, 6 o 12). Si falta: 1 si month es null, 12 si no. */
  period?: number;
  startMonth: string;
  endMonth?: string | null;
  /** Importe variable: el aviso muestra «≈» salvo que ya haya importe real de ese mes */
  approx?: boolean;
  actualAmounts?: Record<string, number>;
  /** Meses (YYYY-MM) en los que no se cobra (quitado solo ese mes) */
  skip?: string[];
}

export type TabId ='summary' | 'calendar' | 'history' | 'settings';
