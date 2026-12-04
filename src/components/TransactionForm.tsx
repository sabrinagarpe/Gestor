import { CalendarClock, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAppData } from '../hooks/useAppData';
import type { Frequency, Transaction, TxType } from '../types';
import { MONTHS, parseISODate, todayISO, ymFromISO, ymKey } from '../utils/date';
import { amountToInput, parseAmount, sanitizeAmountInput } from '../utils/format';
import { CategoryPicker } from './CategoryPicker';
import { SegmentedControl } from './SegmentedControl';
import { Sheet } from './Sheet';
import { describeSchedule, EndMonthField, FrequencyPicker, VariableAmountToggle } from './RecurringForm';
import { Toggle } from './Toggle';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Si se pasa, se edita este movimiento */
  editing?: Transaction | null;
  /** Fecha por defecto para movimientos nuevos */
  defaultDate?: string;
}

const INCOME_CONCEPTS = ['Nómina', 'Ingreso', 'Extra', 'Paga extra', 'Bizum', 'Devolución'];

export function TransactionForm({ open, onClose, editing, defaultDate }: Props) {
  const { accounts, activeAccount } = useAppData();
  // Con varias cuentas, el título dice en cuál se va a guardar
  const title = editing
    ? 'Editar movimiento'
    : accounts.length > 1
      ? `Nuevo en ${activeAccount.name}`
      : 'Nuevo movimiento';
  // Se remonta (key) cada vez que se abre, así el estado inicial siempre está limpio
  return open ? (
    <Sheet open title={title} onClose={onClose}>
      <FormBody key={editing?.id ?? 'new'} onClose={onClose} editing={editing ?? null} defaultDate={defaultDate} />
    </Sheet>
  ) : null;
}

