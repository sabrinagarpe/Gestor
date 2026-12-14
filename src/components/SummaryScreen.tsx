import { ArrowUpRight, CalendarClock, ChevronDown, History, Scale, ShoppingBag } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import { useAppData } from '../hooks/useAppData';
import type { Transaction, YearMonth } from '../types';
import { categoryItems, computeMonthSummary, type CategorySlice } from '../utils/budget';
import { addMonths, currentYearMonth, MONTHS, MONTHS_SHORT, parseISODate, sameYearMonth, ymKey } from '../utils/date';
import { formatEUR, percent } from '../utils/format';
import { AccountSwitcher } from './AccountSwitcher';
import { AdjustBalanceSheet } from './AdjustBalanceSheet';
import { CategoryIcon } from './CategoryIcon';
import { MonthSelector } from './MonthSelector';
import { ScreenHeader } from './ScreenHeader';

interface Props {
  month: YearMonth;
  onMonthChange: (ym: YearMonth) => void;
  onAdd: () => void;
  /** Abrir un gasto suelto para editarlo (desde el detalle de una categoría) */
  onEdit: (t: Transaction) => void;
}

export function SummaryScreen({ month, onMonthChange, onAdd, onEdit }: Props) {
  const { accountData: data } = useAppData();
  const s = useMemo(() => computeMonthSummary(data, month), [data, month]);
  const [adjustOpen, setAdjustOpen] = useState(false);
  // Categoría desplegada en «¿En qué se va el dinero?» (si deja de existir en el mes, se ignora)
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const selected = s.byCategory.find((c) => c.category.id === openCategory) ?? null;
  const toggleCategory = (id: string) => setOpenCategory((cur) => (cur === id ? null : id));

  const current = currentYearMonth();
  const isCurrent = sameYearMonth(month, current);
  const isPast = ymKey(month) < ymKey(current);
  const monthName = MONTHS[month.month].toLowerCase();

  const negative = s.available < 0;
  const barColor = s.usedPct >= 100 ? '#FF3B30' : s.usedPct >= 80 ? '#FF9500' : '#34C759';
  // En el mes actual la barra distingue lo ya gastado (sólido) de lo que falta por pasar (claro)
  const solidPct = Math.min(100, isCurrent ? s.spentPct : s.usedPct);
  const pendingPct = isCurrent ? Math.max(0, Math.min(100, s.usedPct) - solidPct) : 0;

  const pendingParts = [
    s.fixedPending > 0 && `−${formatEUR(s.fixedPending)} de fijos`,
    s.pendingVariable > 0 && `−${formatEUR(s.pendingVariable)} de otros gastos`,
    s.pendingIncome > 0 && `+${formatEUR(s.pendingIncome)} de ingresos`,
  ].filter(Boolean) as string[];

  const hasMoney = s.income + s.carryIn > 0;
  const summaryLine = !hasMoney
    ? 'Registra tus ingresos del mes para calcular el presupuesto'
    : negative
      ? isPast
        ? `Te pasaste del presupuesto de ${monthName}`
        : `Al final de ${monthName} te pasarás del presupuesto`
      : `${isPast ? 'Te sobró' : 'Te quedará'} el ${percent(Math.max(0, 100 - s.usedPct))} de ${
          s.carryIn !== 0 ? 'tu dinero del mes' : 'tus ingresos'
        }`;

  return (
    <div className="space-y-4">
      <ScreenHeader title="Cuentas" />
      <AccountSwitcher variant="card" />
      <MonthSelector value={month} onChange={onMonthChange} />

      {/* Balance y presupuesto */}
      <section className="card overflow-hidden">
        <div className="px-5 pb-4 pt-5">
          {isCurrent ? (
            <>
              <p className="text-[13px] font-medium uppercase tracking-wide text-ios-gray">Saldo actual</p>
              <p
                className={`tabular mt-1 text-[40px] font-bold leading-tight tracking-tight ${
                  s.currentBalance < 0 ? 'text-ios-red' : 'text-ios-label'
                }`}
              >
                {formatEUR(s.currentBalance)}
              </p>
              <p className="mt-0.5 text-[14px] text-ios-gray">
                Con lo cobrado y pagado hasta hoy ·{' '}
                <button onClick={() => setAdjustOpen(true)} className="font-medium text-ios-blue">
                  Ajustar saldo
                </button>
              </p>

              <div className="mt-4 rounded-xl bg-ios-gray6 px-4 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[15px] font-medium">Previsto a fin de mes</span>
                  <span className={`tabular text-[20px] font-bold ${negative ? 'text-ios-red' : 'text-ios-label'}`}>
                    {formatEUR(s.available)}
                  </span>
                </div>
                <p className="mt-0.5 text-[13px] leading-snug text-ios-gray">
                  {pendingParts.length ? `Falta por pasar: ${pendingParts.join(' · ')}` : 'No queda nada pendiente este mes'}
                </p>
              </div>
            </>
          ) : (
            <>
              <p className="text-[13px] font-medium uppercase tracking-wide text-ios-gray">
                {isPast ? 'Saldo final del mes' : 'Previsto para el mes'}
              </p>
              <p
                className={`tabular mt-1 text-[40px] font-bold leading-tight tracking-tight ${
                  negative ? 'text-ios-red' : 'text-ios-label'
                }`}
              >
                {formatEUR(s.available)}
              </p>
            </>
          )}
          <p className={`text-[14px] text-ios-gray ${isCurrent ? 'mt-3' : 'mt-0.5'}`}>{summaryLine}</p>

          <div className="mt-3">
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-ios-gray6">
              <div className="h-full transition-[width] duration-500" style={{ width: `${solidPct}%`, backgroundColor: barColor }} />
              {pendingPct > 0 && (
                <div
                  className="h-full transition-[width] duration-500"
                  style={{ width: `${pendingPct}%`, backgroundColor: barColor, opacity: 0.35 }}
                />
              )}
            </div>
            <div className="mt-1.5 flex justify-between gap-2 text-[12px] text-ios-gray">
              <span>
                {isCurrent
                  ? `Gastado ${percent(s.spentPct)} · comprometido ${percent(s.usedPct)}`
                  : `Gastado y comprometido: ${percent(s.usedPct)}`}
              </span>
              <span className="tabular shrink-0">{formatEUR(s.totalExpenses)}</span>
            </div>
          </div>
        </div>

        <div className="divide-y divide-ios-gray5 border-t border-ios-gray5">
          {s.carryIn !== 0 && (
            <Row
              icon={<History size={18} />}
              color={s.carryIn > 0 ? '#5856D6' : '#FF3B30'}
              label="Saldo del mes anterior"
              sub={
                s.carryIn > 0
                  ? `Lo que te sobró en ${MONTHS[addMonths(month, -1).month].toLowerCase()}`
                  : `Lo que te faltó en ${MONTHS[addMonths(month, -1).month].toLowerCase()}`
              }
              value={formatEUR(s.carryIn, true).replace('-', '−')}
              valueClass={s.carryIn > 0 ? 'text-[#5856D6]' : 'text-ios-red'}
            />
          )}
          <Row
            icon={<ArrowUpRight size={18} />}
            color="#34C759"
            label="Ingresos / Nóminas"
            sub={
              s.fixedIncome > 0
                ? `${formatEUR(s.fixedIncomeReceived)} fijo cobrado · ${formatEUR(s.fixedIncome - s.fixedIncomeReceived)} pendiente`
                : undefined
            }
            value={formatEUR(s.income)}
            valueClass="text-ios-green"
          />
          <Row
            icon={<CalendarClock size={18} />}
            color="#FF9500"
            label="Gastos fijos comprometidos"
            sub={
              s.fixed > 0
                ? `${formatEUR(s.fixedPaid)} pagado · ${formatEUR(s.fixedPending)} pendiente${
                    s.fixedEstimated > 0 ? ` · ≈ ${formatEUR(s.fixedEstimated)} aprox.` : ''
                  }`
                : undefined
            }
            value={s.fixed > 0 ? `${s.fixedEstimated > 0 ? '≈ ' : ''}−${formatEUR(s.fixed)}` : formatEUR(0)}
          />
          <Row
            icon={<ShoppingBag size={18} />}
            color="#007AFF"
            label="Gastos variables"
            value={s.variable > 0 ? `−${formatEUR(s.variable)}` : formatEUR(0)}
          />
          {s.adjustments !== 0 && (
            <Row
              icon={<Scale size={18} />}
              color="#8E8E93"
              label="Ajustes de saldo"
              sub="Para cuadrar con el banco"
              value={formatEUR(s.adjustments, true).replace('-', '−')}
            />
          )}
        </div>
      </section>
      <AdjustBalanceSheet open={adjustOpen} onClose={() => setAdjustOpen(false)} currentBalance={s.currentBalance} />

      {/* Distribución */}
      <section className="card p-5">
        <h2 className="text-[17px] font-semibold">¿En qué se va el dinero?</h2>
        {s.byCategory.length === 0 ? (
          <div className="flex flex-col items-center py-8 text-center">
            <p className="text-[15px] text-ios-gray">Aún no hay gastos este mes.</p>
            <button onClick={onAdd} className="mt-3 h-11 rounded-full bg-ios-blue/10 px-5 font-semibold text-ios-blue">
              Añadir un gasto
            </button>
          </div>
        ) : (
          <>
            <div className="relative mx-auto mt-2 h-[230px] w-full max-w-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={s.byCategory.map((c) => ({ name: c.category.name, value: c.amount, color: c.category.color }))}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="68%"
                    outerRadius="100%"
                    paddingAngle={s.byCategory.length > 1 ? 2 : 0}
                    cornerRadius={4}
                    stroke="none"
                    startAngle={90}
                    endAngle={-270}
                    isAnimationActive
                    onClick={(_, index) => {
                      const c = s.byCategory[index];
                      if (c) toggleCategory(c.category.id);
                    }}
                  >
                    {s.byCategory.map((c) => (
                      <Cell
                        key={c.category.id}
                        fill={c.category.color}
                        fillOpacity={selected && selected.category.id !== c.category.id ? 0.3 : 1}
                        style={{ cursor: 'pointer', outline: 'none' }}
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="max-w-[150px] truncate text-[12px] font-medium uppercase tracking-wide text-ios-gray">
                  {selected ? selected.category.name : 'Total gastos'}
                </span>
                <span className="tabular text-[22px] font-bold">{formatEUR(selected ? selected.amount : s.totalExpenses)}</span>
                {selected && <span className="text-[12px] text-ios-gray">{percent(selected.pct)} del total</span>}
              </div>
            </div>

            <p className="mt-3 text-center text-[12px] text-ios-gray">Toca una categoría para ver sus gastos</p>
            <ul className="mt-3 space-y-1">
              {s.byCategory.map((c) => (
                <CategoryRow
                  key={c.category.id}
                  slice={c}
                  open={selected?.category.id === c.category.id}
                  onToggle={() => toggleCategory(c.category.id)}
                  items={selected?.category.id === c.category.id ? categoryItems(data, month, c.category.id) : []}
                  onEdit={onEdit}
                />
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}

function CategoryRow({
  slice: c,
  open,
  onToggle,
  items,
  onEdit,
}: {
  slice: CategorySlice;
  open: boolean;
  onToggle: () => void;
  items: ReturnType<typeof categoryItems>;
  onEdit: (t: Transaction) => void;
}) {
  return (
    <li className={`-mx-2 rounded-xl px-2 transition-colors ${open ? 'bg-ios-gray6 pb-2' : ''}`}>
      <button
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 py-2 text-left active:opacity-70"
      >
        <CategoryIcon icon={c.category.icon} color={c.category.color} size={36} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[15px] font-medium">{c.category.name}</span>
            <span className="tabular shrink-0 text-[15px] font-semibold">{formatEUR(c.amount)}</span>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ios-gray5/70">
              <div className="h-full rounded-full" style={{ width: `${c.pct}%`, backgroundColor: c.category.color }} />
            </div>
            <span className="tabular w-14 shrink-0 whitespace-nowrap text-right text-[12px] text-ios-gray">{percent(c.pct)}</span>
          </div>
        </div>
        <ChevronDown
          size={18}
          className={`shrink-0 text-ios-gray2 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <ul className="animate-fade-in divide-y divide-ios-gray5 overflow-hidden rounded-xl bg-white">
          {items.map((it) => {
            const d = parseISODate(it.date);
            const content = (
              <>
                <span className="w-11 shrink-0 text-center leading-tight">
                  <span className="block text-[15px] font-semibold tabular">{d.getDate()}</span>
                  <span className="block text-[11px] text-ios-gray">{MONTHS_SHORT[d.getMonth()]}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px]">{it.label}</span>
                  <span className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {it.kind === 'fixed' && (
                      <span className="rounded-full bg-ios-orange/15 px-1.5 py-0.5 font-semibold text-[#C93400]">Fijo</span>
                    )}
                    {it.estimated && <span className="text-ios-gray">aproximado</span>}
                    {it.pending && <span className="text-ios-gray">pendiente</span>}
                  </span>
                </span>
                <span className={`tabular shrink-0 text-[15px] font-semibold ${it.estimated ? 'opacity-60' : ''}`}>
                  {it.estimated ? '≈ ' : ''}
                  {formatEUR(it.amount)}
                </span>
              </>
            );
            return (
              <li key={it.kind + it.id}>
                {it.tx ? (
                  <button onClick={() => onEdit(it.tx!)} className="flex w-full items-center gap-2 px-2 py-2.5 text-left active:bg-ios-gray6">
                    {content}
                  </button>
                ) : (
                  <div className="flex items-center gap-2 px-2 py-2.5">{content}</div>
                )}
              </li>
            );
          })}
          <li className="px-3 py-2 text-[12px] text-ios-gray">
            {items.length} {items.length === 1 ? 'gasto' : 'gastos'}
            {items.some((i) => i.kind === 'fixed') ? ' · los fijos se cambian en la pestaña Fijos' : ''}
          </li>
        </ul>
      )}
    </li>
  );
}

function Row({
  icon,
  color,
  label,
  sub,
  value,
  valueClass = 'text-ios-label',
}: {
  icon: ReactNode;
  color: string;
  label: string;
  sub?: string;
  value: string;
  valueClass?: string;
}) {
  return (
    <div className="flex items-center gap-3 px-5 py-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white" style={{ backgroundColor: color }}>
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px]">{label}</p>
        {sub && <p className="truncate text-[12px] text-ios-gray">{sub}</p>}
      </div>
      <span className={`tabular shrink-0 text-[16px] font-semibold ${valueClass}`}>{value}</span>
    </div>
  );
}

