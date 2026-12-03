import { ArrowUpRight, CalendarClock, History, ShoppingBag } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import { useAppData } from '../hooks/useAppData';
import type { YearMonth } from '../types';
import { computeMonthSummary } from '../utils/budget';
import { addMonths, MONTHS } from '../utils/date';
import { formatEUR, percent } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';
import { MonthSelector } from './MonthSelector';
import { ScreenHeader } from './ScreenHeader';

interface Props {
  month: YearMonth;
  onMonthChange: (ym: YearMonth) => void;
  onAdd: () => void;
}

export function SummaryScreen({ month, onMonthChange, onAdd }: Props) {
  const { data } = useAppData();
  const s = useMemo(() => computeMonthSummary(data, month), [data, month]);

  const negative = s.available < 0;
  const barPct = Math.min(100, s.usedPct);
  const barColor = s.usedPct >= 100 ? '#FF3B30' : s.usedPct >= 80 ? '#FF9500' : '#34C759';

  return (
    <div className="space-y-4">
      <ScreenHeader title="Resumen" />
      <MonthSelector value={month} onChange={onMonthChange} />

      {/* Balance y presupuesto */}
      <section className="card overflow-hidden">
        <div className="px-5 pb-4 pt-5">
          <p className="text-[13px] font-medium uppercase tracking-wide text-ios-gray">Presupuesto disponible real</p>
          <p
            className={`tabular mt-1 text-[40px] font-bold leading-tight tracking-tight ${
              negative ? 'text-ios-red' : 'text-ios-label'
            }`}
          >
            {formatEUR(s.available)}
          </p>
          <p className="mt-0.5 text-[14px] text-ios-gray">
            {s.income + s.carryIn > 0
              ? negative
                ? `Te has pasado del presupuesto de ${MONTHS[month.month].toLowerCase()}`
                : `Te queda el ${percent(Math.max(0, 100 - s.usedPct))} de ${s.carryIn !== 0 ? 'tu dinero del mes' : 'tus ingresos'}`
              : 'Registra tus ingresos del mes para calcular el presupuesto'}
          </p>

          <div className="mt-4">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-ios-gray6">
              <div
                className="h-full rounded-full transition-[width] duration-500"
                style={{ width: `${barPct}%`, backgroundColor: barColor }}
              />
            </div>
            <div className="mt-1.5 flex justify-between text-[12px] text-ios-gray">
              <span>Gastado y comprometido: {percent(s.usedPct)}</span>
              <span className="tabular">{formatEUR(s.totalExpenses)}</span>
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
            value={formatEUR(s.income)}
            valueClass="text-ios-green"
          />
          <Row
            icon={<CalendarClock size={18} />}
            color="#FF9500"
            label="Gastos fijos comprometidos"
            sub={s.fixed > 0 ? `${formatEUR(s.fixedPaid)} pagado · ${formatEUR(s.fixedPending)} pendiente` : undefined}
            value={s.fixed > 0 ? `−${formatEUR(s.fixed)}` : formatEUR(0)}
          />
          <Row
            icon={<ShoppingBag size={18} />}
            color="#007AFF"
            label="Gastos variables"
            value={s.variable > 0 ? `−${formatEUR(s.variable)}` : formatEUR(0)}
          />
        </div>
      </section>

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
                  >
                    {s.byCategory.map((c) => (
                      <Cell key={c.category.id} fill={c.category.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[12px] font-medium uppercase tracking-wide text-ios-gray">Total gastos</span>
                <span className="tabular text-[22px] font-bold">{formatEUR(s.totalExpenses)}</span>
              </div>
            </div>

            <ul className="mt-4 space-y-3">
              {s.byCategory.map((c) => (
                <li key={c.category.id} className="flex items-center gap-3">
                  <CategoryIcon icon={c.category.icon} color={c.category.color} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[15px] font-medium">{c.category.name}</span>
                      <span className="tabular shrink-0 text-[15px] font-semibold">{formatEUR(c.amount)}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ios-gray6">
                        <div className="h-full rounded-full" style={{ width: `${c.pct}%`, backgroundColor: c.category.color }} />
                      </div>
                      <span className="tabular w-14 shrink-0 whitespace-nowrap text-right text-[12px] text-ios-gray">{percent(c.pct)}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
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

