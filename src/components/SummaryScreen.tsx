import { ArrowUpRight, CalendarClock, History, Scale, ShoppingBag } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import { useAppData } from '../hooks/useAppData';
import type { YearMonth } from '../types';
import { computeMonthSummary } from '../utils/budget';
import { addMonths, currentYearMonth, MONTHS, sameYearMonth, ymKey } from '../utils/date';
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
}

export function SummaryScreen({ month, onMonthChange, onAdd }: Props) {
  const { accountData: data } = useAppData();
  const s = useMemo(() => computeMonthSummary(data, month), [data, month]);
  const [adjustOpen, setAdjustOpen] = useState(false);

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

