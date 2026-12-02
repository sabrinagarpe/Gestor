import type { Category } from '../types';
import { CategoryIcon } from './CategoryIcon';

interface Props {
  categories: Category[];
  value: string | null;
  onChange: (id: string) => void;
}

export function CategoryPicker({ categories, value, onChange }: Props) {
  return (
    <div className="grid grid-cols-4 gap-x-1 gap-y-3">
      {categories.map((c) => {
        const selected = c.id === value;
        return (
          <button
            key={c.id}
            type="button"
            onClick={() => onChange(c.id)}
            className="flex min-w-0 flex-col items-center gap-1.5 rounded-xl py-1 active:opacity-70"
            aria-pressed={selected}
          >
            <span
              className="rounded-full p-[3px] transition"
              style={{ boxShadow: selected ? `0 0 0 2.5px ${c.color}` : 'none' }}
            >
              <CategoryIcon icon={c.icon} color={c.color} size={46} variant={selected ? 'solid' : 'soft'} />
            </span>
            <span
              className={`w-full truncate px-0.5 text-center text-[11px] leading-tight ${
                selected ? 'font-semibold text-ios-label' : 'text-ios-gray'
              }`}
            >
              {c.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
