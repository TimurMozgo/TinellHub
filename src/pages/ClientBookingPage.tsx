import { CalendarDays, Camera, CheckCircle2, Loader2, MessageSquare, Phone, UserRound } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Logo } from '@/components/ui/Logo';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Input } from '@/components/ui/Input';
import { toYmd } from '@/lib/date';
import { formatMoney } from '@/lib/format';
import { haptic } from '@/lib/telegram';
import { api } from '@/services/api';
import { compressImage } from '@/services/bookings';
import { prepaymentFor } from '@/services/calc';
import { toast } from '@/store/toastStore';
import type { Offer } from '@/types';

export const ClientShell = ({ children }: { children: ReactNode }) => (
  <div className="relative mx-auto min-h-screen max-w-[430px] overflow-hidden px-4 pb-10 pt-[max(20px,env(safe-area-inset-top))]">
    <Logo className="mb-5" />
    <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-cyan/15 blur-[90px]" />
    <div className="relative animate-fadeUp">{children}</div>
  </div>
);

const TIMES = Array.from({ length: 21 }, (_, i) => {
  const h = 10 + Math.floor(i / 2);
  return `${String(h).padStart(2, '0')}:${i % 2 ? '30' : '00'}`;
});

const MY_BOOKINGS_KEY = 'tinel-hub-my-bookings';
export const rememberMyBooking = (number: string) => {
  try {
    const list: string[] = JSON.parse(localStorage.getItem(MY_BOOKINGS_KEY) ?? '[]');
    localStorage.setItem(MY_BOOKINGS_KEY, JSON.stringify([number, ...list.filter((n) => n !== number)].slice(0, 20)));
  } catch {
    /* не критично */
  }
};

