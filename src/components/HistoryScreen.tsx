import { ArrowUpRight, Scale, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAppData } from '../hooks/useAppData';
import type { Transaction, YearMonth } from '../types';
import { formatLongDay, isInMonth } from '../utils/date';
import { formatEUR, hexToRgba } from '../utils/format';
import { AccountSwitcher } from './AccountSwitcher';
import { CategoryIcon } from './CategoryIcon';
import { MonthSelector } from './MonthSelector';
import { ScreenHeader } from './ScreenHeader';
import { SegmentedControl } from './SegmentedControl';
import { SwipeRow } from './SwipeRow';

type TypeFilter = 'all' | 'expense' | 'income';

interface Props {
  month: YearMonth;
  onMonthChange: (ym: YearMonth) => void;
  onEdit: (t: Transaction) => void;
}

const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function HistoryScreen({ month, onMonthChange, onEdit }: Props) {
  const { accountData: data, getCategory, deleteTransaction } = useAppData();
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    return data.transactions
      .filter((t) => isInMonth(t.date, month))
      .filter((t) => typeFilter === 'all' || t.type === typeFilter)
      .filter((t) => !categoryFilter || t.categoryId === categoryFilter)
      .filter((t) => {
        if (!q) return true;
        const catName = getCategory(t.categoryId)?.name ?? '';
        return normalize(t.note).includes(q) || normalize(catName).includes(q);
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }, [data.transactions, month, typeFilter, categoryFilter, query, getCategory]);

  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const t of filtered) map.set(t.date, [...(map.get(t.date) ?? []), t]);
    return [...map.entries()];
  }, [filtered]);

  // Los ajustes de saldo no son ingresos ni gastos: no entran en los totales
  const totalIncome = filtered.filter((t) => t.type === 'income' && !t.adjustment).reduce((s, t) => s + t.amount, 0);
  const totalExpense = filtered.filter((t) => t.type === 'expense' && !t.adjustment).reduce((s, t) => s + t.amount, 0);

  const confirmDelete = (t: Transaction) => {
    if (window.confirm('¿Eliminar este movimiento? No se puede deshacer.')) deleteTransaction(t.id);
  };

  return (
    <div className="space-y-3">
      <ScreenHeader title="Historial" right={<AccountSwitcher variant="pill" />} />
      <MonthSelector value={month} onChange={onMonthChange} />

      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ios-gray" />
        <input
          type="search"
          placeholder="Buscar por concepto"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-11 w-full rounded-xl bg-[#E3E3E8] pl-10 pr-10 outline-none placeholder:text-ios-gray"
        />
        {query && (
          <button
            onClick={() => setQuery('')}
            className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-ios-gray"
            aria-label="Borrar búsqueda"
          >
            <X size={18} />
          </button>
        )}
      </div>

      <SegmentedControl<TypeFilter>
        options={[
          { value: 'all', label: 'Todos' },
          { value: 'expense', label: 'Gastos' },
          { value: 'income', label: 'Ingresos' },
        ]}
        value={typeFilter}
        onChange={(v) => {
          setTypeFilter(v);
          if (v === 'income') setCategoryFilter(null);
        }}
      />

      {typeFilter !== 'income' && (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          <Chip active={!categoryFilter} onClick={() => setCategoryFilter(null)} label="Todas" color="#1C1C1E" />
          {data.categories.map((c) => (
            <Chip
              key={c.id}
              active={categoryFilter === c.id}
              onClick={() => setCategoryFilter(categoryFilter === c.id ? null : c.id)}
              label={c.name}
              color={c.color}
            />
          ))}
        </div>
      )}

      <div className="flex justify-between px-1 text-[13px] text-ios-gray">
        <span>
          {filtered.length} movimiento{filtered.length === 1 ? '' : 's'}
        </span>
        <span className="tabular">
          <span className="text-[#248A3D]">+{formatEUR(totalIncome)}</span> ·{' '}
          <span className="text-ios-label">−{formatEUR(totalExpense)}</span>
        </span>
      </div>

      {groups.length === 0 ? (
        <div className="card px-6 py-10 text-center text-[15px] text-ios-gray">
          {data.transactions.some((t) => isInMonth(t.date, month))
            ? 'Ningún movimiento coincide con los filtros.'
            : 'No hay movimientos registrados este mes.'}
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map(([date, txs]) => (
            <section key={date}>
              <h3 className="px-1 pb-1.5 text-[13px] font-medium text-ios-gray">{formatLongDay(date)}</h3>
              <div className="card divide-y divide-ios-gray5 overflow-hidden">
                {txs.map((t) => {
                  const cat = getCategory(t.categoryId);
                  const isIncome = t.type === 'income';
                  if (t.adjustment) {
                    return (
                      <SwipeRow
                        key={t.id}
                        onTap={() => window.alert('Es un ajuste de saldo. Si no lo quieres, desliza a la izquierda para eliminarlo.')}
                        onDelete={() => confirmDelete(t)}
                      >
                        <div className="flex items-center gap-3 px-4 py-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ios-gray text-white">
                            <Scale size={20} strokeWidth={2.2} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[16px] font-medium">Ajuste de saldo</p>
                            <p className="truncate text-[13px] text-ios-gray">Para cuadrar con el banco</p>
                          </div>
                          <span className="tabular shrink-0 text-[16px] font-semibold text-ios-gray">
                            {isIncome ? '+' : '−'}
                            {formatEUR(t.amount)}
                          </span>
                        </div>
                      </SwipeRow>
                    );
                  }
                  return (
                    <SwipeRow key={t.id} onTap={() => onEdit(t)} onDelete={() => confirmDelete(t)}>
                      <div className="flex items-center gap-3 px-4 py-3">
                        {isIncome ? (
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ios-green text-white">
                            <ArrowUpRight size={20} strokeWidth={2.4} />
                          </span>
                        ) : (
                          <CategoryIcon icon={cat?.icon ?? 'tag'} color={cat?.color ?? '#AEAEB2'} size={40} />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[16px] font-medium">
                            {t.note || (isIncome ? 'Ingreso' : cat?.name ?? 'Gasto')}
                          </p>
                          <p className="truncate text-[13px] text-ios-gray">
                            {isIncome ? 'Ingreso / Nómina' : cat?.name ?? 'Sin categoría'}
                          </p>
                        </div>
                        <span
                          className={`tabular shrink-0 text-[16px] font-semibold ${isIncome ? 'text-[#248A3D]' : 'text-ios-label'}`}
                        >
                          {isIncome ? '+' : '−'}
                          {formatEUR(t.amount)}
                        </span>
                      </div>
                    </SwipeRow>
                  );
                })}
              </div>
            </section>
          ))}
          <p className="text-center text-[12px] text-ios-gray">Toca para editar · desliza a la izquierda para eliminar</p>
        </div>
      )}
    </div>
  );
}

function Chip({ active, onClick, label, color }: { active: boolean; onClick: () => void; label: string; color: string }) {
  return (
    <button
      onClick={onClick}
      className="h-9 shrink-0 whitespace-nowrap rounded-full px-3.5 text-[14px] font-medium transition"
      style={
        active
          ? { backgroundColor: color, color: '#fff' }
          : { backgroundColor: hexToRgba(color, 0.1), color: color === '#1C1C1E' ? '#1C1C1E' : color }
      }
    >
      {label}
    </button>
  );
}
