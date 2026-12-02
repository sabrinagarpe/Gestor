import { Trash2 } from 'lucide-react';
import { useRef, useState, type ReactNode, type TouchEvent } from 'react';

const ACTION_WIDTH = 88;

interface Props {
  children: ReactNode;
  onTap: () => void;
  onDelete: () => void;
}

/** Fila deslizable: desliza a la izquierda para "Eliminar", toca para editar. */
export function SwipeRow({ children, onTap, onDelete }: Props) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const offsetRef = useRef(0);
  const start = useRef<{ x: number; y: number; base: number } | null>(null);
  const axis = useRef<'h' | 'v' | null>(null);
  const swallowClick = useRef(false);

  const setX = (x: number) => {
    offsetRef.current = x;
    setOffset(x);
  };

  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    start.current = { x: t.clientX, y: t.clientY, base: offsetRef.current };
    axis.current = null;
  };

  const onTouchMove = (e: TouchEvent) => {
    if (!start.current) return;
    const t = e.touches[0];
    const dx = t.clientX - start.current.x;
    const dy = t.clientY - start.current.y;
    if (!axis.current && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      axis.current = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
      if (axis.current === 'h') setDragging(true);
    }
    if (axis.current === 'h') {
      swallowClick.current = true;
      setX(Math.max(-ACTION_WIDTH - 20, Math.min(0, start.current.base + dx)));
    }
  };

  const onTouchEnd = () => {
    if (axis.current === 'h') setX(offsetRef.current < -ACTION_WIDTH / 2 ? -ACTION_WIDTH : 0);
    setDragging(false);
    start.current = null;
    axis.current = null;
  };

  const handleClick = () => {
    if (swallowClick.current) {
      swallowClick.current = false;
      return;
    }
    if (offsetRef.current !== 0) {
      setX(0);
      return;
    }
    onTap();
  };

  return (
    <div className="relative overflow-hidden">
      <button
        onClick={() => {
          setX(0);
          onDelete();
        }}
        className="absolute inset-y-0 right-0 flex flex-col items-center justify-center gap-0.5 bg-ios-red text-[13px] font-medium text-white"
        style={{ width: ACTION_WIDTH }}
        tabIndex={offset === 0 ? -1 : 0}
        aria-label="Eliminar"
      >
        <Trash2 size={20} />
        Eliminar
      </button>
      <div
        role="button"
        tabIndex={0}
        onClick={handleClick}
        onKeyDown={(e) => e.key === 'Enter' && onTap()}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        className="relative cursor-pointer bg-white active:bg-[#F7F7F9]"
        style={{
          transform: `translateX(${offset}px)`,
          transition: dragging ? 'none' : 'transform 0.25s cubic-bezier(0.32, 0.72, 0, 1)',
          touchAction: 'pan-y',
        }}
      >
        {children}
      </div>
    </div>
  );
}
