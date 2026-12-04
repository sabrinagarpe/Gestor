import type { Account, AppData } from '../types';
import { MAIN_ACCOUNT, MAIN_ACCOUNT_ID } from './defaults';

/** Cuenta de un movimiento o fijo (los datos antiguos no la tienen: son de la principal) */
export const accountOf = (x: { accountId?: string }) => x.accountId ?? MAIN_ACCOUNT_ID;

/** Lista de cuentas, siempre con la principal la primera */
export function getAccounts(data: AppData): Account[] {
  const list = data.accounts ?? [];
  const main = list.find((a) => a.id === MAIN_ACCOUNT_ID) ?? MAIN_ACCOUNT;
  return [main, ...list.filter((a) => a.id !== MAIN_ACCOUNT_ID)];
}

/** Los datos reducidos a una cuenta */
export function scopeToAccount(data: AppData, accountId: string): AppData {
  return {
    ...data,
    transactions: data.transactions.filter((t) => accountOf(t) === accountId),
    recurring: data.recurring.filter((r) => accountOf(r) === accountId),
  };
}
