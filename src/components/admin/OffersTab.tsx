import { Banknote, ImagePlus, KeyRound, LayoutGrid, Link2, Pencil, Percent, Plus, Tag, Trash2 } from 'lucide-react';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { OfferImage } from '@/components/offers/OfferImage';
import { SplitTable } from '@/components/offers/SplitTable';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CopyField } from '@/components/ui/CopyField';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { allCategories } from '@/data/offers';
import { HUB_FUNCTION } from '@/data/config';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import { usePolled } from '@/lib/useBookingsPoll';
import { api } from '@/services/api';
import { compressImage } from '@/services/bookings';
import { matchCategory, MAX_CATEGORY, parseNumber, validateOffer, type OfferErrors, type OfferForm } from '@/services/offerForm';
import { toast } from '@/store/toastStore';
import type { Offer } from '@/types';

const EMPTY: OfferForm = { title: '', category: '', description: '', priceUah: '', commissionPercent: '15', link: '', imageUrl: '' };

const toForm = (o: Offer): OfferForm => ({
  title: o.title,
  category: o.category,
  description: o.description,
  priceUah: String(o.price),
  commissionPercent: String(o.commissionPercent).replace('.', ','),
  link: o.link ?? '',
  imageUrl: o.imageUrl ?? '',
});

