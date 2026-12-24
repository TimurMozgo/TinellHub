import { SERVER_URL } from '@/data/config';
import { setServerDb } from './db';
import { localApi } from './localApi';
import { remoteApi } from './remoteApi';

export type Api = typeof localApi;
export type { TelegramLogin } from './localApi';
export type { AdminSummary, PromoterRow, TagPatch, TagRow } from './views';

// старая база этого браузера не должна попасть на экраны хаба с сервером
if (SERVER_URL) setServerDb({});

/** Экраны работают только через этот объект: с сервером, если он указан в data.js, иначе с базой в браузере */
export const api: Api = SERVER_URL ? remoteApi : localApi;