/** Экран мини-апки оффера, который открывает клиент по ссылке промоутера */
export const ClientBookingPage = () => {
  const { ref = '', code = '' } = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const [ctx, setCtx] = useState<{ offer: Offer; promoterName: string } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const tomorrow = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toYmd(d);
  }, []);
  const [form, setForm] = useState({ name: '', phone: '', date: tomorrow, time: '14:00', comment: '' });
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [proof, setProof] = useState<string | null>(null);
  const [proofLoading, setProofLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.bookings
      .context(ref, code)
      .then(setCtx)
      .catch((e) => setLoadError((e as Error).message));
  }, [ref, code]);

  const onFile = async (file?: File) => {
    if (!file) return;
    setProofLoading(true);
    try {
      setProof(await compressImage(file));
      setErrors((e) => ({ ...e, proof: null }));
    } catch (e) {
      toast.error('Не удалось загрузить скриншот', (e as Error).message);
    } finally {
      setProofLoading(false);
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string | null> = {};
    if (form.name.trim().length < 2) errs.name = 'Укажите имя';
    if (form.phone.replace(/\D/g, '').length < 10) errs.phone = 'Укажите номер телефона';
    if (!form.date) errs.date = 'Выберите дату';
    if (!proof) errs.proof = 'Приложите скриншот предоплаты';
    setErrors(errs);
    if (Object.values(errs).some(Boolean)) {
      haptic('error');
      return;
    }
    setSending(true);
    try {
      const [y, m, d] = form.date.split('-').map(Number);
      const [hh, mm] = form.time.split(':').map(Number);
      const booking = await api.bookings.create({
        ref,
        offerCode: code,
        friendOf: search.get('f') ?? undefined,
        clientName: form.name,
        clientPhone: form.phone,
        comment: form.comment,
        visitAt: new Date(y, m - 1, d, hh, mm).toISOString(),
        prepaymentProof: proof!,
      });
      rememberMyBooking(booking.number);
      haptic('success');
      navigate(`/booking/${booking.number}`, { replace: true });
    } catch (err) {
      toast.error('Не удалось отправить заявку', (err as Error).message);
    } finally {
      setSending(false);
    }
  };

  if (loadError) {
    return (
      <ClientShell>
        <Card className="mt-10 text-center">
          <p className="text-lg font-bold">Ссылка не работает</p>
          <p className="mt-1 text-sm text-muted">{loadError}</p>
        </Card>
      </ClientShell>
    );
  }
  if (!ctx) {
    return (
      <ClientShell>
        <div className="flex min-h-[60vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-cyan" />
        </div>
      </ClientShell>
    );
  }

  const { offer } = ctx;
  const prepay = prepaymentFor(offer.price);

  return (
    <ClientShell>
      <div className="flex items-start gap-3">
        <CategoryIcon category={offer.category} />
        <div className="min-w-0 flex-1">
          <h1 className="text-[24px] font-extrabold leading-tight tracking-tight">{offer.title}</h1>
          <p className="text-sm text-muted">{offer.geo}</p>
        </div>
      </div>
      <p className="mt-3 text-[14px] leading-relaxed text-white/80">{offer.description}</p>

      <Card className="mt-4 grid grid-cols-2 gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Стоимость от</p>
          <p className="font-num text-lg font-extrabold">{formatMoney(offer.price)}</p>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Предоплата</p>
          <p className="font-num text-lg font-extrabold text-cyan">{formatMoney(prepay)}</p>
        </div>
        <p className="col-span-2 text-xs text-muted">Остаток вы оплачиваете на месте, когда приедете.</p>
      </Card>

      <form onSubmit={onSubmit} className="mt-5 space-y-4" noValidate>
        <h2 className="text-lg font-bold">Запись</h2>
        <Input
          label="Ваше имя"
          name="name"
          placeholder="Как к вам обращаться"
          icon={<UserRound className="h-5 w-5" />}
          value={form.name}
          error={errors.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <Input
          label="Телефон"
          name="phone"
          type="tel"
          placeholder="+380 67 000 00 00"
          icon={<Phone className="h-5 w-5" />}
          value={form.phone}
          error={errors.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
        />
        <div className="grid grid-cols-[1fr_120px] gap-3">
          <Input
            label="Дата"
            name="date"
            type="date"
            min={toYmd(new Date())}
            icon={<CalendarDays className="h-5 w-5" />}
            value={form.date}
            error={errors.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
          />
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-semibold text-muted">Время</span>
            <select
              value={form.time}
              onChange={(e) => setForm({ ...form, time: e.target.value })}
              className="h-[52px] w-full rounded-2xl border border-line bg-card px-3 text-[15px] text-white outline-none focus:border-cyan/60"
            >
              {TIMES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        </div>
        <Input
          label="Комментарий (необязательно)"
          name="comment"
          placeholder="Например, нас будет двое"
          icon={<MessageSquare className="h-5 w-5" />}
          value={form.comment}
          onChange={(e) => setForm({ ...form, comment: e.target.value })}
        />

        <Card className="space-y-3 border-cyan/30 bg-cyan/[0.04]">
          <p className="text-sm font-bold">Предоплата {formatMoney(prepay)}</p>
          <p className="text-[13px] leading-relaxed text-white/80">
            Переведите предоплату на карту <span className="font-num font-bold text-white">4149 6090 0000 0000</span>, получатель «{offer.title}».
            Затем приложите скриншот перевода.
          </p>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          {proof ? (
            <div className="flex items-center gap-3">
              <img src={proof} alt="Скриншот предоплаты" className="h-20 w-16 rounded-lg border border-line object-cover" />
              <div className="flex-1">
                <p className="flex items-center gap-1.5 text-sm font-bold text-profit">
                  <CheckCircle2 className="h-4 w-4" /> Скриншот приложен
                </p>
                <button type="button" onClick={() => fileRef.current?.click()} className="mt-1 text-xs font-bold text-cyan">
                  Заменить
                </button>
              </div>
            </div>
          ) : (
            <Button
              type="button"
              variant="secondary"
              block
              loading={proofLoading}
              icon={<Camera className="h-4 w-4 text-cyan" />}
              onClick={() => fileRef.current?.click()}
            >
              Приложить скриншот
            </Button>
          )}
          {errors.proof && <p className="text-xs font-medium text-danger">{errors.proof}</p>}
        </Card>

        <Button type="submit" block size="lg" loading={sending}>
          Отправить заявку
        </Button>
      </form>
    </ClientShell>
  );
};
