import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAppData } from '../hooks/useAppData';
import type { Frequency, RecurringExpense, YearMonth } from '../types';
import { MONTHS, ymKey } from '../utils/date';
import { amountToInput, parseAmount, sanitizeAmountInput } from '../utils/format';
import { CategoryPicker } from './CategoryPicker';
import { SegmentedControl } from './SegmentedControl';
import { Sheet } from './Sheet';

interface Props {
  open: boolean;
  onClose: () => void;
  editing?: RecurringExpense | null;
  /** Mes que se está viendo (se usa como mes de inicio por defecto) */
  viewMonth: YearMonth;
}

export function RecurringForm({ open, onClose, editing, viewMonth }: Props) {
  return open ? (
    <Sheet open title={editing ? 'Editar gasto fijo' : 'Nuevo gasto fijo'} onClose={onClose}>
      <Body key={editing?.id ?? 'new'} onClose={onClose} editing={editing ?? null} viewMonth={viewMonth} />
    </Sheet>
  ) : null;
}

function Body({ onClose, editing, viewMonth }: { onClose: () => void; editing: RecurringExpense | null; viewMonth: YearMonth }) {
  const { data, addRecurring, updateRecurring, deleteRecurring } = useAppData();
  const [name, setName] = useState(editing?.name ?? '');
  const [amountText, setAmountText] = useState(editing ? amountToInput(editing.amount) : '');
  const [categoryId, setCategoryId] = useState<string>(editing?.categoryId ?? data.categories[0]?.id ?? '');
  const [frequency, setFrequency] = useState<Frequency>(editing?.frequency ?? 'monthly');
  const [day, setDay] = useState(editing?.day ?? 1);
  const [month, setMonth] = useState(editing?.month ?? viewMonth.month + 1);
  const [startMonth, setStartMonth] = useState(editing?.startMonth ?? ymKey(viewMonth));
  const [error, setError] = useState('');

  const amount = parseAmount(amountText);

  const save = () => {
    if (!name.trim()) return setError('Escribe un nombre.');
    if (!amount) return setError('Introduce un importe válido.');
    if (!categoryId) return setError('Elige una categoría.');
    const payload = {
      name: name.trim(),
      amount,
      categoryId,
      frequency,
      day,
      month: frequency === 'yearly' ? month : null,
      startMonth: startMonth || ymKey(viewMonth),
    };
    if (editing) updateRecurring({ ...editing, ...payload });
    else addRecurring(payload);
    onClose();
  };

  const remove = () => {
    if (!editing) return;
    if (window.confirm(`¿Eliminar "${editing.name}" del calendario de gastos fijos?`)) {
      deleteRecurring(editing.id);
      onClose();
    }
  };

  return (
    <div className="space-y-4">
      <div className="card divide-y divide-ios-gray5 overflow-hidden">
        <input
          placeholder="Nombre (ej. Hipoteca, Seguro coche)"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
          maxLength={60}
          className="h-[52px] w-full bg-transparent px-4 outline-none placeholder:text-ios-gray2"
        />
        <label className="flex items-center gap-2 px-4">
          <span className="shrink-0 text-[17px]">Importe</span>
          <input
            inputMode="decimal"
            placeholder="0,00"
            value={amountText}
            onChange={(e) => {
              setAmountText(sanitizeAmountInput(e.target.value));
              setError('');
            }}
            className="tabular h-[52px] w-full min-w-0 bg-transparent text-right font-semibold outline-none placeholder:text-ios-gray2"
          />
          <span className="text-ios-gray">€</span>
        </label>
      </div>

      <div className="card p-3">
        <p className="mb-3 px-1 text-[13px] font-medium uppercase tracking-wide text-ios-gray">Categoría</p>
        <CategoryPicker categories={data.categories} value={categoryId} onChange={setCategoryId} />
      </div>

      <div className="card space-y-1 overflow-hidden p-3">
        <SegmentedControl<Frequency>
          options={[
            { value: 'monthly', label: 'Mensual' },
            { value: 'yearly', label: 'Anual' },
          ]}
          value={frequency}
          onChange={setFrequency}
        />
        <div className="divide-y divide-ios-gray5">
          <label className="flex items-center justify-between gap-3 px-1 py-1.5">
            <span className="text-[17px]">Día de cobro</span>
            <select
              value={day}
              onChange={(e) => setDay(Number(e.target.value))}
              className="h-11 rounded-lg bg-transparent text-right text-ios-blue outline-none"
            >
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  Día {d}
                </option>
              ))}
            </select>
          </label>
          {frequency === 'yearly' && (
            <label className="flex items-center justify-between gap-3 px-1 py-1.5">
              <span className="text-[17px]">Mes</span>
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className="h-11 rounded-lg bg-transparent text-right text-ios-blue outline-none"
              >
                {MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex items-center justify-between gap-3 px-1 py-1.5">
            <span className="text-[17px]">Empieza en</span>
            <input
              type="month"
              value={startMonth}
              onChange={(e) => setStartMonth(e.target.value)}
              className="bg-transparent text-right text-ios-blue outline-none"
            />
          </label>
        </div>
        <p className="px-1 pt-1 text-[13px] leading-snug text-ios-gray">
          {frequency === 'monthly'
            ? `Se cobra el día ${day} de cada mes${day > 28 ? ' (o el último día si el mes es más corto)' : ''}.`
            : `Se cobra solo el ${day} de ${MONTHS[month - 1].toLowerCase()} y computa únicamente en el presupuesto de ese mes.`}
        </p>
      </div>

      {error && <p className="text-center text-[15px] text-ios-red">{error}</p>}

      <button onClick={save} className="btn-primary">
        {editing ? 'Guardar cambios' : 'Añadir gasto fijo'}
      </button>
      {editing && (
        <button onClick={remove} className="btn-danger">
          <Trash2 size={19} /> Eliminar gasto fijo
        </button>
      )}
    </div>
  );
}
