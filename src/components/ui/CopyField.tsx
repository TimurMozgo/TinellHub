import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { copyText, haptic } from '@/lib/telegram';
import { toast } from '@/store/toastStore';

export const CopyField = ({ label, value, mono }: { label: string; value: string; mono?: boolean }) => {
  const [copied, setCopied] = useState(false);
  const onCopy = async () => {
    const ok = await copyText(value);
    if (ok) {
      haptic('success');
      setCopied(true);
      toast.success('Скопировано', value);
      setTimeout(() => setCopied(false), 1600);
    } else {
      toast.error('Не удалось скопировать', 'Выделите текст и скопируйте вручную');
    }
  };
  return (
    <div>
      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</span>
      <button
        onClick={onCopy}
        className={cn(
          'flex w-full items-center gap-2 rounded-xl border bg-bg px-3 py-2.5 text-left transition-colors',
          copied ? 'border-profit/50' : 'border-line hover:border-cyan/40',
        )}
      >
        <span className={cn('min-w-0 flex-1 truncate text-[13px]', mono ? 'font-num font-bold tracking-wide text-cyan' : 'text-white/90')}>
          {value}
        </span>
        <span className={cn('flex items-center gap-1 text-xs font-bold', copied ? 'text-profit' : 'text-cyan')}>
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? 'Готово' : 'Копировать'}
        </span>
      </button>
    </div>
  );
};
