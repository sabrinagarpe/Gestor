import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAppData } from '../hooks/useAppData';
import type { Frequency, RecurringExpense, TxType, YearMonth } from '../types';
import {
  amountFor,
  baseAmountFor,
  type ChangeScope,
  cycleMonths,
  FREQUENCY_LABEL,
  isSkipped,
  occursInMonth,
  totalInstallments,
  withAmountChange,
  withRemoval,
} from '../utils/budget';
import { MONTHS, ymFromKey, ymKey } from '../utils/date';
import { amountToInput, formatEUR, parseAmount, sanitizeAmountInput } from '../utils/format';
import { CategoryPicker } from './CategoryPicker';
import { SegmentedControl } from './SegmentedControl';
import { Sheet } from './Sheet';
import { Toggle } from './Toggle';

interface Props {
  open: boolean;
  onClose: () => void;
  editing?: RecurringExpense | null;
  /** Mes que se está viendo (se usa como mes de inicio por defecto) */
  viewMonth: YearMonth;
}

export const FREQUENCY_OPTIONS: { value: Frequency; label: string }[] = (
  ['monthly', 'quarterly', 'semiannual', 'yearly'] as Frequency[]
).map((value) => ({ value, label: FREQUENCY_LABEL[value] }));

/** "Se cobra el día 5 de enero, abril, julio y octubre." */
export function describeSchedule(kind: TxType, frequency: Frequency, day: number, month: number): string {
  const verb = kind === 'income' ? 'Se cobra' : 'Se paga';
  const shortMonth = day > 28 ? ' (o el último día si el mes es más corto)' : '';
  if (frequency === 'monthly') return `${verb} el día ${day} de cada mes${shortMonth}.`;
  const names = cycleMonths(frequency, month).map((m) => MONTHS[m - 1].toLowerCase());
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names.at(-1)}` : names[0];
  return `${verb} el día ${day} de ${list}${shortMonth}. Solo cuenta en el presupuesto de ${
    names.length > 1 ? 'esos meses' : 'ese mes'
  }.`;
}

export function RecurringForm({ open, onClose, editing, viewMonth }: Props) {
  const isIncome = editing?.kind === 'income';
  return open ? (
    <Sheet
      open
      title={editing ? (isIncome ? 'Editar ingreso fijo' : 'Editar gasto fijo') : 'Nuevo fijo'}
      onClose={onClose}
    >
      <Body key={editing?.id ?? 'new'} onClose={onClose} editing={editing ?? null} viewMonth={viewMonth} />
    </Sheet>
  ) : null;
}

function Body({ onClose, editing, viewMonth }: { onClose: () => void; editing: RecurringExpense | null; viewMonth: YearMonth }) {
  const { data, addRecurring, updateRecurring, deleteRecurring } = useAppData();
  const [kind, setKind] = useState<TxType>(editing?.kind ?? 'expense');
  const [name, setName] = useState(editing?.name ?? '');
  // Al editar se muestra el importe del mes que se está viendo (en los variables, el aproximado)
  const viewKey = ymKey(viewMonth);
  const initialAmount = editing
    ? editing.variableAmount
      ? baseAmountFor(editing, viewMonth)
      : amountFor(editing, viewMonth)
    : null;
  const [amountText, setAmountText] = useState(initialAmount !== null ? amountToInput(initialAmount) : '');
  const [categoryId, setCategoryId] = useState<string>(
    editing?.categoryId || data.categories[0]?.id || '',
  );
  const [frequency, setFrequency] = useState<Frequency>(editing?.frequency ?? 'monthly');
  const [day, setDay] = useState(editing?.day ?? 1);
  const [month, setMonth] = useState(editing?.month ?? viewMonth.month + 1);
  const [startMonth, setStartMonth] = useState(editing?.startMonth ?? ymKey(viewMonth));
  const [endMonth, setEndMonth] = useState<string | null>(editing?.endMonth ?? null);
  const [variableAmount, setVariableAmount] = useState(editing?.variableAmount ?? false);
  const [error, setError] = useState('');
  /** Pregunta pendiente: a qué meses afecta el cambio de importe o el borrado */
  const [ask, setAsk] = useState<'amount' | 'delete' | null>(null);

  const amount = parseAmount(amountText);
  // ¿Tiene sentido «solo este mes»? (el fijo se cobra en el mes que se está viendo)
  const inViewMonth = !!editing && occursInMonth(editing, viewMonth) && !isSkipped(editing, viewMonth);
  const monthLabel = `${MONTHS[viewMonth.month].toLowerCase()} de ${viewMonth.year}`;
  const income = kind === 'income';
  const noun = income ? 'ingreso fijo' : 'gasto fijo';

  const save = (scope?: ChangeScope) => {
    if (!name.trim()) return setError('Escribe un nombre.');
    if (!amount) return setError('Introduce un importe válido.');
    if (!income && !categoryId) return setError('Elige una categoría.');
    const start = startMonth || ymKey(viewMonth);
    if (endMonth && endMonth < start) return setError('El mes de fin no puede ser anterior al de inicio.');
    const payload = {
      kind,
      name: name.trim(),
      amount,
      categoryId: income ? '' : categoryId,
      frequency,
      day,
      month: frequency === 'monthly' ? null : month,
      startMonth: start,
      endMonth: endMonth || null,
      variableAmount,
    };
    if (!editing) {
      addRecurring(payload);
      onClose();
      return;
    }
    // El importe nunca cambia en los meses anteriores: se pregunta si es solo este mes o desde este mes
    const { amount: _amount, ...rest } = payload;
    const updated = { ...editing, ...rest };
    if (amount === initialAmount) {
      updateRecurring(updated);
      onClose();
      return;
    }
    if (!scope) {
      if (inViewMonth) return setAsk('amount');
      scope = 'forward';
    }
    updateRecurring(withAmountChange(updated, viewKey, amount, scope));
    onClose();
  };

  const remove = (scope: ChangeScope | 'all') => {
    if (!editing) return;
    const next = scope === 'all' ? null : withRemoval(editing, viewKey, scope);
    if (next) updateRecurring(next);
    else deleteRecurring(editing.id);
    onClose();
  };

  if (ask && editing) {
    const isDelete = ask === 'delete';
    const prevMonth = MONTHS[(viewMonth.month + 11) % 12].toLowerCase();
    return (
      <div className="space-y-4">
        <div className="card px-5 py-4">
          <p className="text-[17px] font-semibold">
            {isDelete ? `¿Quitar «${editing.name}»?` : `¿Cambiar el importe de «${editing.name}»?`}
          </p>
          <p className="mt-1 text-[15px] leading-snug text-ios-gray">
            {isDelete
              ? `Los meses anteriores a ${monthLabel} no cambian: lo que ya pagaste sigue contando.`
              : `Pasará a ${amount ? formatEUR(amount) : ''}. Los meses anteriores a ${monthLabel} conservan su importe.`}
          </p>
        </div>
        <div className="space-y-2">
          {inViewMonth && (
            <ScopeButton
              title={`Solo en ${monthLabel}`}
              sub={isDelete ? 'Los demás meses siguen igual.' : 'Los meses siguientes siguen con el importe de antes.'}
              onClick={() => (isDelete ? remove('month') : save('month'))}
              danger={isDelete}
            />
          )}
          <ScopeButton
            title={`Desde ${monthLabel} en adelante`}
            sub={
              isDelete
                ? `Deja de contar a partir de este mes. El último será ${prevMonth}.`
                : 'También en todos los meses siguientes.'
            }
            onClick={() => (isDelete ? remove('forward') : save('forward'))}
            danger={isDelete}
          />
        </div>
        {isDelete && (
          <button
            onClick={() => {
              if (window.confirm(`¿Borrar «${editing.name}» también de los meses pasados? Cambiará el saldo que arrastras.`))
                remove('all');
            }}
            className="w-full py-2 text-center text-[15px] text-ios-red"
          >
            Borrarlo del todo, también de los meses pasados
          </button>
        )}
        <button onClick={() => setAsk(null)} className="w-full py-2 text-center text-[17px] text-ios-blue">
          Volver
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <SegmentedControl<TxType>
        options={[
          { value: 'expense', label: 'Gasto fijo' },
          { value: 'income', label: 'Ingreso fijo' },
        ]}
        value={kind}
        onChange={(k) => {
          setKind(k);
          setError('');
        }}
      />

      <div className="card divide-y divide-ios-gray5 overflow-hidden">
        <input
          placeholder={income ? 'Nombre (ej. Nómina, Alquiler piso)' : 'Nombre (ej. Hipoteca, Seguro coche)'}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
          maxLength={60}
          className="h-[52px] w-full bg-transparent px-4 outline-none placeholder:text-ios-gray2"
        />
        <label className="flex items-center gap-2 px-4">
          <span className="shrink-0 text-[17px]">{variableAmount ? 'Importe aprox.' : 'Importe'}</span>
          <input
            inputMode="decimal"
            placeholder="0,00"
            value={amountText}
            onChange={(e) => {
              setAmountText(sanitizeAmountInput(e.target.value));
              setError('');
            }}
            className={`tabular h-[52px] w-full min-w-0 bg-transparent text-right font-semibold outline-none placeholder:text-ios-gray2 ${
              income ? 'text-ios-green' : ''
            }`}
          />
          <span className="text-ios-gray">€</span>
        </label>
        <VariableAmountToggle checked={variableAmount} onChange={setVariableAmount} income={income} />
      </div>

      {!income && (
        <div className="card p-3">
          <p className="mb-3 px-1 text-[13px] font-medium uppercase tracking-wide text-ios-gray">Categoría</p>
          <CategoryPicker categories={data.categories} value={categoryId} onChange={setCategoryId} />
        </div>
      )}

      <div className="card space-y-1 overflow-hidden p-3">
        <FrequencyPicker value={frequency} onChange={setFrequency} />
        <div className="divide-y divide-ios-gray5">
          <label className="flex items-center justify-between gap-3 px-1 py-1.5">
            <span className="text-[17px]">Día</span>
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
          {frequency !== 'monthly' && (
            <label className="flex items-center justify-between gap-3 px-1 py-1.5">
              <span className="text-[17px]">{frequency === 'yearly' ? 'Mes' : 'Primer mes'}</span>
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
          <EndMonthField
            startMonth={startMonth || ymKey(viewMonth)}
            value={endMonth}
            onChange={(v) => {
              setEndMonth(v);
              setError('');
            }}
            preview={{ frequency, month: frequency === 'monthly' ? null : month, day, kind }}
          />
        </div>
        <p className="px-1 pt-1 text-[13px] leading-snug text-ios-gray">{describeSchedule(kind, frequency, day, month)}</p>
      </div>

      {error && <p className="text-center text-[15px] text-ios-red">{error}</p>}

      <button onClick={() => save()} className="btn-primary">
        {editing ? 'Guardar cambios' : `Añadir ${noun}`}
      </button>
      {editing && (
        <button onClick={() => setAsk('delete')} className="btn-danger">
          <Trash2 size={19} /> Eliminar {noun}
        </button>
      )}
    </div>
  );
}

/** Selector de frecuencia en 2×2 (cuatro opciones no caben bien en una fila en móvil) */
export function FrequencyPicker({ value, onChange }: { value: Frequency; onChange: (f: Frequency) => void }) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#E3E3E8] p-0.5" role="radiogroup" aria-label="Frecuencia">
      {FREQUENCY_OPTIONS.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={`h-9 rounded-[10px] text-[15px] font-medium transition ${
              active ? 'bg-white text-ios-label shadow-[0_1px_3px_rgba(0,0,0,0.12)]' : 'text-ios-label/70'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Fecha de fin opcional (pagos a plazos, préstamos, suscripciones con permanencia…).
 * Muestra cuántos pagos son en total y cuándo es el último.
 */
export function EndMonthField({
  startMonth,
  value,
  onChange,
  preview,
}: {
  startMonth: string;
  value: string | null;
  onChange: (v: string | null) => void;
  preview: Pick<RecurringExpense, 'frequency' | 'month' | 'day' | 'kind'>;
}) {
  const hasEnd = value !== null;
  const summary = (() => {
    if (!value || value < startMonth) return null;
    const temp: RecurringExpense = {
      id: 'preview', name: '', amount: 0, categoryId: '', paidStatus: {}, createdAt: 0,
      ...preview, startMonth, endMonth: value,
    };
    const total = totalInstallments(temp) ?? 0;
    if (total === 0) return 'No hay ningún pago entre esas fechas.';
    const ym = ymFromKey(value);
    return `${total} ${total === 1 ? 'pago' : 'pagos'} en total; el último en ${MONTHS[ym.month].toLowerCase()} de ${ym.year}.`;
  })();

  return (
    <div className="px-1 py-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[17px]">Tiene fecha de fin</span>
        <Toggle
          checked={hasEnd}
          onChange={(on) => onChange(on ? (value ?? startMonth) : null)}
          label="Tiene fecha de fin"
        />
      </div>
      {hasEnd && (
        <>
          <label className="mt-1 flex items-center justify-between gap-3">
            <span className="text-[17px]">Termina en</span>
            <input
              type="month"
              min={startMonth}
              value={value ?? ''}
              onChange={(e) => onChange(e.target.value || startMonth)}
              className="bg-transparent text-right text-ios-blue outline-none"
            />
          </label>
          <p className={`pt-1 text-[13px] leading-snug ${value && value < startMonth ? 'text-ios-red' : 'text-ios-gray'}`}>
            {value && value < startMonth ? 'El mes de fin es anterior al de inicio.' : summary}
          </p>
        </>
      )}
    </div>
  );
}

/** «Importe variable»: para fijos cuyo importe cambia cada mes (luz, agua, gas…) */
export function VariableAmountToggle({
  checked,
  onChange,
  income,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  income: boolean;
}) {
  return (
    <div className="px-4 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[17px] leading-tight">
          Importe variable
          <span className="block text-[12px] text-ios-gray">
            {income ? 'Ej.: comisiones, horas extra' : 'Ej.: luz, agua, gas, teléfono'}
          </span>
        </span>
        <Toggle checked={checked} onChange={onChange} label="Importe variable" />
      </div>
      {checked && (
        <p className="pt-1.5 text-[13px] leading-snug text-ios-gray">
          Pon un importe aproximado. Cuenta en el presupuesto con «≈» hasta que, cada mes, apuntes el importe real
          desde la pestaña Fijos.
        </p>
      )}
    </div>
  );
}

function ScopeButton({ title, sub, onClick, danger }: { title: string; sub: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className="card block w-full px-5 py-3.5 text-left active:opacity-70">
      <span className={`block text-[17px] font-semibold ${danger ? 'text-ios-red' : 'text-ios-blue'}`}>{title}</span>
      <span className="mt-0.5 block text-[14px] leading-snug text-ios-gray">{sub}</span>
    </button>
  );
}
