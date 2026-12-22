import { SURVEY } from '@/data/config';
import { getOffer } from '@/data/offers';
import { formatMoney } from '@/lib/format';
import type { Booking } from '@/types';

export const restOf = (b: Booking): number => Math.max(0, (b.finalAmount ?? b.total) - b.prepayment);

export const surveyOpensAt = (b: Booking): number => new Date(b.visitAt).getTime() + SURVEY.delayHours * 3_600_000;

/** Опрос приходит через несколько часов после времени записи, даже если партнёр ничего не отметил */
export const surveyIsOpen = (b: Booking, now = Date.now()): boolean => now >= surveyOpensAt(b) || b.status === 'done';

export const questionText = (text: string, b: Booking): string =>
  text
    .replace('{place}', getOffer(b.offerId)?.visitPhrase ?? `«${b.offerTitle}»`)
    .replace('{amount}', formatMoney(b.survey?.askedRest ?? restOf(b)));

/** События по заявкам для точки в меню: новая заявка и опрос, на который клиент ещё не ответил */
export const bookingAlerts = (bookings: Booking[], now = Date.now()): string[] =>
  bookings.flatMap((b) => [
    ...(b.status === 'waiting' ? [`new:${b.id}`] : []),
    ...(surveyIsOpen(b, now) && !b.survey?.finished ? [`survey:${b.id}`] : []),
  ]);

export const surveyQuestions = SURVEY.questions;

/** Расхождения между партнёром и клиентом. Их видит админ с пометкой «Проверить» */
export const bookingIssues = (b: Booking): string[] => {
  const s = b.survey;
  if (!s) return [];
  const out: string[] = [];
  const done = b.status === 'done';
  if (s.answers.visited === true && !done) out.push('Клиент был на месте, а партнёр не завершил заявку');
  if (s.answers.visited === false && done) out.push('Партнёр завершил заявку, а клиент ответил, что не был');
  if (s.answers.paid === false && done) out.push('Партнёр завершил заявку, а клиент ответил, что эту сумму не доплачивал');
  if (s.answers.paid === true && done && s.askedRest !== undefined && s.askedRest > restOf(b))
    out.push(`Клиент подтвердил доплату ${formatMoney(s.askedRest)}, а партнёр указал ${formatMoney(restOf(b))}`);
  return out;
};

export const needsReview = (b: Booking): boolean => !b.reviewedAt && bookingIssues(b).length > 0;
