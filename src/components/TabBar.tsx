import { CalendarDays, List, PieChart as ChartPie, Plus, Settings, type LucideIcon } from 'lucide-react';
import type { TabId } from '../types';

interface Props {
  active: TabId;
  onChange: (tab: TabId) => void;
  onAdd: () => void;
}

const TABS: { id: TabId; label: string; icon: LucideIcon }[] = [
  { id: 'summary', label: 'Resumen', icon: ChartPie },
  { id: 'calendar', label: 'Fijos', icon: CalendarDays },
  { id: 'history', label: 'Historial', icon: List },
  { id: 'settings', label: 'Ajustes', icon: Settings },
];

export function TabBar({ active, onChange, onAdd }: Props) {
  const renderTab = (t: (typeof TABS)[number]) => {
    const Icon = t.icon;
    const isActive = t.id === active;
    return (
      <button
        key={t.id}
        onClick={() => onChange(t.id)}
        className={`flex h-full flex-col items-center justify-center gap-0.5 ${isActive ? 'text-ios-blue' : 'text-ios-gray'}`}
        aria-current={isActive ? 'page' : undefined}
      >
        <Icon size={25} strokeWidth={isActive ? 2.3 : 1.9} />
        <span className="text-[10.5px] font-medium">{t.label}</span>
      </button>
    );
  };

  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-black/[0.08] bg-white/85 backdrop-blur-xl">
      <div className="mx-auto grid h-[var(--tabbar-h)] max-w-lg grid-cols-5 items-center">
        {renderTab(TABS[0])}
        {renderTab(TABS[1])}
        <div className="flex justify-center">
          <button
            onClick={onAdd}
            aria-label="Añadir movimiento"
            className="-mt-7 flex h-[58px] w-[58px] items-center justify-center rounded-full bg-ios-blue text-white shadow-[0_6px_18px_rgba(0,122,255,0.45)] ring-4 ring-ios-bg transition active:scale-95"
          >
            <Plus size={30} strokeWidth={2.6} />
          </button>
        </div>
        {renderTab(TABS[2])}
        {renderTab(TABS[3])}
      </div>
    </nav>
  );
}
