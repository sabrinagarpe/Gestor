import type { AppData, Category } from '../types';

export const OTHER_CATEGORY_ID = 'otros';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'vivienda', name: 'Vivienda/Hipoteca', icon: 'home', color: '#5856D6' },
  { id: 'facturas', name: 'Facturas/Suministros', icon: 'zap', color: '#FF9500' },
  { id: 'supermercado', name: 'Supermercado', icon: 'cart', color: '#34C759' },
  { id: 'ocio', name: 'Ocio/Restaurantes', icon: 'utensils', color: '#FF2D55' },
  { id: 'transporte', name: 'Transporte/Coche', icon: 'car', color: '#007AFF' },
  { id: 'compras', name: 'Compras', icon: 'bag', color: '#AF52DE' },
  { id: 'salud', name: 'Salud', icon: 'health', color: '#FF3B30' },
  { id: OTHER_CATEGORY_ID, name: 'Otros', icon: 'tag', color: '#8E8E93' },
];

export function createDefaultData(): AppData {
  return {
    version: 1,
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    transactions: [],
    recurring: [],
  };
}