function FormBody({
  onClose,
  editing,
  defaultDate,
}: {
  onClose: () => void;
  editing: Transaction | null;
  defaultDate?: string;
}) {
  const { data, addTransaction, updateTransaction, deleteTransaction, addRecurring } = useAppData();

  const [type, setType] = useState<TxType>(editing?.type ?? 'expense');
  const [amountText, setAmountText] = useState(editing ? amountToInput(editing.amount) : '');
  const [categoryId, setCategoryId] = useState<string | null>(
    editing?.categoryId ?? data.categories[0]?.id ?? null,
  );
  const [date, setDate] = useState(editing?.date ?? defaultDate ?? todayISO());
  const [note, setNote] = useState(editing?.note ?? '');
  const [concept, setConcept] = useState(editing?.type === 'income' ? editing.note : 'Nómina');
  const [isRecurring, setIsRecurring] = useState(false);
  const [frequency, setFrequency] = useState<Frequency>('monthly');
  const [endMonth, setEndMonth] = useState<string | null>(null);
  const [variableAmount, setVariableAmount] = useState(false);
  const [error, setError] = useState('');

  const amount = parseAmount(amountText);
  const dateObj = parseISODate(date || todayISO());

  const save = () => {
    if (!amount) return setError('Introduce un importe válido.');
    if (!date) return setError('Elige una fecha.');

    if (type === 'expense' && !categoryId) return setError('Elige una categoría.');

    // Fijo/recurrente: va al calendario de fijos (no se apunta también como movimiento suelto).
    // Si se está editando un movimiento ya apuntado, se convierte: pasa a fijos y sale del historial.
    if (isRecurring) {
      if (endMonth && endMonth < ymKey(ymFromISO(date))) return setError('El mes de fin no puede ser anterior al de inicio.');
      const category = data.categories.find((c) => c.id === categoryId);
      addRecurring({
        kind: type,
        name:
          type === 'income'
            ? concept.trim() || 'Ingreso fijo'
            : note.trim() || category?.name || 'Gasto fijo',
        amount,
        categoryId: type === 'income' ? '' : (categoryId ?? ''),
        frequency,
        day: dateObj.getDate(),
        month: frequency === 'monthly' ? null : dateObj.getMonth() + 1,
        startMonth: ymKey(ymFromISO(date)),
        endMonth,
        variableAmount,
      });
      if (editing) deleteTransaction(editing.id);
      onClose();
      return;
    }

    if (type === 'expense') {
      const payload = { type, amount, categoryId, date, note: note.trim() };
      if (editing) updateTransaction({ ...editing, ...payload });
      else addTransaction(payload);
    } else {
      const payload = { type, amount, categoryId: null, date, note: concept.trim() || 'Ingreso' };
      if (editing) updateTransaction({ ...editing, ...payload });
      else addTransaction(payload);
    }
    onClose();
  };

  const remove = () => {
    if (!editing) return;
    if (window.confirm('¿Eliminar este movimiento? No se puede deshacer.')) {
      deleteTransaction(editing.id);
      onClose();
    }
  };

  const isIncome = type === 'income';

  const recurringBlock = (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <span
            className={`flex h-8 w-8 items-center justify-center rounded-lg text-white ${isIncome ? 'bg-ios-green' : 'bg-ios-orange'}`}
          >
            <CalendarClock size={18} />
          </span>
          <span className="text-[17px] leading-tight">
            {editing ? 'Convertir en fijo / recurrente' : isIncome ? 'Ingreso fijo / recurrente' : 'Gasto fijo / recurrente'}
          </span>
        </div>
        <Toggle
          checked={isRecurring}
          onChange={setIsRecurring}
          label={isIncome ? 'Ingreso fijo o recurrente' : 'Gasto fijo o recurrente'}
        />
      </div>
      {isRecurring && (
        <div className="space-y-3 border-t border-ios-gray5 px-4 py-3">
          <FrequencyPicker value={frequency} onChange={setFrequency} />
          <p className="text-[14px] leading-snug text-ios-gray">
            {describeSchedule(type, frequency, dateObj.getDate(), dateObj.getMonth() + 1)} Empieza en{' '}
            {MONTHS[dateObj.getMonth()].toLowerCase()} {dateObj.getFullYear()} y se añadirá a tus fijos.
            {editing && ' Este movimiento saldrá del historial para no contarlo dos veces.'}
          </p>
          <div className="-mx-4 border-t border-ios-gray5">
            <VariableAmountToggle checked={variableAmount} onChange={setVariableAmount} income={isIncome} />
          </div>
          <div className="-mx-1 border-t border-ios-gray5 pt-1">
            <EndMonthField
              startMonth={ymKey(ymFromISO(date || todayISO()))}
              value={endMonth}
              onChange={setEndMonth}
              preview={{
                frequency,
                month: frequency === 'monthly' ? null : dateObj.getMonth() + 1,
                day: dateObj.getDate(),
                kind: type,
              }}
            />
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <SegmentedControl<TxType>
        options={[
          { value: 'expense', label: 'Gasto' },
          { value: 'income', label: 'Ingreso / Nómina' },
        ]}
        value={type}
        onChange={(t) => {
          setType(t);
          setError('');
        }}
      />

      {/* Importe */}
      <div className="card px-4 py-5 text-center">
        <label htmlFor="amount" className="text-[13px] font-medium uppercase tracking-wide text-ios-gray">
          Importe
        </label>
        <div className="mt-1 flex items-baseline justify-center gap-1">
          <input
            id="amount"
            inputMode="decimal"
            autoComplete="off"
            enterKeyHint="done"
            placeholder="0,00"
            value={amountText}
            onChange={(e) => {
              setAmountText(sanitizeAmountInput(e.target.value));
              setError('');
            }}
            className={`input-amount tabular w-full min-w-0 bg-transparent text-center font-semibold outline-none placeholder:text-ios-gray2 ${
              isIncome ? 'text-ios-green' : 'text-ios-label'
            }`}
          />
          <span className="text-[30px] font-semibold text-ios-gray">€</span>
        </div>
      </div>

      {!isIncome ? (
        <>
          <div className="card p-3">
            <p className="mb-3 px-1 text-[13px] font-medium uppercase tracking-wide text-ios-gray">Categoría</p>
            <CategoryPicker categories={data.categories} value={categoryId} onChange={setCategoryId} />
          </div>

          <div className="card divide-y divide-ios-gray5 overflow-hidden">
            <label className="flex items-center justify-between gap-3 px-4 py-1.5">
              <span className="text-[17px]">Fecha</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="bg-transparent text-right text-ios-blue outline-none"
              />
            </label>
            <label className="flex items-center gap-3 px-4">
              <input
                placeholder="Nota o concepto (opcional)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={80}
                className="h-[52px] w-full bg-transparent outline-none placeholder:text-ios-gray2"
              />
            </label>
          </div>

          {recurringBlock}
        </>
      ) : (
        <div className="card divide-y divide-ios-gray5 overflow-hidden">
          <div className="px-4 py-3">
            <input
              placeholder="Concepto (ej. Nómina)"
              value={concept}
              onChange={(e) => setConcept(e.target.value)}
              maxLength={80}
              className="h-10 w-full bg-transparent outline-none placeholder:text-ios-gray2"
            />
            <div className="no-scrollbar -mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1">
              {INCOME_CONCEPTS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setConcept(c)}
                  className={`h-9 shrink-0 rounded-full px-3.5 text-[14px] font-medium ${
                    concept === c ? 'bg-ios-green text-white' : 'bg-ios-gray6 text-ios-label'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-center justify-between gap-3 px-4 py-1.5">
            <span className="text-[17px]">Fecha</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="bg-transparent text-right text-ios-blue outline-none"
            />
          </label>
        </div>
      )}
      {isIncome && recurringBlock}

      {error && <p className="px-1 text-center text-[15px] text-ios-red">{error}</p>}

      <button onClick={save} disabled={!amount} className="btn-primary">
        {editing
          ? isRecurring
            ? 'Convertir en fijo'
            : 'Guardar cambios'
          : isIncome
            ? isRecurring
              ? 'Añadir ingreso fijo'
              : 'Añadir ingreso'
            : isRecurring
              ? 'Añadir gasto fijo'
              : 'Añadir gasto'}
      </button>
      {editing && (
        <button onClick={remove} className="btn-danger">
          <Trash2 size={19} /> Eliminar movimiento
        </button>
      )}
    </div>
  );
}
