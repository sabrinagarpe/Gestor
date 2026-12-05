import { ArrowUpRight, CalendarClock, Check, Clock, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAppData } from '../hooks/useAppData';
import type { RecurringExpense, YearMonth } from '../types';
import {
  amountFor,
  baseAmountFor,
  dueDay,
  FREQUENCY_LABEL,
  installmentNumber,
  isManualStatus,
  isPaid,
  isEstimated,
  isRecurringIncome,
  recurringForMonth,
  totalInstallments,
} from '../utils/budget';
import { daysInMonth, mondayIndex, MONTHS, MONTHS_SHORT, pad, sameYearMonth, currentYearMonth, WEEKDAYS_SHORT, ymKey } from '../utils/date';
import { amountToInput, formatEUR, parseAmount, sanitizeAmountInput } from '../utils/format';
import { AccountSwitcher } from './AccountSwitcher';
import { Sheet } from './Sheet';
import { CategoryBadge } from './CategoryIcon';
import { MonthSelector } from './MonthSelector';
import { RecurringForm } from './RecurringForm';
import { ScreenHeader } from './ScreenHeader';

interface Props {
  month: YearMonth;
  onMonthChange: (ym: YearMonth) => void;
}

export function CalendarScreen({ month, onMonthChange }: Props) {
  const { accountData: data, getCategory, setRecurringPaid } = useAppData();
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [actualFor, setActualFor] = useState<RecurringExpense | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringExpense | null>(null);

  const items = useMemo(() => recurringForMonth(data, month), [data, month]);
  const key = ymKey(month);
  const today = new Date();
  const isCurrentMonth = sameYearMonth(month, currentYearMonth());

  const byDay = useMemo(() => {
    const map = new Map<number, RecurringExpense[]>();
    for (const r of items) {
      const d = dueDay(r, month);
      map.set(d, [...(map.get(d) ?? []), r]);
    }
    return map;
  }, [items, month]);

  const sum = (xs: RecurringExpense[]) => xs.reduce((s, r) => s + amountFor(r, month), 0);
  const expenses = items.filter((r) => !isRecurringIncome(r));
  const incomes = items.filter(isRecurringIncome);
  const total = sum(expenses);
  const paid = sum(expenses.filter((r) => isPaid(r, month, today)));
  const incomeTotal = sum(incomes);
  const incomeReceived = sum(incomes.filter((r) => isPaid(r, month, today)));
  const estimatedTotal = sum(expenses.filter((r) => isEstimated(r, month)));
  const colorOf = (r: RecurringExpense) => (isRecurringIncome(r) ? INCOME_COLOR : getCategory(r.categoryId)?.color ?? '#8E8E93');

  const firstOffset = mondayIndex(new Date(month.year, month.month, 1));
  const nDays = daysInMonth(month);
  const cells: (number | null)[] = [
    ...Array.from({ length: firstOffset }, () => null),
    ...Array.from({ length: nDays }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const visible = selectedDay ? items.filter((r) => dueDay(r, month) === selectedDay) : items;

  const changeMonth = (ym: YearMonth) => {
    setSelectedDay(null);
    onMonthChange(ym);
  };

  const togglePaid = (r: RecurringExpense) => {
    const current = isPaid(r, month, today);
    setRecurringPaid(r.id, key, !current);
  };

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };

  return (
    <div className="space-y-4">
      <ScreenHeader
        title="Fijos"
        right={
          <div className="flex min-w-0 items-end gap-2">
            <AccountSwitcher variant="pill" />
            <button
              onClick={openNew}
              className="mb-1 flex h-10 shrink-0 items-center gap-1 rounded-full bg-ios-blue/10 px-3.5 text-[15px] font-semibold text-ios-blue"
            >
              <Plus size={18} strokeWidth={2.6} /> Añadir
            </button>
          </div>
        }
      />
      <MonthSelector value={month} onChange={changeMonth} />

      {/* Calendario */}
      <section className="card p-3">
        <div className="grid grid-cols-7 pb-1">
          {WEEKDAYS_SHORT.map((d) => (
            <span key={d} className="py-1 text-center text-[12px] font-semibold text-ios-gray">
              {d}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-1">
          {cells.map((day, i) => {
            if (day === null) return <span key={i} />;
            const dayItems = byDay.get(day) ?? [];
            const isToday = isCurrentMonth && day === today.getDate();
            const isSelected = selectedDay === day;
            return (
              <button
                key={i}
                onClick={() => setSelectedDay(isSelected ? null : day)}
                className="flex h-[50px] flex-col items-center justify-start gap-1 pt-1"
                aria-label={`Día ${day}${dayItems.length ? `, ${dayItems.length} movimiento(s) fijo(s)` : ''}`}
              >
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-[16px] tabular ${
                    isSelected
                      ? 'bg-ios-label font-semibold text-white'
                      : isToday
                        ? 'bg-ios-blue font-semibold text-white'
                        : dayItems.length
                          ? 'font-semibold text-ios-label'
                          : 'text-ios-label/80'
                  }`}
                >
                  {day}
                </span>
                <span className="flex h-1.5 items-center gap-[3px]">
                  {dayItems.slice(0, 3).map((r) => (
                    <span
                      key={r.id}
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: colorOf(r) }}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Totales */}
      <section className="grid grid-cols-3 gap-2">
        <Stat label="Gastos fijos" value={formatEUR(total)} />
        <Stat label="Pagado" value={formatEUR(paid)} color="text-ios-green" />
        <Stat label="Pendiente" value={formatEUR(total - paid)} color="text-ios-orange" />
      </section>
      {estimatedTotal > 0 && (
        <p className="-mt-2 px-1 text-[12px] leading-snug text-ios-gray">
          Incluye ≈ {formatEUR(estimatedTotal)} de importes variables aún sin confirmar.
        </p>
      )}
      {incomeTotal > 0 && (
        <section className="card flex items-center gap-3 px-4 py-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ios-green text-white">
            <ArrowUpRight size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-medium">Ingresos fijos</span>
            <span className="block text-[12px] text-ios-gray">
              {formatEUR(incomeReceived)} cobrado · {formatEUR(incomeTotal - incomeReceived)} pendiente
            </span>
          </span>
          <span className="tabular text-[16px] font-semibold text-[#248A3D]">+{formatEUR(incomeTotal)}</span>
        </section>
      )}

      {/* Lista */}
      <section>
        <div className="flex items-center justify-between px-1 pb-2">
          <h2 className="text-[13px] font-medium uppercase tracking-wide text-ios-gray">
            {selectedDay ? `Fijos del día ${selectedDay}` : 'Fijos del mes'}
          </h2>
          {selectedDay && (
            <button onClick={() => setSelectedDay(null)} className="text-[15px] text-ios-blue">
              Ver todos
            </button>
          )}
        </div>

        {visible.length === 0 ? (
          <div className="card flex flex-col items-center px-6 py-8 text-center">
            <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-ios-orange/15 text-ios-orange">
              <CalendarClock size={24} />
            </span>
            <p className="text-[15px] text-ios-gray">
              {selectedDay ? 'No hay nada programado este día.' : 'No hay gastos ni ingresos fijos programados para este mes.'}
            </p>
            {!selectedDay && (
              <button onClick={openNew} className="mt-3 h-11 rounded-full bg-ios-blue/10 px-5 font-semibold text-ios-blue">
                Añadir gasto o ingreso fijo
              </button>
            )}
          </div>
        ) : (
          <ul className="card divide-y divide-ios-gray5 overflow-hidden">
            {visible.map((r) => {
              const income = isRecurringIncome(r);
              const cat = getCategory(r.categoryId);
              const color = colorOf(r);
              const paidNow = isPaid(r, month, today);
              const manual = isManualStatus(r, month);
              const d = dueDay(r, month);
              return (
                <li key={r.id} className="flex items-center gap-3 px-4 py-3">
                  <button
                    onClick={() => {
                      setEditing(r);
                      setFormOpen(true);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span
                      className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl leading-none"
                      style={{ backgroundColor: `${color}1F`, color }}
                    >
                      <span className="text-[18px] font-bold tabular">{pad(d)}</span>
                      <span className="text-[11px] font-medium">{MONTHS_SHORT[month.month]}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-medium">{r.name}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        {income ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-ios-green/15 px-2 py-0.5 text-[12px] font-medium text-[#248A3D]">
                            <ArrowUpRight size={12} strokeWidth={2.4} /> Ingreso
                          </span>
                        ) : (
                          <CategoryBadge category={cat} />
                        )}
                        <span className="text-[12px] text-ios-gray">{FREQUENCY_LABEL[r.frequency]}</span>
                        {(() => {
                          const n = installmentNumber(r, month);
                          const total = totalInstallments(r);
                          if (!n || !total) return null;
                          return (
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                                n === total ? 'bg-ios-blue/15 text-ios-blue' : 'bg-ios-gray6 text-ios-gray'
                              }`}
                            >
                              {n === total ? `Último plazo (${n}/${total})` : `Plazo ${n} de ${total}`}
                            </span>
                          );
                        })()}
                      </span>
                    </span>
                  </button>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span
                      className={`tabular text-[16px] font-semibold ${income ? 'text-[#248A3D]' : ''} ${
                        isEstimated(r, month) ? 'opacity-60' : ''
                      }`}
                    >
                      {isEstimated(r, month) ? '≈ ' : ''}
                      {income ? '+' : ''}
                      {formatEUR(amountFor(r, month))}
                    </span>
                    <button
                      onClick={() => togglePaid(r)}
                      title={manual ? 'Estado confirmado manualmente' : 'Estado automático según la fecha'}
                      className={`flex h-7 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold ${
                        paidNow ? 'bg-ios-green/15 text-[#248A3D]' : 'bg-ios-orange/15 text-[#C93400]'
                      }`}
                    >
                      {paidNow ? <Check size={13} strokeWidth={3} /> : <Clock size={13} strokeWidth={2.6} />}
                      {paidNow ? (income ? 'Cobrado' : 'Pagado') : 'Pendiente'}
                      {manual && <span className="ml-0.5 h-1 w-1 rounded-full bg-current" />}
                    </button>
                    {r.variableAmount && (
                      <button onClick={() => setActualFor(r)} className="text-[12px] font-semibold text-ios-blue">
                        {isEstimated(r, month) ? 'Poner importe real' : 'Cambiar importe'}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="px-2 pt-2 text-[12px] leading-snug text-ios-gray">
          El estado se calcula según la fecha. Toca la etiqueta para marcarlo a mano como pagado/cobrado o pendiente.
        </p>
      </section>

      <RecurringForm open={formOpen} onClose={() => setFormOpen(false)} editing={editing} viewMonth={month} />
      <ActualAmountSheet recurring={actualFor} month={month} onClose={() => setActualFor(null)} />
    </div>
  );
}

const INCOME_COLOR = '#34C759';

function Stat({ label, value, color = 'text-ios-label' }: { label: string; value: string; color?: string }) {
  return (
    <div className="card px-3 py-2.5">
      <p className="text-[11px] font-medium uppercase tracking-wide text-ios-gray">{label}</p>
      <p className={`tabular mt-0.5 truncate text-[15px] font-semibold ${color}`}>{value}</p>
    </div>
  );
}

/** Importe real de un fijo de importe variable para un mes concreto (p. ej. la factura de la luz) */
function ActualAmountSheet({
  recurring,
  month,
  onClose,
}: {
  recurring: RecurringExpense | null;
  month: YearMonth;
  onClose: () => void;
}) {
  return recurring ? (
    <Sheet open title={recurring.name} onClose={onClose}>
      <ActualAmountBody key={recurring.id + ymKey(month)} recurring={recurring} month={month} onClose={onClose} />
    </Sheet>
  ) : null;
}

function ActualAmountBody({ recurring: r, month, onClose }: { recurring: RecurringExpense; month: YearMonth; onClose: () => void }) {
  const { updateRecurring } = useAppData();
  const key = ymKey(month);
  const current = r.actualAmounts?.[key];
  const [text, setText] = useState(current !== undefined ? amountToInput(current) : '');
  const amount = parseAmount(text);
  const monthName = `${MONTHS[month.month].toLowerCase()} de ${month.year}`;

  const save = (value: number | null) => {
    const actualAmounts = { ...(r.actualAmounts ?? {}) };
    if (value === null) delete actualAmounts[key];
    else actualAmounts[key] = value;
    updateRecurring({ ...r, actualAmounts });
    onClose();
  };

  return (
    <div className="space-y-4">
      <div className="card px-4 py-5 text-center">
        <p className="text-[13px] font-medium uppercase tracking-wide text-ios-gray">Importe real de {monthName}</p>
        <div className="mt-1 flex items-baseline justify-center gap-1">
          <input
            inputMode="decimal"
            autoFocus
            placeholder={amountToInput(baseAmountFor(r, month))}
            value={text}
            onChange={(e) => setText(sanitizeAmountInput(e.target.value))}
            className="input-amount tabular w-full min-w-0 bg-transparent text-center font-semibold outline-none placeholder:text-ios-gray2"
          />
          <span className="text-[30px] font-semibold text-ios-gray">€</span>
        </div>
        <p className="mt-1 text-[13px] text-ios-gray">Aproximado: {formatEUR(baseAmountFor(r, month))}</p>
      </div>
      <button onClick={() => amount && save(amount)} disabled={!amount} className="btn-primary">
        Guardar importe real
      </button>
      {current !== undefined && (
        <button onClick={() => save(null)} className="btn-danger">
          Volver a usar el aproximado
        </button>
      )}
    </div>
  );
}
