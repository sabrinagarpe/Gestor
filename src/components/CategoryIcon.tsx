import type { Category } from '../types';
import { hexToRgba } from '../utils/format';
import { getIcon } from '../utils/icons';

interface CategoryIconProps {
  icon: string;
  color: string;
  size?: number;
  /** solid: fondo de color e icono blanco · soft: fondo translúcido e icono de color */
  variant?: 'solid' | 'soft';
}

export function CategoryIcon({ icon, color, size = 36, variant = 'solid' }: CategoryIconProps) {
  const Icon = getIcon(icon);
  const solid = variant === 'solid';
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full"
      style={{
        width: size,
        height: size,
        backgroundColor: solid ? color : hexToRgba(color, 0.14),
        color: solid ? '#fff' : color,
      }}
    >
      <Icon size={Math.round(size * 0.5)} strokeWidth={2.2} />
    </span>
  );
}

export function CategoryBadge({ category }: { category: Category | undefined }) {
  if (!category) return <span className="text-[13px] text-ios-gray">Sin categoría</span>;
  const Icon = getIcon(category.icon);
  return (
    <span
      className="inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-medium"
      style={{ backgroundColor: hexToRgba(category.color, 0.14), color: category.color }}
    >
      <Icon size={12} strokeWidth={2.4} />
      <span className="truncate">{category.name}</span>
    </span>
  );
}