/** Каталог глазами админа: форма нового оффера и список */
export const OffersTab = () => {
  const { value: list, refresh } = usePolled(() => api.offers.list(), []);
  const [editing, setEditing] = useState<Offer | 'new' | null>(null);

  const [keyFor, setKeyFor] = useState<Offer | null>(null);
  const [deleting, setDeleting] = useState<Offer | null>(null);

  const toggle = async (o: Offer) => {
    try {
      await api.admin.setOfferActive(o.id, !o.isActive);
      toast.success(o.isActive ? 'Снят с каталога' : 'Снова в каталоге', o.title);
      await refresh();
    } catch (e) {
      toast.error('Не получилось', (e as Error).message);
    }
  };

  const restore = async (o: Offer) => {
    await api.admin.resetOffer(o.id);
    toast.success('Исходные условия возвращены', o.title);
    await refresh();
  };

  return (
    <div className="space-y-3">
      <Button block size="lg" icon={<Plus className="h-5 w-5" />} onClick={() => setEditing('new')}>
        Добавить оффер
      </Button>
      <p className="px-1 text-xs text-muted">{HUB_FUNCTION ? 'Изменения сразу видят все промоутеры.' : 'Изменения сохраняются только в этом браузере. Чтобы они были у всех, внесите их в data.js.'}</p>
      {!list ? (
        <CardSkeleton lines={4} />
      ) : !list.length ? (
        <EmptyState icon={<LayoutGrid className="h-9 w-9" />} title="Офферов пока нет" text="Добавьте первый, и он сразу появится в каталоге промоутера" />
      ) : (
        list.map((o) => (
          <Card key={o.id}>
            <div className={cn('flex items-center gap-3', !o.isActive && 'opacity-50')}>
              {o.imageUrl ? <OfferImage src={o.imageUrl} alt="" className="h-11 !w-11 shrink-0 rounded-2xl" /> : <CategoryIcon category={o.category} />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-bold">{o.title}</p>
                <p className="text-xs text-muted">
                  {formatMoney(o.price)} · комиссия {o.commissionPercent.toLocaleString('ru-RU')}%{!o.isActive && ' · не в каталоге'}
                </p>
                <p className={cn('truncate text-xs', o.link ? 'text-cyan' : 'text-warn')}>{o.link ? o.link.replace(/^https?:\/\//, '') : 'Мини-апп не подключён'}</p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button size="sm" variant="secondary" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => setEditing(o)}>
                Изменить
              </Button>
              <Button size="sm" variant="secondary" onClick={() => toggle(o)}>
                {o.isActive ? 'Снять' : 'Вернуть'}
              </Button>
            </div>
            {HUB_FUNCTION && (
              <button type="button" onClick={() => setKeyFor(o)} className="mt-2 flex w-full items-center justify-center gap-1.5 py-1.5 text-xs font-semibold text-muted">
                <KeyRound className="h-3.5 w-3.5" /> Подключить мини-апп партнёра
              </button>
            )}
            {o.custom && (
              <button type="button" onClick={() => setDeleting(o)} className="mt-1 flex w-full items-center justify-center gap-1.5 py-1.5 text-xs font-semibold text-danger">
                <Trash2 className="h-3.5 w-3.5" /> Удалить
              </button>
            )}
            {o.edited && (
              <button type="button" onClick={() => restore(o)} className="mt-2 w-full py-1.5 text-xs font-semibold text-muted">
                Вернуть исходные условия
              </button>
            )}
          </Card>
        ))
      )}
      <BottomSheet open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' || !editing ? 'Новый оффер' : 'Изменить оффер'}>
        {editing && (
          <OfferFormView
            key={editing === 'new' ? 'new' : editing.id}
            offer={editing === 'new' ? undefined : editing}
            categories={allCategories(list ?? [])}
            onSaved={async () => {
              setEditing(null);
              await refresh();
            }}
          />
        )}
      </BottomSheet>
      <BottomSheet open={!!keyFor} onClose={() => setKeyFor(null)} title={keyFor?.title ?? ''}>
        {keyFor && <PartnerKey key={keyFor.id} offer={keyFor} />}
      </BottomSheet>
      <BottomSheet open={!!deleting} onClose={() => setDeleting(null)} title="Удалить оффер?">
        {deleting && (
          <DeleteOffer
            key={deleting.id}
            offer={deleting}
            onHide={async () => {
              await toggle(deleting);
              setDeleting(null);
            }}
            onDone={async () => {
              setDeleting(null);
              await refresh();
            }}
            onCancel={() => setDeleting(null)}
          />
        )}
      </BottomSheet>
    </div>
  );
};

/** Подтверждение удаления. Если по офферу были заявки, сервер откажет, и вместо удаления предлагаем снять его с каталога */
const DeleteOffer = ({ offer, onHide, onDone, onCancel }: { offer: Offer; onHide: () => Promise<void>; onDone: () => Promise<void>; onCancel: () => void }) => {
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setRefusal((e as Error).message);
      setBusy(false);
    }
  };
  const remove = async () => {
    await api.admin.deleteOffer(offer.id);
    toast.success('Оффер удалён', offer.title);
    await onDone();
  };
  return (
    <div className="space-y-4">
      <p className="font-bold">{offer.title}</p>
      {refusal ? (
        <p className="text-sm text-warn">{refusal}</p>
      ) : (
        <p className="text-sm text-muted">Оффер исчезнет из каталога и у всех промоутеров, их ссылки на него и счётчики переходов удалятся. Вернуть его будет нельзя.</p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" disabled={busy} onClick={onCancel}>
          {refusal ? 'Закрыть' : 'Отмена'}
        </Button>
        {!refusal ? (
          <Button variant="danger" loading={busy} onClick={() => run(remove)}>
            Удалить
          </Button>
        ) : (
          offer.isActive && (
            <Button loading={busy} className="px-2 text-sm" onClick={() => run(onHide)}>
              Снять с каталога
            </Button>
          )
        )}
      </div>
    </div>
  );
};

/** Адрес и ключ для сервера партнёра. Ключ виден один раз, в базе лежит только его хэш */
const PartnerKey = ({ offer }: { offer: Offer }) => {
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const issue = async () => {
    setBusy(true);
    try {
      setKey(await api.admin.issueOfferKey(offer.id));
    } catch (e) {
      toast.error('Не получилось', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Мини-апп партнёра сообщает хабу о переходах, заявках и оплатах. Адрес и ключ вставьте в настройки его сервера или бота. В саму страницу мини-аппа ключ не вставляйте: его увидит любой посетитель.</p>
      <CopyField label="Адрес" value={`${HUB_FUNCTION}/partner`} />
      {key ? (
        <>
          <CopyField label="Ключ" value={key} mono />
          <p className="text-xs text-warn">Скопируйте ключ сейчас: второй раз он не покажется.</p>
        </>
      ) : (
        <>
          <Button block loading={busy} icon={<KeyRound className="h-4 w-4" />} onClick={issue}>
            Создать ключ
          </Button>
          <p className="text-xs text-muted">Если ключ уже был, он перестанет работать.</p>
        </>
      )}
    </div>
  );
};

const Chip = ({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    className={cn('flex items-center gap-1 rounded-full border px-3 py-1.5 text-[13px] font-bold', active ? 'border-cyan/60 bg-cyan/10 text-cyan' : 'border-line text-muted')}
  >
    {children}
  </button>
);

const OfferFormView = ({ offer, categories, onSaved }: { offer?: Offer; categories: string[]; onSaved: () => Promise<void> }) => {
  const [form, setForm] = useState<OfferForm>(offer ? toForm(offer) : EMPTY);
  const [errors, setErrors] = useState<OfferErrors>({});
  const [ownCategory, setOwnCategory] = useState(false);
  const [saving, setSaving] = useState(false);
  const [imageBroken, setImageBroken] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const set = (key: keyof OfferForm, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: null }));
    if (key === 'imageUrl') setImageBroken(false);
  };

  const onFile = async (file?: File) => {
    if (!file) return;
    try {
      set('imageUrl', await compressImage(file));
    } catch (e) {
      toast.error('Не удалось загрузить картинку', (e as Error).message);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs = validateOffer(form);
    if (!form.category.trim()) errs.category = ownCategory ? 'Напишите название категории' : 'Выберите категорию';
    if (imageBroken) errs.imageUrl = 'По этой ссылке картинка не открывается';
    setErrors(errs);
    if (Object.values(errs).some(Boolean)) return toast.error('Проверьте поля формы');
    setSaving(true);
    try {
      const saved = await api.admin.saveOffer({ ...form, category: matchCategory(form.category, categories) }, offer?.id);
      toast.success(offer ? 'Оффер обновлён' : 'Оффер уже в каталоге', saved.title);
      await onSaved();
    } catch (err) {
      toast.error('Не сохранилось', (err as Error).message);
      setSaving(false);
    }
  };

  const uploaded = form.imageUrl.startsWith('data:');
  const price = parseNumber(form.priceUah);
  const pool = parseNumber(form.commissionPercent);

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Input label="Название оффера" name="title" maxLength={60} icon={<Tag className="h-5 w-5" />} value={form.title} error={errors.title} onChange={(e) => set('title', e.target.value)} />
      <div>
        <span className="mb-1.5 block text-[13px] font-semibold text-muted">Категория</span>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <Chip
              key={c}
              active={!ownCategory && form.category === c}
              onClick={() => {
                setOwnCategory(false);
                set('category', c);
              }}
            >
              {c}
            </Chip>
          ))}
          <Chip
            active={ownCategory}
            onClick={() => {
              setOwnCategory(true);
              set('category', '');
            }}
          >
            <Plus className="h-3.5 w-3.5" /> Своя категория
          </Chip>
        </div>
        {ownCategory ? (
          <div className="mt-2">
            <Input
              name="category"
              autoFocus
              aria-label="Название категории"
              placeholder="Например, Туризм"
              maxLength={MAX_CATEGORY}
              value={form.category}
              error={errors.category}
              onChange={(e) => set('category', e.target.value)}
            />
          </div>
        ) : (
          errors.category && <span className="mt-1 block text-xs font-medium text-danger">{errors.category}</span>
        )}
      </div>
      <label className="block">
        <span className="mb-1.5 block text-[13px] font-semibold text-muted">Описание</span>
        <textarea
          name="description"
          rows={3}
          maxLength={400}
          value={form.description}
          onChange={(e) => set('description', e.target.value)}
          className={cn('w-full rounded-2xl border bg-card p-4 text-[15px] outline-none focus:border-cyan/60', errors.description ? 'border-danger/60' : 'border-line')}
        />
        {errors.description && <span className="mt-1 block text-xs font-medium text-danger">{errors.description}</span>}
      </label>
      <div className="grid grid-cols-2 items-start gap-3">
        <Input label="Цена, грн" name="price" inputMode="numeric" icon={<Banknote className="h-5 w-5" />} value={form.priceUah} error={errors.priceUah} onChange={(e) => set('priceUah', e.target.value.replace(/\D/g, ''))} />
        <Input label="Общая комиссия, %" name="commission" inputMode="decimal" icon={<Percent className="h-5 w-5" />} value={form.commissionPercent} error={errors.commissionPercent} onChange={(e) => set('commissionPercent', e.target.value.replace(/[^\d.,]/g, ''))} />
      </div>
      <Input
        label="Ссылка на мини-апп партнёра"
        name="link"
        type="text"
        inputMode="url"
        autoCapitalize="none"
        placeholder="t.me/имя_бота/app"
        icon={<Link2 className="h-5 w-5" />}
        value={form.link}
        error={errors.link}
        hint="Метку промоутера хаб добавит сам: ?startapp=код. Без адреса ссылки у промоутеров не появятся"
        onChange={(e) => set('link', e.target.value)}
      />

      <div>
        <span className="mb-1.5 block text-[13px] font-semibold text-muted">Картинка</span>
        {form.imageUrl && !errors.imageUrl && (
          <OfferImage src={form.imageUrl} alt="Так картинка будет выглядеть в каталоге" className="mb-2 aspect-[16/9] rounded-2xl" onBroken={() => setImageBroken(true)} />
        )}
        <input ref={fileRef} type="file" name="image" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        {uploaded ? (
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="secondary" onClick={() => fileRef.current?.click()}>
              Заменить
            </Button>
            <Button type="button" variant="ghost" onClick={() => set('imageUrl', '')}>
              Убрать
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            <Button type="button" block variant="secondary" icon={<ImagePlus className="h-4 w-4 text-cyan" />} onClick={() => fileRef.current?.click()}>
              Загрузить файл
            </Button>
            <Input
              name="imageUrl"
              type="url"
              aria-label="Ссылка на картинку"
              placeholder="или вставьте ссылку https://"
              value={form.imageUrl}
              error={errors.imageUrl ?? (imageBroken ? 'По этой ссылке картинка не открывается' : null)}
              onChange={(e) => set('imageUrl', e.target.value)}
            />
          </div>
        )}
      </div>

      {price > 0 && pool > 0 && pool <= 100 && (
        <div>
          <p className="mb-2 text-sm font-bold">Доли с одной продажи</p>
          <SplitTable price={price} poolPercent={pool} />
        </div>
      )}
      <Button type="submit" block size="lg" loading={saving}>
        {offer ? 'Сохранить' : 'Добавить в каталог'}
      </Button>
    </form>
  );
};
