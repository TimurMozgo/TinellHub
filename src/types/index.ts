/** Ранг промоутера: promoter → consultant → leader → manager */
export type Role = 'promoter' | 'consultant' | 'leader' | 'manager';

/** Тип аккаунта: у каждого свой вход и свои права */
export type AccountKind = 'promoter' | 'admin';

export interface User {
  id: string;
  kind: AccountKind;
  name: string;
  role: Role;
  totalEarnings: number;
  referralCode: string;
  mentorId?: string;
  telegramId?: number;
  telegramUsername?: string;
  /** Фото профиля Telegram */
  photoUrl?: string;
  createdAt: string;
}

export type OfferCategory =
  | 'Активный отдых'
  | 'Красота'
  | 'Авто'
  | 'Спорт'
  | 'Здоровье'
  | 'Образование'
  | 'Мероприятия'
  | 'Другое';

export type PayoutType = 'sale' | 'lead';

export interface Offer {
  id: string;
  title: string;
  category: OfferCategory;
  /** Фраза для опроса клиента: «Вы были у нас …?» */
  visitPhrase: string;
  /** Общая комиссия партнёра, % от цены. Делится по весам сетки */
  commissionPercent: number;
  /** Картинка для каталога: URL или data URL загруженного файла */
  imageUrl?: string;
  /** Добавлен админом через форму, а не из data.js */
  custom?: boolean;
  /** Оффер из data.js, который админ поменял в этом браузере */
  edited?: boolean;
  /** Стоимость услуги в валюте приложения (priceUah в data.js) */
  price: number;
  /** Ссылка на мини-апп партнёра: t.me/бот/app или сайт. К ней добавляется метка промоутера */
  link?: string;
  description: string;
  terms: string;
  isActive: boolean;
  /** Триггер выплаты: оплаченная покупка или подтверждённая заявка */
  payoutType: PayoutType;
  /** Короткий код оффера: начало метки промоутера */
  code: string;
  /** Город / география */
  geo: string;
  /** Срок холда в днях до подтверждения */
  holdDays: number;
}

export interface SavedOffer {
  offerId: string;
  savedAt: string;
  clicks: number;
  conversions: number;
  earned: number;
}

export type TagStatus = 'active' | 'paused' | 'blocked';

/** Личная метка: уникальный код пары «промоутер + оффер» */
export interface Tag {
  /** Значение startapp в ссылке */
  code: string;
  userId: string;
  offerId: string;
  /** paused — приём остановлен до проверки, blocked — метка отключена за нарушение */
  status: TagStatus;
  /** Комиссии по метке нельзя вывести, пока админ не снимет заморозку */
  frozen: boolean;
  warnings: number;
  /** Причина, её видит промоутер */
  reason?: string;
  createdAt: string;
  updatedAt?: string;
}

/** Сохранённый оффер на экране: вместе с меткой и готовой ссылкой */
export interface SavedOfferView extends SavedOffer {
  tag?: Tag;
  /** null — партнёр ещё не подключил мини-апп */
  link: string | null;
}

/**
 * pending — идёт срок удержания, available — можно вывести,
 * waiting — доход с команды ждёт, пока человек сделает 3 продажи за месяц,
 * frozen — метка нарушила правила, админ заморозил комиссии.
 */
export type TransactionStatus = 'pending' | 'available' | 'waiting' | 'frozen';

export interface Transaction {
  id: string;
  /** sale — своя продажа, network — доход с продажи человека из цепочки приглашений */
  kind: 'sale' | 'network';
  offerId: string;
  offerTitle: string;
  amount: number;
  /** Сумма покупки клиента */
  check: number;
  /** Комиссия оффера на момент продажи: изменение оффера не пересчитывает прошлое */
  poolPercent?: number;
  status: TransactionStatus;
  createdAt: string;
  /** Номер заявки, по которой начислена комиссия */
  bookingNumber?: string;
  /** Для network: чья это продажа */
  sellerName?: string;
}

/**
 * Статус заявки. Приходит из мини-аппа партнёра:
 * waiting — ждём подтверждения предоплаты, in_work — предоплата получена, done — клиент приехал и доплатил.
 */
export type BookingStatus = 'waiting' | 'in_work' | 'done';

export interface Booking {
  id: string;
  /** Короткий номер заявки, например TH-4821 */
  number: string;
  offerId: string;
  offerTitle: string;
  /** Промоутер, по чьей ссылке пришёл клиент */
  promoterId: string;
  promoterName: string;
  /** Метка, по которой пришёл клиент */
  tagCode?: string;
  clientName: string;
  clientPhone: string;
  comment?: string;
  /** Дата и время записи */
  visitAt: string;
  /** Ориентировочная сумма услуги */
  total: number;
  prepayment: number;
  /** Итоговая сумма, которую внёс клиент (на шаге «Клиент приехал, доплатил») */
  finalAmount?: number;
  /** Скриншот предоплаты (data URL) */
  prepaymentProof?: string;
  status: BookingStatus;
  /** Комиссия оффера на момент заявки */
  poolPercent?: number;
  /** Комиссия промоутера, подтверждается на последнем шаге */
  commission?: number;
  createdAt: string;
  confirmedAt?: string;
  completedAt?: string;
  /** Номер заявки клиента, который порекомендовал (2% другу) */
  friendOf?: string;
  survey?: Survey;
  /** Админ разобрался с расхождением между партнёром и клиентом */
  reviewedAt?: string;
}

