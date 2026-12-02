import type { ReactNode } from 'react';

export function ScreenHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <header className="flex items-end justify-between px-1 pb-3 pt-4">
      <h1 className="text-[34px] font-bold leading-tight tracking-tight">{title}</h1>
      {right}
    </header>
  );
}
