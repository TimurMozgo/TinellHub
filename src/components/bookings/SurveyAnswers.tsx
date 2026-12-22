import { Check, MessageCircleHeart, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { surveyQuestions } from '@/services/survey';
import type { Booking } from '@/types';

/** Ответы клиента на мини-опрос — одинаково у партнёра, промоутера и админа */
export const SurveyAnswers = ({ b }: { b: Booking }) => {
  if (!b.survey) return b.status === 'done' ? <p className="mt-3 text-[11px] text-muted">Клиент ещё не ответил на опрос</p> : null;
  const { answers } = b.survey;
  return (
    <div className="mt-3 rounded-2xl bg-bg/70 p-3">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
        <MessageCircleHeart className="h-3.5 w-3.5" /> Ответы клиента
      </p>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {surveyQuestions
          .filter((q) => q.id in answers)
          .map((q) => (
            <li
              key={q.id}
              className={cn(
                'flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold',
                answers[q.id] ? 'border-profit/30 bg-profit/10 text-profit' : 'border-danger/30 bg-danger/10 text-danger',
              )}
            >
              {answers[q.id] ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
              {q.short}: {answers[q.id] ? 'да' : 'нет'}
            </li>
          ))}
      </ul>
    </div>
  );
};
