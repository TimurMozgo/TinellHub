import { Banknote, CreditCard, Landmark, Receipt } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { PayoutStatusBadge } from '@/components/ui/Badges';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Segmented } from '@/components/ui/Segmented';
import { Skeleton } from '@/components/ui/Skeleton';
import { PAYOUT_RULES } from '@/data/config';
import { formatDateTime, formatMoney, maskRequisites, plural } from '@/lib/format';
import { haptic } from '@/lib/telegram';
import { validateCard, validateIban } from '@/lib/validation';
import { api } from '@/services/api';
import { useAppStore } from '@/store/appStore';
import { toast } from '@/store/toastStore';
import type { PayoutMethod } from '@/types';

const { minAmount, businessDays } = PAYOUT_RULES;
const days = `${businessDays} ${plural(businessDays, ['рабочего дня', 'рабочих дней', 'рабочих дней'])}`;

/** Баланс и вывод денег промоутера */
export const WalletPanel = () => {
  const data = useAppStore((s) => s.data);
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<PayoutMethod>('card');
  const [requisites, setRequisites] = useState('');
  const [amount, setAmount] = useState('');
  const [errors, setErrors] = useState<{ amount?: string | null; requisites?: string | null }>({});
  const [sending, setSending] = useState(false);

  if (!data) {
    return <Skeleton className="h-48 rounded-3xl" />;
  }

  const { balance, payouts } = data;
  const active = payouts.find((p) => p.status === 'requested' || p.status === 'processing');
  const canWithdraw = !active && balance.available >= minAmount;

  const start = () => {
    setAmount(String(balance.available).replace('.', ','));
    setErrors({});
    setOpen(true);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const sum = Number(amount.replace(/\s/g, '').replace(',', '.'));
    const errs = {
      amount: !(sum >= minAmount) ? `Минимум ${formatMoney(minAmount)}` : sum > balance.available ? `Доступно ${formatMoney(balance.available)}` : null,
      requisites: method === 'card' ? validateCard(requisites) : validateIban(requisites),
    };
    setErrors(errs);
    if (errs.amount || errs.requisites) return haptic('error');
    setSending(true);
    try {
      useAppStore.setState({ data: await api.me.requestPayout({ amount: sum, method, requisites }) });
      haptic('success');
      toast.success('Заявка на вывод отправлена', `Обычно до ${days}`);
      setOpen(false);
      setRequisites('');
    } catch (err) {
      toast.error('Не получилось', (err as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div>
      <section className="rounded-3xl border border-profit/30 bg-gradient-to-br from-[#0E2A22] via-card to-card p-5">
        <p className="text-sm font-semibold text-muted">Доступно к выводу</p>
        <p className="mt-1 font-num text-[38px] font-extrabold leading-none tracking-tight text-profit">{formatMoney(balance.available)}</p>
        <Button block size="lg" className="mt-5" disabled={!canWithdraw} onClick={start} icon={<Banknote className="h-5 w-5" />}>
          Вывести
        </Button>
        <p className="mt-3 text-xs text-muted">
          {active
            ? `Заявка ${active.number} ещё не закрыта. Новую можно подать после решения по ней.`
            : balance.available < minAmount
              ? `Вывод доступен от ${formatMoney(minAmount)}.`
              : `От ${formatMoney(minAmount)}, без комиссии, до ${days}.`}
        </p>
      </section>

      <Card className="mt-3 space-y-2.5 text-sm">
        <Row label="Заработано всего" value={formatMoney(balance.earned)} />
        <Row label="На удержании" hint="партнёр ещё может вернуть деньги клиенту" value={formatMoney(balance.pending)} />
        {balance.waiting > 0 && <Row label="Ждёт нормы команды" hint="начислим, если человек сделает норму продаж в этом месяце" value={formatMoney(balance.waiting)} />}
        {balance.frozen > 0 && <Row label="Заморожено" hint="нарушение правил ссылок, подробности в «Моих ссылках»" value={formatMoney(balance.frozen)} />}
        <Row label="В заявках на вывод" value={formatMoney(balance.inPayout)} />
        <Row label="Выплачено" value={formatMoney(balance.paid)} />
      </Card>

      <h2 className="mb-3 mt-6 text-lg font-bold">История выплат</h2>
      {payouts.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-line py-8 text-center">
          <Receipt className="h-7 w-7 text-muted" />
          <p className="mt-2 text-sm text-muted">Выплат пока не было</p>
        </div>
      ) : (
        <div className="divide-y divide-white/5 overflow-hidden rounded-3xl border border-line bg-card">
          {payouts.map((p) => (
            <div key={p.id} className="px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <p className="font-num text-base font-extrabold">{formatMoney(p.amount)}</p>
                <PayoutStatusBadge status={p.status} />
              </div>
              <p className="mt-1 text-[11px] text-muted">
                {p.number} · {maskRequisites(p)} · {formatDateTime(p.createdAt)}
              </p>
              {p.status === 'rejected' && <p className="mt-1.5 text-xs text-danger">Причина: {p.reason}. Деньги вернулись на баланс.</p>}
            </div>
          ))}
        </div>
      )}

      <BottomSheet open={open} onClose={() => setOpen(false)} title="Вывести деньги">
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Segmented
            value={method}
            onChange={(m) => {
              setMethod(m);
              setRequisites('');
              setErrors({});
            }}
            options={[
              { value: 'card', label: 'На карту' },
              { value: 'iban', label: 'На счёт IBAN' },
            ]}
          />
          <Input
            label="Сумма, грн"
            name="amount"
            inputMode="decimal"
            icon={<Banknote className="h-5 w-5" />}
            value={amount}
            error={errors.amount}
            hint={`Доступно ${formatMoney(balance.available)}`}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.,\s]/g, ''))}
          />
          {method === 'card' ? (
            <Input
              label="Номер карты"
              name="card"
              inputMode="numeric"
              placeholder="0000 0000 0000 0000"
              icon={<CreditCard className="h-5 w-5" />}
              value={requisites}
              error={errors.requisites}
              hint="Для проверки в демо подойдёт 4242 4242 4242 4242"
              onChange={(e) =>
                setRequisites(
                  e.target.value
                    .replace(/\D/g, '')
                    .slice(0, 16)
                    .replace(/(\d{4})(?=\d)/g, '$1 '),
                )
              }
            />
          ) : (
            <Input
              label="IBAN"
              name="iban"
              placeholder="UA и 27 цифр"
              icon={<Landmark className="h-5 w-5" />}
              value={requisites}
              error={errors.requisites}
              hint="Для проверки в демо подойдёт UA213223130000026007233566001"
              onChange={(e) => setRequisites(e.target.value.toUpperCase())}
            />
          )}
          <Button type="submit" block size="lg" loading={sending}>
            Отправить заявку
          </Button>
        </form>
      </BottomSheet>
    </div>
  );
};

const Row = ({ label, hint, value }: { label: string; hint?: string; value: string }) => (
  <div className="flex justify-between gap-3">
    <span className="text-muted">
      {label}
      {hint && <span className="block text-[11px] text-muted/70">{hint}</span>}
    </span>
    <span className="shrink-0 font-num font-bold">{value}</span>
  </div>
);
