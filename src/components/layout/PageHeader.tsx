import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

export const PageHeader = ({ title, subtitle, action, back }: { title: string; subtitle?: string; action?: ReactNode; back?: boolean }) => {
  const navigate = useNavigate();
  return (
    <header className="mb-5 flex items-center gap-3 pt-2">
      {back && (
        <button onClick={() => navigate(-1)} className="flex h-10 w-10 items-center justify-center rounded-2xl border border-line bg-card text-muted hover:text-white" aria-label="Назад">
          <ChevronLeft className="h-5 w-5" />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[26px] font-extrabold leading-tight tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 truncate text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
};
