import { AlertTriangle, Search, Snowflake, Tag as TagIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { TagStatusBadge } from '@/components/ui/Badges';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Segmented } from '@/components/ui/Segmented';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { Toggle } from '@/components/ui/Toggle';
import { cn } from '@/lib/cn';
import { formatMoney, formatNumber } from '@/lib/format';
import { usePolled } from '@/lib/useBookingsPoll';
import { api, type TagRow } from '@/services/api';
import { TAG_STATUS_LABEL } from '@/services/tags';
import { toast } from '@/store/toastStore';
import type { TagStatus } from '@/types';

const FILTERS: { value: TagStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'Все' },
  { value: 'active', label: 'Активные' },
  { value: 'paused', label: 'На паузе' },
  { value: 'blocked', label: 'Заблокированные' },
];

/** Реестр личных меток: чья ссылка, сколько принесла, и отключение нарушителя без вреда для остальных */
export const TagsTab = () => {
  const { value: all, refresh } = usePolled(() => api.admin.tags(), []);
  const [filter, setFilter] = useState<TagStatus | 'all'>('all');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<TagRow | null>(null);
  const [sheet, setSheet] = useState(false);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (all ?? [])
      .filter((r) => filter === 'all' || r.tag.status === filter)
      .filter((r) => !q || [r.tag.code, r.userName, r.offerTitle].some((v) => v.toLowerCase().includes(q)));
  }, [all, filter, query]);

  if (!all) return <CardSkeleton lines={4} />;
  return (
    <div className="space-y-3">
      <div className="flex h-12 items-center gap-3 rounded-2xl border border-line bg-card px-4 focus-within:border-cyan/60">
        <Search className="h-5 w-5 text-muted" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Метка, промоутер или оффер"
          aria-label="Поиск метки"
          className="h-full w-full bg-transparent text-[15px] outline-none placeholder:text-muted/60"
        />
      </div>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            className={cn('shrink-0 rounded-full border px-3 py-1.5 text-[13px] font-bold', filter === f.value ? 'border-cyan/50 bg-cyan/15 text-cyan' : 'border-line bg-card text-muted')}
          >
            {f.label}
          </button>
        ))}
      </div>
      {!list.length && <EmptyState icon={<TagIcon className="h-9 w-9" />} title="Меток не нашлось" text="Метка появляется, когда промоутер сохраняет оффер" />}
      {list.map((r) => (
        <button
          key={r.tag.code}
          onClick={() => {
            setOpen(r);
            setSheet(true);
          }}
          className="block w-full text-left"
        >
          <Card className="transition-colors hover:border-cyan/40">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[15px] font-bold">{r.userName}</p>
                <p className="truncate text-xs text-muted">{r.offerTitle}</p>
              </div>
              <TagStatusBadge status={r.tag.status} />
            </div>
            <p className="mt-2 truncate font-num text-[13px] font-bold text-cyan">{r.tag.code}</p>
            <p className="mt-1 text-xs text-muted">
              Клики {formatNumber(r.clicks)} · заявки {formatNumber(r.bookings)} · продажи {formatNumber(r.sales)}
            </p>
            {(r.tag.frozen || r.tag.warnings > 0) && (
              <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold">
                {r.tag.warnings > 0 && (
                  <span className="flex items-center gap-1 text-warn">
                    <AlertTriangle className="h-3.5 w-3.5" /> Предупреждений: {r.tag.warnings}
                  </span>
                )}
                {r.tag.frozen && (
                  <span className="flex items-center gap-1 text-[#6BA6FF]">
                    <Snowflake className="h-3.5 w-3.5" /> Комиссии заморожены
                  </span>
                )}
              </p>
            )}
          </Card>
        </button>
      ))}
      <BottomSheet open={sheet} onClose={() => setSheet(false)} title={open ? `${open.userName}: ${open.offerTitle}` : ''}>
        {open && (
          <TagForm
            key={open.tag.code}
            row={open}
            onDone={async () => {
              setSheet(false);
              await refresh();
            }}
          />
        )}
      </BottomSheet>
    </div>
  );
};

const TagForm = ({ row, onDone }: { row: TagRow; onDone: () => Promise<void> }) => {
  const { tag } = row;
  const [status, setStatus] = useState<TagStatus>(tag.status);
  const [frozen, setFrozen] = useState(tag.frozen);
  const [reason, setReason] = useState(tag.reason ?? '');
  const [busy, setBusy] = useState<'save' | 'warn' | null>(null);

  const run = async (kind: 'save' | 'warn') => {
    setBusy(kind);
    try {
      if (kind === 'warn') await api.admin.warnTag(tag.code, reason);
      else await api.admin.updateTag(tag.code, { status, frozen, reason });
      toast.success(kind === 'warn' ? 'Предупреждение вынесено' : 'Метка обновлена', `${row.userName}, ${row.offerTitle}`);
      await onDone();
    } catch (e) {
      toast.error('Не получилось', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <p className="break-all font-num text-sm font-bold text-cyan">{tag.code}</p>
      <div>
        <Segmented value={status} onChange={setStatus} options={(['active', 'paused', 'blocked'] as const).map((value) => ({ value, label: value === 'blocked' ? 'Блокировка' : TAG_STATUS_LABEL[value] }))} />
        <p className="mt-2 text-xs text-muted">На паузе и в блокировке новые заявки по этой метке не принимаются. Другие метки работают как обычно.</p>
      </div>
      <div className="flex items-center gap-3 rounded-2xl bg-bg/60 p-4">
        <Snowflake className="h-5 w-5 shrink-0 text-[#6BA6FF]" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Заморозить комиссии</p>
          <p className="text-xs text-muted">По метке начислено {formatMoney(row.earned)}. Вывести эти деньги будет нельзя.</p>
        </div>
        <Toggle label="Заморозить комиссии" checked={frozen} onChange={setFrozen} />
      </div>
      <label className="block">
        <span className="mb-1.5 block text-[13px] font-semibold text-muted">Причина, её увидит промоутер</span>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={2}
          maxLength={200}
          className="w-full rounded-2xl border border-line bg-bg p-3 text-[15px] outline-none focus:border-cyan/60"
        />
      </label>
      <Button block size="lg" loading={busy === 'save'} disabled={!!busy} onClick={() => run('save')}>
        Сохранить
      </Button>
      <Button block variant="secondary" loading={busy === 'warn'} disabled={!!busy} icon={<AlertTriangle className="h-4 w-4 text-warn" />} onClick={() => run('warn')}>
        Вынести предупреждение{tag.warnings > 0 ? ` (уже ${tag.warnings})` : ''}
      </Button>
    </div>
  );
};
