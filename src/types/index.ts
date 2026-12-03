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

export interface Transaction {
  id: string;
  type: TxType;
  /** Importe positivo en euros */
  amount: number;
  /** Solo para gastos; los ingresos usan null */
  categoryId: string | null;
  /** Fecha local YYYY-MM-DD */
  date: string;
  /** Concepto / nota */
  note: string;
  createdAt: number;
  updatedAt?: number;
}

export type Frequency = 'monthly' | 'yearly';

export interface RecurringExpense {
  id: string;
  name: string;
  amount: number;
  categoryId: string;
  frequency: Frequency;
  /** Día del mes de cobro (1-31). Si el mes es más corto se usa el último día. */
  day: number;
  /** Mes de cobro (1-12) para frecuencia anual; null si es mensual */
  month: number | null;
  /** Primer mes en el que computa (YYYY-MM) */
  startMonth: string;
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
  startMonth: string;
}

export type TabId ='summary' | 'calendar' | 'history' | 'settings';
