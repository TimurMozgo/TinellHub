import { cn } from '@/lib/cn';

interface Props<T extends string> {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  className?: string;
}

export const Segmented = <T extends string>({ value, onChange, options, className }: Props<T>) => {
  const idx = options.findIndex((o) => o.value === value);
  return (
    <div className={cn('relative flex rounded-2xl border border-line bg-bg p-1', className)}>
      <div
        className="absolute bottom-1 left-1 top-1 rounded-xl bg-cyan/15 ring-1 ring-cyan/40 transition-transform duration-300 ease-[cubic-bezier(.3,1.2,.4,1)]"
        style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${idx * 100}%)` }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'relative z-10 flex-1 py-2 text-[13px] font-bold transition-colors',
            o.value === value ? 'text-cyan' : 'text-muted hover:text-white',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
};
