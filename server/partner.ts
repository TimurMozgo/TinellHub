import type { Sql } from 'postgres';
import { SURVEY } from '@/data/config';
import { ApiError } from '@/services/db';
import type { Survey } from '@/types';
import { sha256 } from './auth';
import { completeBooking, money } from './bookings';
import { HttpError } from './errors';

/**
 * События от сервера партнёра: POST /hub/partner, заголовок X-Partner-Key.
 * open — открыл мини-апп, booking — заявка, prepaid — предоплата, completed — полная оплата, survey — ответы клиента.
 * Повтор того же события безопасен: второй заявки или продажи не появится.
 */

const text = (v: unknown, name: string, max: number, required = true): string => {
  const s = typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
  if ((required && !s) || s.length > max) throw new ApiError(`${name}: нужна строка до ${max} символов`);
  return s;
};

export const handlePartner = async (sql: Sql, key: string | null, body: Record<string, unknown>): Promise<object> => {
  const [auth] = key ? await sql`select offer_id from public.offer_keys where key_hash = ${await sha256(key)}` : [];
  if (!auth) throw new HttpError(401, 'Неверный ключ партнёра');
  const offerId = auth.offer_id as string;

  /** Метка должна принадлежать этому офферу и работать */
  const activeTag = async () => {
    const code = text(body.code, 'code', 64);
    const [tag] = await sql`select * from public.tags where code = ${code} and offer_id = ${offerId}`;
    if (!tag) throw new HttpError(404, 'Метка не найдена у этого оффера');
    if (tag.status !== 'active') throw new HttpError(409, 'Метка отключена, заявки по ней не принимаются');
    return tag;
  };
  const externalId = () => text(body.externalId, 'externalId', 100);

  if (body.type === 'open') {
    const tag = await activeTag();
    const visitor = text(body.visitor, 'visitor', 100, false) || null;
    const added = await sql`insert into public.events (type, offer_id, tag_code, visitor) values ('open', ${offerId}, ${tag.code}, ${visitor}) on conflict do nothing returning id`;
    return { ok: true, counted: added.length > 0 };
  }

  if (body.type === 'booking') {
    const ext = externalId();
    const [same] = await sql`select number, status from public.bookings where offer_id = ${offerId} and external_id = ${ext}`;
    if (same) return { ok: true, duplicate: true, number: same.number, status: same.status };
    const tag = await activeTag();
    const total = money(body.total, 'total');
    const prepayment = money(body.prepayment ?? 0, 'prepayment', 0);
    if (prepayment > total) throw new ApiError('prepayment: больше полной суммы');
    const visitAt = body.visitAt === undefined ? new Date() : new Date(text(body.visitAt, 'visitAt', 40));
    if (Number.isNaN(visitAt.getTime())) throw new ApiError('visitAt: нужна дата в формате ISO, например 2026-12-31T15:00:00+02:00');
    const client = text(body.clientName, 'clientName', 100);
    const phone = text(body.clientPhone, 'clientPhone', 30, false);
    const comment = text(body.comment, 'comment', 500, false) || null;
    return sql.begin(async (tx) => {
      const [b] = await tx`
        insert into public.bookings (offer_id, offer_title, promoter_id, tag_code, external_id, client_name, client_phone, comment, visit_at, total, prepayment, pool_percent)
        select id, title, ${tag.promoter_id}, ${tag.code}, ${ext}, ${client}, ${phone}, ${comment}, ${visitAt}, ${total}, ${prepayment}, commission_percent
        from public.offers where id = ${offerId}
        on conflict (offer_id, external_id) do nothing returning id, number, status`;
      if (!b) return { ok: true, duplicate: true };
      await tx`insert into public.events (type, offer_id, tag_code, booking_id) values ('booking', ${offerId}, ${tag.code}, ${b.id})`;
      return { ok: true, number: b.number, status: b.status };
    });
  }

  if (body.type !== 'prepaid' && body.type !== 'completed' && body.type !== 'survey') throw new ApiError('type: open, booking, prepaid, completed или survey');
  const type = body.type;
  // заявку приняли, пока метка работала: довести её до конца можно и после блокировки
  return sql.begin(async (tx) => {
    const [b] = await tx`select * from public.bookings where offer_id = ${offerId} and external_id = ${externalId()} for update`;
    if (!b) throw new HttpError(404, 'Заявка не найдена, сначала пришлите booking');
    let status = b.status as string;
    if (type === 'prepaid') {
      if (status !== 'waiting') return { ok: true, duplicate: true, number: b.number, status };
      status = 'in_work';
      await tx`update public.bookings set status = 'in_work', confirmed_at = now() where id = ${b.id}`;
    } else if (type === 'completed') {
      if (status === 'done') return { ok: true, duplicate: true, number: b.number, status };
      status = (await completeBooking(tx, b.id, money(body.finalAmount, 'finalAmount'))).status;
    } else {
      const raw = (body.answers ?? {}) as Record<string, unknown>;
      const answers = Object.fromEntries(SURVEY.questions.map((q) => [q.id, raw[q.id]]).filter(([, v]) => typeof v === 'boolean')) as Survey['answers'];
      if (!Object.keys(answers).length) throw new ApiError(`answers: ответы true или false на вопросы ${SURVEY.questions.map((q) => q.id).join(', ')}`);
      const survey: Survey = {
        answers: { ...(b.survey?.answers ?? {}), ...answers },
        askedRest: body.askedRest === undefined ? b.survey?.askedRest : money(body.askedRest, 'askedRest', 0),
        answeredAt: new Date().toISOString(),
        finished: body.finished === true || b.survey?.finished === true,
      };
      await tx`update public.bookings set survey = ${tx.json(survey as never)} where id = ${b.id}`;
    }
    await tx`insert into public.events (type, offer_id, tag_code, booking_id) values (${type}, ${offerId}, ${b.tag_code}, ${b.id})`;
    return { ok: true, number: b.number, status };
  });
};
