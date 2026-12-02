import { Check, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAppData } from '../hooks/useAppData';
import type { Category } from '../types';
import { COLOR_PALETTE, getIcon, ICON_NAMES } from '../utils/icons';
import { CategoryBadge, CategoryIcon } from './CategoryIcon';
import { Sheet } from './Sheet';

interface Props {
  open: boolean;
  onClose: () => void;
  editing?: Category | null;
}

export function CategoryForm({ open, onClose, editing }: Props) {
  return open ? (
    <Sheet open title={editing ? 'Editar categoría' : 'Nueva categoría'} onClose={onClose}>
      <Body key={editing?.id ?? 'new'} onClose={onClose} editing={editing ?? null} />
    </Sheet>
  ) : null;
}

function Body({ onClose, editing }: { onClose: () => void; editing: Category | null }) {
  const { data, addCategory, updateCategory, deleteCategory } = useAppData();
  const [name, setName] = useState(editing?.name ?? '');
  const [icon, setIcon] = useState(editing?.icon ?? 'tag');
  const [color, setColor] = useState(editing?.color ?? COLOR_PALETTE[1]);
  const [error, setError] = useState('');

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) return setError('Escribe un nombre.');
    const duplicate = data.categories.some(
      (c) => c.id !== editing?.id && c.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) return setError('Ya existe una categoría con ese nombre.');
    if (editing) updateCategory({ ...editing, name: trimmed, icon, color });
    else addCategory({ name: trimmed, icon, color });
    onClose();
  };

  const usage = editing
    ? data.transactions.filter((t) => t.categoryId === editing.id).length +
      data.recurring.filter((r) => r.categoryId === editing.id).length
    : 0;

  const remove = () => {
    if (!editing) return;
    if (data.categories.length <= 1) return setError('Debe existir al menos una categoría.');
    const msg =
      usage > 0
        ? `"${editing.name}" se usa en ${usage} movimiento(s) o gasto(s) fijo(s), que pasarán a "Otros". ¿Eliminarla?`
        : `¿Eliminar la categoría "${editing.name}"?`;
    if (window.confirm(msg)) {
      deleteCategory(editing.id);
      onClose();
    }
  };

  const isCustomColor = !COLOR_PALETTE.includes(color.toUpperCase());

  return (
    <div className="space-y-4">
      {/* Vista previa */}
      <div className="card flex flex-col items-center gap-2 py-5">
        <CategoryIcon icon={icon} color={color} size={64} />
        <CategoryBadge category={{ id: 'preview', name: name.trim() || 'Nombre', icon, color }} />
      </div>

      <div className="card overflow-hidden">
        <input
          placeholder="Nombre de la categoría"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
          maxLength={30}
          className="h-[52px] w-full bg-transparent px-4 outline-none placeholder:text-ios-gray2"
        />
      </div>

      <div className="card p-4">
        <p className="mb-3 text-[13px] font-medium uppercase tracking-wide text-ios-gray">Color</p>
        <div className="grid grid-cols-8 gap-2.5">
          {COLOR_PALETTE.map((c) => {
            const selected = c.toUpperCase() === color.toUpperCase();
            return (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={`Color ${c}`}
                className="flex aspect-square items-center justify-center rounded-full text-white"
                style={{ backgroundColor: c, boxShadow: selected ? `0 0 0 3px #fff, 0 0 0 5px ${c}` : 'none' }}
              >
                {selected && <Check size={16} strokeWidth={3} />}
              </button>
            );
          })}
        </div>
        <label className="mt-4 flex items-center justify-between rounded-xl bg-ios-gray6 px-3 py-2">
          <span className="text-[15px]">Color personalizado</span>
          <span className="flex items-center gap-2">
            {isCustomColor && <span className="text-[13px] uppercase text-ios-gray">{color}</span>}
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value.toUpperCase())}
              className="h-9 w-12 cursor-pointer rounded-lg border-0 bg-transparent p-0"
            />
          </span>
        </label>
      </div>

      <div className="card p-4">
        <p className="mb-3 text-[13px] font-medium uppercase tracking-wide text-ios-gray">Icono</p>
        <div className="grid grid-cols-6 gap-2">
          {ICON_NAMES.map((n) => {
            const Icon = getIcon(n);
            const selected = n === icon;
            return (
              <button
                key={n}
                type="button"
                onClick={() => setIcon(n)}
                aria-label={n}
                aria-pressed={selected}
                className="flex aspect-square items-center justify-center rounded-xl transition"
                style={{
                  backgroundColor: selected ? color : '#F2F2F7',
                  color: selected ? '#fff' : '#3A3A3C',
                }}
              >
                <Icon size={22} />
              </button>
            );
          })}
        </div>
      </div>

      {error && <p className="text-center text-[15px] text-ios-red">{error}</p>}

      <button onClick={save} className="btn-primary">
        {editing ? 'Guardar cambios' : 'Crear categoría'}
      </button>
      {editing && (
        <button onClick={remove} className="btn-danger">
          <Trash2 size={19} /> Eliminar categoría
        </button>
      )}
    </div>
  );
}
