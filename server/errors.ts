import { ApiError } from '@/services/db';

/** Ошибка с кодом ответа. Обычная ApiError уходит как 400, всё остальное — как 500 без подробностей */
export class HttpError extends ApiError {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
export const sessionError = (message: string): HttpError => new HttpError(401, message);
