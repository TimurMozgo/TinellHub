import { sellerRange } from '@/services/calc';
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Search, SearchX, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { SavedOffers } from '@/components/folder/SavedOffers';
import { PageHeader } from '@/components/layout/PageHeader';
import { OfferCard } from '@/components/offers/OfferCard';
import { OfferSheet } from '@/components/offers/OfferSheet';
import { Segmented } from '@/components/ui/Segmented';
import { EmptyState } from '@/components/ui/EmptyState';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { usedCategories } from '@/data/offers';
import { cn } from '@/lib/cn';
import { useAppStore } from '@/store/appStore';
import { useTourStore } from '@/store/tourStore';
import type { Offer, OfferCategory } from '@/types';

type Sort = 'desc' | 'asc';

export const OffersPage = () => {
  const { offers, offersLoading, data, toggleSave, loadOffers } = useAppStore();
  const navigate = useNavigate();
  const touring = useTourStore((s) => s.active);
  const tab = useLocation().pathname === '/folder' ? '/folder' : '/offers';
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<OfferCategory | 'all'>('all');
  const [sort, setSort] = useState<Sort>('desc');
  const [selected, setSelected] = useState<Offer | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    loadOffers();
  }, [loadOffers]);

  const savedIds = useMemo(() => new Set(data?.savedOffers.map((s) => s.offerId)), [data]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return offers
      .filter((o) => (category === 'all' ? true : o.category === category))
      .filter((o) => !q || o.title.toLowerCase().includes(q) || o.category.toLowerCase().includes(q) || o.description.toLowerCase().includes(q))
      .sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        return sort === 'desc' ? b.price - a.price : a.price - b.price;
      });
  }, [offers, query, category, sort]);

  const loading = offersLoading || !offers.length || !data;

  return (
    <div>
      <PageHeader title="Офферы" subtitle={loading ? 'Загрузка…' : `${offers.filter((o) => o.isActive).length} в каталоге · ${sellerRange(offers)} с каждой продажи`} />
      <div data-tour="saved-tab" className="mb-3">
        <Segmented
          value={tab}
          onChange={(to) => navigate(to, { replace: true })}
          options={[
            { value: '/offers', label: 'Каталог' },
            { value: '/folder', label: savedIds.size ? `Сохранённые · ${savedIds.size}` : 'Сохранённые' },
          ]}
        />
      </div>

      {tab === '/folder' ? (
        <SavedOffers />
      ) : (
        <>
          {/* в обучении поиск не липнет к верху, иначе он закрыл бы обведённую карточку */}
          <div className={cn('-mx-4 px-4 pb-3 pt-1', !touring && 'sticky top-0 z-20 bg-bg/90 backdrop-blur-xl')}>
            <div className="flex gap-2">
              <div className="flex h-12 flex-1 items-center gap-2.5 rounded-2xl border border-line bg-card px-4 focus-within:border-cyan/60">
                <Search className="h-[18px] w-[18px] text-muted" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Поиск по названию"
                  className="h-full w-full bg-transparent text-[15px] outline-none placeholder:text-muted/60"
                  aria-label="Поиск офферов"
                />
                {query && (
                  <button onClick={() => setQuery('')} className="text-muted" aria-label="Очистить поиск">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <button
                onClick={() => setSort(sort === 'desc' ? 'asc' : 'desc')}
                className="flex h-12 items-center gap-1.5 rounded-2xl border border-line bg-card px-3 text-xs font-bold text-cyan"
                aria-label="Сортировка по комиссии"
              >
                {sort === 'desc' ? <ArrowDownWideNarrow className="h-4 w-4" /> : <ArrowUpNarrowWide className="h-4 w-4" />}
                {sort === 'desc' ? 'Дороже' : 'Дешевле'}
              </button>
            </div>
            <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
              {(['all', ...usedCategories(offers)] as const).map((c) => (
                <button
                  key={c}
                  onClick={() => setCategory(c)}
                  className={cn(
                    'shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-bold transition-colors',
                    category === c ? 'border-cyan/60 bg-cyan/10 text-cyan' : 'border-line text-muted hover:text-white',
                  )}
                >
                  {c === 'all' ? 'Все' : c}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-2 space-y-3">
            {loading ? (
              [0, 1, 2].map((i) => <CardSkeleton key={i} />)
            ) : list.length === 0 ? (
              <EmptyState
                icon={<SearchX className="h-9 w-9" />}
                title="Ничего не найдено"
                text="Попробуйте изменить запрос или выбрать другую категорию"
                action={
                  <button
                    onClick={() => {
                      setQuery('');
                      setCategory('all');
                    }}
                    className="text-sm font-bold text-cyan"
                  >
                    Сбросить фильтры
                  </button>
                }
              />
            ) : (
              list.map((o, i) => (
                <OfferCard key={o.id} tour={i === 0 ? 'offer' : undefined} offer={o} saved={savedIds.has(o.id)} onToggle={() => toggleSave(o.id)} onOpen={() => {
                  setSelected(o);
                  setSheetOpen(true);
                }} />
              ))
            )}
          </div>
        </>
      )}

      <OfferSheet
        offer={selected}
        open={sheetOpen}
        saved={selected ? savedIds.has(selected.id) : false}
        onClose={() => setSheetOpen(false)}
        onToggle={() => selected && toggleSave(selected.id)}
      />
    </div>
  );
};
