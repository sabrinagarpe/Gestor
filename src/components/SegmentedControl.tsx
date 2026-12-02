interface Option<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

export function SegmentedControl<T extends string>({ options, value, onChange, className = '' }: Props<T>) {
  return (
    <div className={`flex rounded-xl bg-[#E3E3E8] p-0.5 ${className}`} role="tablist">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={`h-9 flex-1 rounded-[10px] text-[15px] font-medium transition ${
              active ? 'bg-white text-ios-label shadow-[0_1px_3px_rgba(0,0,0,0.12)]' : 'text-ios-label/70'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
