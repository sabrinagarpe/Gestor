import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { YearMonth } from '../types';
import { addMonths, currentYearMonth, MONTHS, sameYearMonth } from '../utils/date';

interface Props {
  value: YearMonth;
  onChange: (ym: YearMonth) => void;
}

export function MonthSelector({ value, onChange }: Props) {
  const isCurrent = sameYearMonth(value, currentYearMonth());
  return (
    <div className="card flex items-center justify-between px-1 py-1">
      <button
        onClick={() => onChange(addMonths(value, -1))}
        className="flex h-11 w-11 items-center justify-center rounded-xl text-ios-blue active:bg-ios-gray6"
        aria-label="Mes anterior"
      >
        <ChevronLeft size={24} />
      </button>
      <button
        onClick={() => onChange(currentYearMonth())}
        className="flex flex-col items-center px-3 py-1"
        aria-label="Ir al mes actual"
      >
        <span className="text-[17px] font-semibold">
          {MONTHS[value.month]} {value.year}
        </span>
        {!isCurrent && <span className="text-[12px] text-ios-blue">Volver a hoy</span>}
      </button>
      <button
        onClick={() => onChange(addMonths(value, 1))}
        className="flex h-11 w-11 items-center justify-center rounded-xl text-ios-blue active:bg-ios-gray6"
        aria-label="Mes siguiente"
      >
        <ChevronRight size={24} />
      </button>
    </div>
  );
}
