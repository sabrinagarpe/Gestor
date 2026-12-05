import { useState } from 'react';
import { useAppData } from '../hooks/useAppData';
import { todayISO } from '../utils/date';
import { formatEUR, sanitizeAmountInput } from '../utils/format';
import { Sheet } from './Sheet';
import { Toggle } from './Toggle';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Saldo actual que calcula la app */
  currentBalance: number;
}

/** Acepta "0", "12,50", "1.250,50"… (a diferencia de parseAmount, admite el 0) */
function parseBalance(input: string): number | null {
  let t = input.trim().replace(/[\s€]/g, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  if (!/^\d*\.?\d*$/.test(t) || t === '.') return null;
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

/**
 * «Ajustar saldo»: se escribe lo que hay de verdad en el banco y se apunta hoy la diferencia
 * como ajuste (cuenta en el saldo, pero no como ingreso ni como gasto).
 */
export function AdjustBalanceSheet({ open, onClose, currentBalance }: Props) {
  return open ? (
    <Sheet open title="Ajustar saldo" onClose={onClose}>
      <Body onClose={onClose} currentBalance={currentBalance} />
    </Sheet>
  ) : null;
}

function Body({ onClose, currentBalance }: Omit<Props, 'open'>) {
  const { addTransaction, activeAccount } = useAppData();
  const [text, setText] = useState('');
  const [negative, setNegative] = useState(false);

  const parsed = parseBalance(text);
  const real = parsed === null ? null : negative ? -parsed : parsed;
  const diff = real === null ? null : Math.round((real - currentBalance) * 100) / 100;

  const save = () => {
    if (diff === null || diff === 0) return;
    addTransaction({
      type: diff > 0 ? 'income' : 'expense',
      amount: Math.abs(diff),
      categoryId: null,
      date: todayISO(),
      note: 'Ajuste de saldo',
      adjustment: true,
    });
    onClose();
  };

  return (
    <div className="space-y-4">
      <div className="card px-4 py-5 text-center">
        <p className="text-[13px] font-medium uppercase tracking-wide text-ios-gray">
          ¿Cuánto tienes ahora en el banco?
        </p>
        <div className="mt-1 flex items-baseline justify-center gap-1">
          {negative && <span className="text-[30px] font-semibold text-ios-red">−</span>}
          <input
            inputMode="decimal"
            autoFocus
            placeholder="0,00"
            value={text}
            onChange={(e) => setText(sanitizeAmountInput(e.target.value))}
            className="input-amount tabular w-full min-w-0 bg-transparent text-center font-semibold outline-none placeholder:text-ios-gray2"
          />
          <span className="text-[30px] font-semibold text-ios-gray">€</span>
        </div>
        <p className="mt-1 text-[13px] text-ios-gray">
          En la cuenta «{activeAccount.name}», la app calcula {formatEUR(currentBalance)}
        </p>
      </div>

      <div className="card flex items-center justify-between gap-3 px-4 py-3">
        <span className="text-[17px]">El saldo está en negativo</span>
        <Toggle checked={negative} onChange={setNegative} label="El saldo está en negativo" />
      </div>

      {diff !== null && (
        <p className="px-2 text-center text-[15px] leading-snug text-ios-gray">
          {diff === 0 ? (
            '¡Cuadra! No hace falta ajustar nada.'
          ) : (
            <>
              Se apuntará hoy un ajuste de{' '}
              <span className={`font-semibold ${diff > 0 ? 'text-[#248A3D]' : 'text-ios-red'}`}>
                {diff > 0 ? '+' : '−'}
                {formatEUR(Math.abs(diff))}
              </span>
              . No cuenta como ingreso ni como gasto; solo corrige el saldo.
            </>
          )}
        </p>
      )}

      <button onClick={save} disabled={!diff} className="btn-primary">
        Ajustar saldo
      </button>
    </div>
  );
}
