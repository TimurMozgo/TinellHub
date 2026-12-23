import { BarChart3, Share2, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { sellerPercent } from '@/services/calc';
import { formatDate, formatMoney, formatNumber, formatPercent } from '@/lib/format';
import { shareLink } from '@/lib/telegram';
import { toast } from '@/store/toastStore';
import type { Offer, SavedOfferView } from '@/types';
import { CategoryIcon } from '../ui/CategoryIcon';
import { CommissionBadge } from '../ui/Badges';
import { TagLink } from '../links/TagLink';

interface Props {
  offer: Offer;
  saved: SavedOfferView;
  onRemove: () => void;
}

export const SavedOfferCard = ({ offer, saved, onRemove }: Props) => {
  const link = saved.tag?.status === 'active' ? saved.link : null;
  const cr = saved.clicks ? (saved.conversions / saved.clicks) * 100 : 0;
  const onShare = async () => {
    if (!link) return;
    const ok = await shareLink(link, `${offer.title}: запись онлайн`);
    if (!ok) toast.info('Поделиться недоступно', 'Скопируйте ссылку и отправьте её вручную');
  };
  return (
    <article data-tour="saved" className="animate-fadeUp rounded-3xl border border-line bg-card p-4">
      <div className="flex items-start gap-3">
        <CategoryIcon category={offer.category} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[17px] font-bold">{offer.title}</h3>
          <p className="text-xs text-muted">Сохранён {formatDate(saved.savedAt)}</p>
        </div>
        <CommissionBadge percent={sellerPercent(offer)} />
      </div>

      <div className="mt-4 grid grid-cols-4 gap-1.5 rounded-2xl bg-bg/70 p-2 text-center">
        {[
          { label: 'Клики', value: formatNumber(saved.clicks) },
          { label: 'Продажи', value: formatNumber(saved.conversions) },
          { label: 'CR', value: formatPercent(cr) },
          { label: 'Доход', value: formatMoney(saved.earned), accent: true },
        ].map((s) => (
          <div key={s.label} className="py-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">{s.label}</p>
            <p className={`mt-0.5 truncate font-num text-[13px] font-extrabold ${s.accent ? 'text-profit' : ''}`}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-3 space-y-2.5">
        <div data-tour="ref-link">
          <TagLink saved={saved} />
        </div>
        <p className="text-[11px] leading-snug text-muted">Отправляйте ссылку только тем, кто вас знает или сам спросил. За спам метку отключат.</p>
      </div>

      <div className="mt-3 grid grid-cols-[1fr_auto_auto] gap-2">
        <Link
          to={`/stats/${offer.id}`}
          className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-card2 text-sm font-bold text-white hover:border-cyan/40"
        >
          <BarChart3 className="h-4 w-4 text-cyan" /> Статистика
        </Link>
        <button onClick={onShare} disabled={!link} className="disabled:opacity-35 flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-card2 text-cyan hover:border-cyan/40" aria-label="Поделиться">
          <Share2 className="h-4 w-4" />
        </button>
        <button onClick={onRemove} className="flex h-10 w-10 items-center justify-center rounded-xl border border-danger/30 bg-danger/10 text-danger hover:bg-danger/20" aria-label="Убрать из сохранённых">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </article>
  );
};
