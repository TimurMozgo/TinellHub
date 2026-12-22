import { CheckCheck, LogOut, Search, Store, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Logo } from '@/components/ui/Logo';
import { BusinessBookingCard } from '@/components/bookings/BusinessBookingCard';
import { ProofViewer } from '@/components/bookings/ProofViewer';
import { EmptyState } from '@/components/ui/EmptyState';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { cn } from '@/lib/cn';
import { useBookingActions } from '@/lib/useBookingActions';
import { usePolled } from '@/lib/useBookingsPoll';
import { api } from '@/services/api';
import { filterPartnerTab, matchesBookingQuery, type PartnerTab } from '@/services/bookings';
import { useAuthStore } from '@/store/authStore';

const TABS: { value: PartnerTab; label: string }[] = [
  { value: 'waiting', label: 'Ожидают оплаты' },
  { value: 'in_work', label: 'В работе' },
  { value: 'today', label: 'Сегодня' },
  { value: 'done', label: 'Завершены' },
];

/** Кабинет партнёра: только заявки его бизнеса. Чужой бизнес не отдаст и сервисный слой */
export const PartnerPage = () => {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const offerId = user?.businessId ?? '';
  const [tab, setTab] = useState<PartnerTab>('waiting');
  const [query, setQuery] = useState('');
  const [proof, setProof] = useState<string | null>(null);

  const { value: all, refresh } = usePolled(() => api.bookings.forPartner(offerId), [offerId]);
  const { busy, act } = useBookingActions(refresh);

  const searching = query.trim().length > 0;
  const list = useMemo(() => {
    if (!all) return [];
    if (searching) {
      return all.filter((b) => matchesBookingQuery(b, query)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return filterPartnerTab(all, tab);
  }, [all, tab, query, searching]);

  const counts = useMemo(
    () => Object.fromEntries(TABS.map((t) => [t.value, all ? filterPartnerTab(all, t.value).length : 0])) as Record<PartnerTab, number>,
    [all],
  );

  return (
    <div className="mx-auto min-h-screen max-w-[430px] px-4 pb-10 pt-[max(16px,env(safe-area-inset-top))]">
      <Logo className="mb-3" />
      <header className="mb-4 flex items-center gap-3 pt-2">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-line bg-card text-cyan">
          <Store className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[22px] font-extrabold leading-tight tracking-tight">{user?.name}</h1>
          <p className="truncate text-sm text-muted">Кабинет партнёра</p>
        </div>
        <button
          onClick={async () => {
            await logout();
            navigate('/partner/login', { replace: true });
          }}
          className="flex h-10 w-10 items-center justify-center rounded-2xl border border-line bg-card text-muted hover:text-white"
          aria-label="Выйти"
        >
          <LogOut className="h-5 w-5" />
        </button>
      </header>

      <div className="mb-3 flex h-12 items-center gap-3 rounded-2xl border border-line bg-card px-4 focus-within:border-cyan/60">
        <Search className="h-5 w-5 text-muted" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Найти заявку: номер, имя или телефон"
          className="h-full w-full bg-transparent text-[15px] text-white outline-none placeholder:text-muted/60"
        />
        {searching && (
          <button onClick={() => setQuery('')} className="text-muted hover:text-white" aria-label="Очистить">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {!searching && (
        <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
          {TABS.map((t) => (
            <button
              key={t.value}
              onClick={() => setTab(t.value)}
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-bold transition-colors',
                tab === t.value ? 'border-cyan/50 bg-cyan/15 text-cyan' : 'border-line bg-card text-muted hover:text-white',
              )}
            >
              {t.label}
              <span className={cn('rounded-full px-1.5 font-num text-[11px]', tab === t.value ? 'bg-cyan/20' : 'bg-white/5')}>{counts[t.value]}</span>
            </button>
          ))}
        </div>
      )}
      {searching && <p className="mb-3 text-sm text-muted">Найдено: {list.length}</p>}

      {!all ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <CardSkeleton key={i} lines={4} />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          icon={<CheckCheck className="h-9 w-9" />}
          title={searching ? 'Ничего не нашлось' : 'Здесь пока пусто'}
          text={searching ? 'Проверьте номер заявки, имя или последние цифры телефона' : 'Новые заявки появятся автоматически'}
        />
      ) : (
        <div className="space-y-3">
          {list.map((b) => (
            <BusinessBookingCard key={b.id} b={b} busy={busy === b.id} onAct={act} onProof={setProof} />
          ))}
        </div>
      )}

      <ProofViewer src={proof} onClose={() => setProof(null)} />
    </div>
  );
};
