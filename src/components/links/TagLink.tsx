import { PauseCircle, Unplug } from 'lucide-react';
import { TagStatusBadge } from '@/components/ui/Badges';
import { CopyField } from '@/components/ui/CopyField';
import type { SavedOfferView } from '@/types';

/** Личная метка промоутера и ссылка с ней. На паузе и в блокировке ссылку не отдаём: заявки по ней не засчитаются */
export const TagLink = ({ saved }: { saved: SavedOfferView }) => {
  const { tag, link } = saved;
  if (!tag) return null;
  return (
    <div className="space-y-2">
      {tag.status === 'active' &&
        (link ? (
          <CopyField label="Ваша личная ссылка" value={link} />
        ) : (
          <p className="flex gap-2 rounded-xl border border-dashed border-line p-3 text-xs leading-snug text-muted">
            <Unplug className="h-4 w-4 shrink-0" /> Мини-апп партнёра ещё не подключён. Ссылка с вашей меткой появится здесь, когда админ добавит его адрес.
          </p>
        ))}
      <div className="flex items-center justify-between gap-2 text-xs text-muted">
        <span className="min-w-0 truncate">
          Метка <span className="font-num font-bold text-white/85">{tag.code}</span>
        </span>
        <TagStatusBadge status={tag.status} />
      </div>
      {tag.status !== 'active' && (
        <p className="flex gap-2 rounded-xl border border-warn/30 bg-warn/10 p-3 text-xs font-semibold leading-snug text-warn">
          <PauseCircle className="h-4 w-4 shrink-0" />
          {tag.status === 'paused' ? 'Приём заявок по этой метке остановлен до проверки.' : 'Метка отключена, заявки по ней не принимаются.'} Остальные ваши ссылки работают.
        </p>
      )}
      {tag.warnings > 0 && <p className="text-xs font-semibold text-warn">Предупреждений: {tag.warnings}</p>}
      {tag.frozen && <p className="text-xs font-semibold text-danger">Комиссии по этой метке заморожены.</p>}
      {tag.reason && (tag.status !== 'active' || tag.frozen || tag.warnings > 0) && <p className="text-xs text-white/75">Причина: {tag.reason}</p>}
    </div>
  );
};