/** Ответы клиента на мини-опрос после визита */
export interface Survey {
  answers: Record<string, boolean>;
  /** Сумма доплаты, которую клиенту показали в вопросе */
  askedRest?: number;
  answeredAt: string;
  /** Клиент дошёл до конца опроса */
  finished: boolean;
}

export type PayoutStatus = 'requested' | 'processing' | 'paid' | 'rejected';
export type PayoutMethod = 'card' | 'iban';

export interface Payout {
  id: string;
  number: string;
  userId: string;
  userName: string;
  amount: number;
  method: PayoutMethod;
  /** Номер карты или IBAN без пробелов */
  requisites: string;
  status: PayoutStatus;
  /** Причина отказа */
  reason?: string;
  createdAt: string;
  updatedAt: string;
}

/** Человек из ветки: закреплён по цепочке приглашений */
export interface TeamMember {
  id: string;
  name: string;
  photoUrl?: string;
  role: Role;
  joinedAt: string;
  /** 1 — приглашён лично */
  level: number;
  /** Кто пригласил, если не лично вы */
  viaName?: string;
  monthSales: number;
  totalSales: number;
  /** Получаете ли вы долю с его продаж на своём ранге */
  paysMe: boolean;
  /** Кто получает долю Лидера вместо вас */
  paidTo?: string;
  monthIncome: number;
  totalIncome: number;
}

export interface PlanItem {
  id: 'ownSales' | 'team' | 'newcomers';
  value: number;
  target: number;
}

export interface CareerStatus {
  role: Role;
  monthSales: number;
  /** Лично приглашённые, сделавшие норму за месяц */
  activeDirect: number;
  leadersDirect: number;
  canInvite: boolean;
  /** Месячный план: keep — удержать ранг, return — вернуть потерянный */
  plan: { mode: 'keep' | 'return'; role: 'leader' | 'manager'; items: PlanItem[]; done: boolean; missed: number; justPromoted: boolean } | null;
  /** Условие следующего ранга. null на высшем ранге и когда ранг нужно вернуть по плану */
  next: { role: Role; value: number; target: number } | null;
}

export interface Balance {
  earned: number;
  pending: number;
  waiting: number;
  /** Заморожено за нарушение правил */
  frozen: number;
  /** Можно вывести сейчас */
  available: number;
  inPayout: number;
  paid: number;
}

export interface DailyStat {
  /** YYYY-MM-DD */
  date: string;
  offerId: string;
  clicks: number;
}

export interface UserSettings {
  notifications: boolean;
  haptics: boolean;
}

export interface UserData {
  savedOffers: SavedOffer[];
  transactions: Transaction[];
  dailyStats: DailyStat[];
  settings: UserSettings;
  /** События по заявкам, которые промоутер уже видел */
  seenAlerts?: string[];
  /** Обучение пройдено или закрыто: само больше не запускается */
  tourDone?: boolean;
}

/** Данные экрана промоутера: сохранённое плюс рассчитанное (команда, ранг, баланс) */
export interface AppData extends UserData {
  savedOffers: SavedOfferView[];
  team: TeamMember[];
  career: CareerStatus;
  balance: Balance;
  payouts: Payout[];
  /** Непросмотренные события: новая заявка или клиент не ответил на опрос */
  alerts: string[];
}

export interface Session {
  token: string;
  userId: string;
  createdAt: string;
}

export interface CareerLevel {
  id: Role;
  title: string;
  slogan: string;
  percentLabel: string;
  tips: string[];
  benefits: string[];
}

export type ShareId = 'seller' | 'leader' | 'manager' | 'consultant' | 'promoter' | 'friend' | 'cashback' | 'platform';

export interface CommissionShare {
  id: ShareId;
  title: string;
  /** Сколько долей пула получает участник */
  weight: number;
  note: string;
  /** false — доля остаётся платформе */
  paid: boolean;
}

export type Period = '7d' | '30d' | 'all';

export interface OfferStatsRow {
  offerId: string;
  title: string;
  clicks: number;
  conversions: number;
  earned: number;
  cr: number;
}

export interface DashboardKpi {
  totalEarnings: number;
  monthEarnings: number;
  prevMonthEarnings: number;
  conversions: number;
  clicks: number;
  cr: number;
  avgCommission: number;
}

export interface ChartPoint {
  date: string;
  label: string;
  earned: number;
  conversions: number;
  clicks: number;
}
