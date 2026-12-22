import { Heart, PartyPopper } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CopyField } from '@/components/ui/CopyField';
import { DEFAULT_POOL, sharePercent } from '@/data/config';
import { getOffer } from '@/data/offers';
import { formatDateTime, formatMoney } from '@/lib/format';
import { haptic } from '@/lib/telegram';
import { api } from '@/services/api';
import { friendLinkFor } from '@/services/calc';
import { shareAmount } from '@/services/commission';
import { questionText, surveyIsOpen, surveyOpensAt, surveyQuestions } from '@/services/survey';
import { toast } from '@/store/toastStore';
import type { Booking } from '@/types';

/** Мини-опрос клиента после визита: по одному вопросу, кнопки «Да» и «Нет» */
export const SurveyCard = ({ b, promoterRef, onChange }: { b: Booking; promoterRef: string; onChange: () => Promise<void> }) => {
  const [demoOpen, setDemoOpen] = useState(false);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const answers = b.survey?.answers ?? {};
  const offer = getOffer(b.offerId);
  const pool = b.poolPercent ?? offer?.commissionPercent ?? DEFAULT_POOL;
  const cashback = shareAmount(b.finalAmount ?? b.total, pool, 'cashback');

  if (b.survey?.finished) {
    const visited = answers.visited === true;
    return (
      <Card className="mt-3 border-profit/30 bg-profit/[0.05]">
        <p className="flex items-center gap-2 text-base font-bold">
          <PartyPopper className="h-5 w-5 text-profit" /> Спасибо за ответы!
        </p>
        {visited ? (
          <p className="mt-1 text-sm text-white/80">
            {b.status === 'done'
              ? `Ваш кэшбэк ${sharePercent('cashback', pool)}%: ${formatMoney(cashback)}.`
              : `Кэшбэк ${sharePercent('cashback', pool)}% начислим, как только «${b.offerTitle}» закроет вашу заявку.`}
          </p>
        ) : (
          <p className="mt-1 text-sm text-white/80">Передали администратору, что визита не было. Он разберётся с вашей предоплатой.</p>
        )}
        {answers.recommend && offer && promoterRef && (
          <div className="mt-3">
            <p className="mb-2 text-sm text-white/80">
              Отправьте эту ссылку другу. Когда он приедет, вы получите {sharePercent('friend', pool)}% от его заказа.
            </p>
            <CopyField label="Ссылка для друга" value={friendLinkFor(promoterRef, offer, b.number)} />
          </div>
        )}
      </Card>
    );
  }

  if (!surveyIsOpen(b) && !b.survey && !demoOpen) {
    return (
      <Card className="mt-3 text-center">
        <p className="text-sm font-bold">После визита спросим, как всё прошло</p>
        <p className="mt-1 text-xs text-muted">
          Опрос придёт {formatDateTime(new Date(surveyOpensAt(b)).toISOString())}. За ответ — кэшбэк {sharePercent('cashback', pool)}%.
        </p>
        <Button size="sm" variant="secondary" className="mt-3" onClick={() => setDemoOpen(true)}>
          Открыть опрос сейчас (демо)
        </Button>
      </Card>
    );
  }

  const index = surveyQuestions.findIndex((q) => !(q.id in answers) && !skipped.includes(q.id));
  const q = surveyQuestions[index];
  if (!q) return null;
  const isLast = index === surveyQuestions.length - 1;

  const send = async (questionId: string | null, value: boolean) => {
    setBusy(true);
    try {
      await api.bookings.answer(b.number, questionId, value, demoOpen);
      haptic(value ? 'success' : 'light');
      await onChange();
    } catch (e) {
      toast.error('Не получилось', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mt-3 border-cyan/40 bg-cyan/[0.05]">
      <div className="flex items-center justify-between text-[11px] font-semibold text-muted">
        <span className="flex items-center gap-1.5">
          <Heart className="h-3.5 w-3.5 text-cyan" /> Как всё прошло?
        </span>
        <span className="font-num">
          {index + 1} из {surveyQuestions.length}
        </span>
      </div>
      <p key={q.id} className="mt-3 animate-fadeUp text-lg font-bold leading-snug">
        {index === 0 && `${b.clientName.split(' ')[0]}, `}
        {index === 0 ? lowerFirst(questionText(q.text, b)) : questionText(q.text, b)}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button variant="success" size="lg" disabled={busy} onClick={() => send(q.id, true)}>
          Да
        </Button>
        <Button variant="secondary" size="lg" disabled={busy} onClick={() => send(q.id, false)}>
          Нет
        </Button>
      </div>
      {q.required ? (
        <p className="mt-3 text-center text-xs text-muted">Ответ «Да» открывает кэшбэк {sharePercent('cashback', pool)}%</p>
      ) : (
        <button
          disabled={busy}
          onClick={() => (isLast ? send(null, false) : setSkipped((s) => [...s, q.id]))}
          className="mt-3 w-full py-1 text-center text-xs font-bold text-muted hover:text-white"
        >
          Пропустить
        </button>
      )}
    </Card>
  );
};

const lowerFirst = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
