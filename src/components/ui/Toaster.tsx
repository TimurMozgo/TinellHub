import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useToastStore } from '@/store/toastStore';

const icons = {
  success: <CheckCircle2 className="h-5 w-5 text-profit" />,
  error: <XCircle className="h-5 w-5 text-danger" />,
  info: <Info className="h-5 w-5 text-cyan" />,
};

export const Toaster = () => {
  const { toasts, dismiss } = useToastStore();
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] mx-auto flex max-w-[430px] flex-col gap-2 px-4 pt-[max(12px,env(safe-area-inset-top))]">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={cn(
            'pointer-events-auto flex animate-toastIn items-start gap-3 rounded-2xl border bg-card/95 p-3.5 shadow-2xl backdrop-blur-xl',
            t.kind === 'success' && 'border-profit/30',
            t.kind === 'error' && 'border-danger/30',
            t.kind === 'info' && 'border-line',
          )}
        >
          <span className="mt-0.5">{icons[t.kind]}</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-white">{t.title}</p>
            {t.description && <p className="mt-0.5 truncate text-xs text-muted">{t.description}</p>}
          </div>
          {t.action && (
            <button
              onClick={() => {
                t.action?.onClick();
                dismiss(t.id);
              }}
              className="rounded-lg bg-cyan/10 px-2.5 py-1 text-xs font-bold text-cyan"
            >
              {t.action.label}
            </button>
          )}
          <button onClick={() => dismiss(t.id)} className="text-muted hover:text-white" aria-label="Закрыть">
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
};
