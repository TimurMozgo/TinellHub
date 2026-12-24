// @ts-nocheck
// Собрано командой npm run build:server, правьте исходники в server/ и src/services/
const window = globalThis;
/*
 * TinellHub — данные приложения.
 *
 * Этот файл можно редактировать в любом текстовом редакторе (Блокнот, VS Code):
 * сохраните его и обновите страницу index.html. Пересобирать приложение не нужно.
 *
 *  - currency        валюта всех сумм
 *  - commissionGrid  сетка комиссий: кто, сколько и с чего получает из общего пула
 *  - careerRules     пороги рангов
 *  - payouts         правила вывода денег
 *  - survey          мини-опрос клиента после визита
 *  - hubApp          адрес мини-аппа хаба в Telegram, для приглашений в команду
 *  - server          адрес проекта Supabase. Пусто — хаб работает без сервера, каждый видит только свой браузер
 *  - linkRules       правила ссылок: запрет спама и штрафы по шагам
 *  - careerLevels    4 ранга карьерной лестницы (порядок в массиве = порядок роста)
 *  - offers          каталог офферов. Каждый оффер — плоский объект, одно поле = одна колонка таблицы.
 *                    Все офферы открыты всем промоутерам.
 *
 * Поля оффера:
 *   id           уникальный id латиницей (не меняйте у существующих офферов — по нему хранится статистика)
 *   title        название
 *   visitPhrase  фраза для опроса клиента: «Вы были у нас …?»
 *   category     Активный отдых | Красота | Авто | Спорт | Здоровье | Образование | Мероприятия | Другое или любая своя
 *   description  описание для промоутера и клиента
 *   terms        условия выплаты
 *   priceUah     стоимость услуги в гривнах (от неё считаются предоплата и комиссия)
 *   commissionPercent  общая комиссия, которую платит партнёр, % от цены. Делится по commissionGrid
 *   imageUrl     картинка для каталога: ссылка https://… или пусто, тогда показываем значок категории
 *   link         адрес мини-аппа партнёра: t.me/имя_бота/app (или сайт https://…). Метку промоутера хаб добавит сам.
 *                Пусто — мини-апп ещё не подключён, ссылок у промоутеров нет
 *   code         короткий код латиницей, с него начинается метка промоутера
 *   geo          город / география
 *   holdDays     срок удержания: через сколько дней после продажи комиссию можно вывести
 *   payoutType   sale — за оплаченную продажу, lead — за подтверждённую заявку
 *   isActive     true — оффер работает, false — приостановлен
 */
window.TINEL_DATA = {
  currency: { code: 'UAH', symbol: 'грн' },

  /*
   * Сетка комиссий в долях (весах). Пул — это commissionPercent конкретного оффера, он делится пропорционально весам.
   * Сейчас всего 15 долей: при комиссии 15% одна доля = 1% от цены, при 30% = 2%. Суммы в гривнах считаются сами.
   * weight — сколько долей получает участник, можно менять. id не меняйте.
   * paid: false — доля показана в сетке, но остаётся платформе (доход с команды начинается с Лидера).
   * Если получателя нет или не выполнено правило трёх продаж, доля тоже остаётся платформе.
   */
  commissionGrid: {
    shares: [
      { id: 'platform', title: 'Платформа TinellHub', weight: 1, note: 'сервис' },
      { id: 'manager', title: 'Менеджер', weight: 1, note: 'первый Менеджер вверх по цепочке' },
      { id: 'leader', title: 'Лидер', weight: 1, note: 'первый Лидер вверх по цепочке' },
      { id: 'consultant', title: 'Консультант', weight: 1, note: 'с команды', paid: false },
      { id: 'promoter', title: 'Промоутер', weight: 1, note: 'привёл субпромоутера', paid: false },
      { id: 'seller', title: 'Субпромоутер', weight: 5, note: 'закрыл продажу, на любом ранге' },
      { id: 'friend', title: 'Друг клиента', weight: 2, note: 'клиент пришёл по его рекомендации' },
      { id: 'cashback', title: 'Клиент', weight: 3, note: 'кэшбэк после подтверждения визита' },
    ],
  },

  // Правило трёх. Все пороги считаются за календарный месяц по завершённым продажам.
  // keep — месячный план Лидера и Менеджера: нужно выполнить все три пункта, иначе ранг понижается
  careerRules: {
    salesPerMonth: 3, // продаж в месяц: для Консультанта — своих, для каждого человека в команде — чтобы с него шёл доход
    teamSize: 3, // сколько лично приглашённых должны выполнить условие для Лидера и Менеджера
    graceMonths: 2, // после скольких месяцев подряд без плана ранг понижается на один
    keep: {
      // ownSales — свои продажи; team — лично приглашённые с нормой (у Менеджера — в ранге Лидера); newcomers — новые люди в ветке с первой продажей
      leader: { ownSales: 3, team: 3, newcomers: 1 },
      manager: { ownSales: 5, team: 3, newcomers: 3 },
    },
  },

  // Вывод денег
  payouts: {
    minAmount: 500, // минимальная сумма, грн
    businessDays: 3, // срок выплаты, рабочих дней
  },

  /*
   * Мини-опрос клиента после визита, ответы Да/Нет.
   * {place} — фраза из поля visitPhrase оффера («на массаже»), {amount} — сколько клиент доплачивает на месте.
   * Вопросы visited и paid участвуют в проверках, их id не меняйте. Остальные можно править и добавлять.
   */
  survey: {
    delayHours: 3, // через сколько часов после времени записи приходит опрос
    questions: [
      { id: 'visited', text: 'Вы были у нас {place}?', short: 'Был на месте', required: true },
      { id: 'liked', text: 'Вам понравилось?', short: 'Понравилось' },
      { id: 'on_time', text: 'Всё прошло вовремя и как договаривались?', short: 'Вовремя' },
      { id: 'recommend', text: 'Порекомендуете нас друзьям?', short: 'Порекомендует' },
      { id: 'paid', text: 'Вы доплатили на месте {amount}?', short: 'Доплатил' },
    ],
  },

  // Адрес мини-аппа самого хаба, например 'https://t.me/имя_бота/app'. Пока пусто, ссылка-приглашение в команду не показывается
  hubApp: '',

  // Сервер: url проекта Supabase вида 'https://xxxx.supabase.co'. Это не секрет. Ключи и токен бота сюда не вставляйте.
  // Если меняете здесь комиссии, ранги, вывод или опрос, обновите и функцию hub: сервер считает по своей копии файла
  server: { url: 'https://wkhomjkcorzbylvasyqd.supabase.co' },

  // Правила ссылок: их видят промоутеры в «Моих ссылках» и в «Карьере»
  linkRules: {
    ban: [
      'Спам запрещён: не рассылайте ссылку в личные сообщения незнакомым людям.',
      'Не публикуйте ссылку в чужих чатах, группах и комментариях без разрешения их владельца.',
      'Делитесь ссылкой с теми, кто вас знает или сам спросил, и на своих страницах.',
    ],
    steps: [
      { title: 'Предупреждение', text: 'Админ пишет причину. На время проверки метку могут поставить на паузу' },
      { title: 'Блокировка метки', text: 'Ссылка на этот оффер отключается, новые заявки по ней не засчитываются' },
      { title: 'Заморозка комиссий', text: 'Деньги, начисленные по этой метке, нельзя вывести до решения админа' },
    ],
  },

  // Условия рангов считаются по careerRules. tips — советы, на повышение они не влияют
  careerLevels: [
    {
      id: 'promoter',
      title: 'Промоутер',
      slogan: 'Делаю сам',
      percentLabel: 'доход с продаж',
      tips: [
        'Разобраться в продукте и закрывать сделки самостоятельно по своей ссылке',
        'Перестать бояться отказов и довести первые продажи до оплаты',
      ],
      benefits: ['Все офферы каталога открыты сразу', 'Персональные ссылки на офферы', 'Выплата с каждой личной продажи'],
    },
    {
      id: 'consultant',
      title: 'Консультант',
      slogan: 'Привожу и обучаю',
      percentLabel: 'можно приглашать',
      tips: [
        'Написать короткую инструкцию «как я закрыл клиента»',
        'Не просто звать людей, а доводить новичков до первых продаж',
        'Проверять первые посты и переписки команды, помогать с возражениями',
      ],
      benefits: ['Выплата с каждой личной продажи', 'Своя ссылка-приглашение: новички закрепляются за вами навсегда'],
    },
    {
      id: 'leader',
      title: 'Лидер',
      slogan: 'Управляю командой',
      percentLabel: '+ доход с ветки',
      tips: [
        'Вырастить среди своих людей новых Консультантов и Лидеров',
        'Запускать внутри ветки движуху: чат, мини-челленджи, разборы кейсов',
      ],
      benefits: ['Выплата с каждой личной продажи', 'Процент с продаж своей ветки', 'Поддержка от основателя'],
    },
    {
      id: 'manager',
      title: 'Менеджер',
      slogan: 'Развиваю систему',
      percentLabel: '+ доход со структуры',
      tips: [
        'Управлять несколькими ветками через своих Лидеров',
        'Искать новые направления, каналы трафика и партнёрства для TinellHub',
      ],
      benefits: ['Выплата с каждой личной продажи', 'Процент с продаж всей структуры', 'Прямой контакт с основателем'],
    },
  ],

  // Пусто: офферы добавляет админ в кабинете. Чтобы оффер увидели все, впишите его сюда
  offers: [],
};


// server/main.ts
import postgres from "npm:postgres@3.4.11";

// src/services/db.ts
var KEY = "tinel-hub-db-v4";
var empty = () => ({ version: 4, users: {}, data: {}, bookings: [], payouts: [], offers: [], offerEdits: {}, tags: {} });
var cache = null;
var storageBroken = false;
var managed = false;
var setServerDb = (db) => {
  managed = true;
  cache = { ...empty(), ...db };
  return cache;
};
var isServerDb = () => managed;
var readDb = () => {
  if (cache) return cache;
  try {
    const raw2 = localStorage.getItem(KEY);
    const parsed = raw2 ? JSON.parse(raw2) : null;
    cache = parsed && parsed.version === 4 ? parsed : empty();
  } catch {
    cache = empty();
  }
  return cache;
};
var invalidateDb = () => {
  if (!storageBroken && !managed) cache = null;
};
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) invalidateDb();
  });
}
var ApiError = class extends Error {
};

// src/data/config.ts
var DATA_LOADED = typeof window !== "undefined" && !!window.TINEL_DATA;
var raw = typeof window !== "undefined" && window.TINEL_DATA || {};
var toNum = (v, fallback = 0) => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v.replace(/\s/g, "").replace(",", ".").replace("%", ""));
    if (Number.isFinite(n) && v.trim() !== "") return n;
  }
  return fallback;
};
var toBool = (v, fallback = true) => {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    if (["true", "1", "да", "yes", "y", "+"].includes(s)) return true;
    if (["false", "0", "нет", "no", "n", "-", ""].includes(s)) return s === "" ? fallback : false;
  }
  return fallback;
};
var str = (v, fallback = "") => v === void 0 || v === null ? fallback : String(v).trim();
var CURRENCY = {
  code: str(raw.currency?.code, "UAH"),
  symbol: str(raw.currency?.symbol, "грн")
};
var CAREER_LEVELS = (raw.careerLevels ?? []).map((l, i) => ({
  id: str(l.id, `level${i + 1}`),
  title: str(l.title, `Уровень ${i + 1}`),
  slogan: str(l.slogan),
  percentLabel: str(l.percentLabel),
  tips: (l.tips ?? []).map((x) => str(x)).filter(Boolean),
  benefits: (l.benefits ?? []).map((x) => str(x)).filter(Boolean)
}));
var keepPlan = (role, d) => {
  const k = raw.careerRules?.keep?.[role];
  return { ownSales: toNum(k?.ownSales, d.ownSales), team: toNum(k?.team, d.team), newcomers: toNum(k?.newcomers, d.newcomers) };
};
var CAREER_RULES = {
  salesPerMonth: Math.max(1, toNum(raw.careerRules?.salesPerMonth, 3)),
  teamSize: Math.max(1, toNum(raw.careerRules?.teamSize, 3)),
  graceMonths: Math.max(1, toNum(raw.careerRules?.graceMonths, 2)),
  keep: {
    leader: keepPlan("leader", { ownSales: 3, team: 3, newcomers: 1 }),
    manager: keepPlan("manager", { ownSales: 5, team: 3, newcomers: 3 })
  }
};
var PAYOUT_RULES = {
  minAmount: toNum(raw.payouts?.minAmount, 500),
  businessDays: toNum(raw.payouts?.businessDays, 3)
};
var HUB_APP = str(raw.hubApp);
var SERVER_URL = str(raw.server?.url).replace(/\/+$/, "");
var HUB_FUNCTION = SERVER_URL && `${SERVER_URL}/functions/v1/hub`;
var LINK_RULES = {
  ban: (raw.linkRules?.ban ?? []).map((x) => str(x)).filter(Boolean),
  steps: (raw.linkRules?.steps ?? []).map((s) => ({ title: str(s.title), text: str(s.text) })).filter((s) => s.title)
};
var SURVEY = {
  delayHours: toNum(raw.survey?.delayHours, 3),
  questions: (raw.survey?.questions ?? []).map(
    (q, i) => ({ id: str(q.id, `q${i}`), text: str(q.text), short: str(q.short, str(q.text)), required: toBool(q.required, false) })
  )
};
var SHARES = (raw.commissionGrid?.shares ?? []).map((s) => ({
  id: str(s.id),
  title: str(s.title),
  weight: toNum(s.weight),
  note: str(s.note),
  paid: toBool(s.paid, true)
}));
var TOTAL_WEIGHT = SHARES.reduce((a, s) => a + s.weight, 0);
var DEFAULT_POOL = 15;
var sharePercent = (id, poolPercent) => TOTAL_WEIGHT ? Math.round((SHARES.find((s) => s.id === id)?.weight ?? 0) / TOTAL_WEIGHT * poolPercent * 100) / 100 : 0;
var offerFromRow = (r) => {
  const id = str(r.id);
  return {
    id,
    title: str(r.title, id),
    category: str(r.category, "Другое") || "Другое",
    description: str(r.description),
    terms: str(r.terms),
    price: toNum(r.priceUah),
    commissionPercent: toNum(r.commissionPercent, DEFAULT_POOL),
    imageUrl: str(r.imageUrl) || void 0,
    visitPhrase: str(r.visitPhrase, `«${str(r.title, id)}»`),
    link: str(r.link) || void 0,
    code: (str(r.code) || id).replace(/[^A-Za-z0-9]/g, "").toUpperCase(),
    geo: str(r.geo),
    holdDays: toNum(r.holdDays, 3),
    payoutType: str(r.payoutType) === "lead" ? "lead" : "sale",
    isActive: toBool(r.isActive, true)
  };
};
var RAW_OFFERS = (raw.offers ?? []).filter((r) => r && str(r.id));
var OFFERS = RAW_OFFERS.map(offerFromRow);
var editedOffer = (base, edit) => {
  const row = edit && RAW_OFFERS.find((r) => str(r.id) === base.id);
  return row ? { ...offerFromRow({ ...row, ...edit, ...edit.title ? { visitPhrase: void 0 } : {} }), edited: true } : base;
};

// src/data/offers.ts
var fileOffers = () => isServerDb() ? [] : OFFERS;
var baseOffer = (id) => fileOffers().find((o) => o.id === id);
var getOffer = (id) => {
  const base = baseOffer(id);
  if (base) return editedOffer(base, readDb().offerEdits[id]);
  const row = readDb().offers.find((r) => r.id === id);
  return row && { ...offerFromRow(row), custom: true };
};

// src/lib/format.ts
var num = new Intl.NumberFormat("ru-RU");
var compact = new Intl.NumberFormat("ru-RU", { notation: "compact", maximumFractionDigits: 1 });
var kop = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
var formatMoney = (v) => {
  const r = Math.round(v * 100) / 100;
  return `${Number.isInteger(r) ? num.format(r) : kop.format(r)} ${CURRENCY.symbol}`;
};
var plural = (n, forms) => {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
};

// src/data/ranks.ts
var ROLE_ORDER = ["promoter", "consultant", "leader", "manager"];
var roleIndex = (role) => Math.max(0, ROLE_ORDER.indexOf(role));
var nextRole = (role) => ROLE_ORDER[roleIndex(role) + 1];
var { salesPerMonth: S, teamSize: T, graceMonths: G, keep } = CAREER_RULES;
var sales = (n) => `${n} ${plural(n, ["продажу", "продажи", "продаж"])}`;
var RANK_RULES = [
  "Считаются только продажи в статусе «Завершено», за календарный месяц.",
  "Ранг повышается автоматически, сразу после выполнения условия.",
  "Приглашать новичков можно с ранга Консультант. Приглашённый закрепляется за вами навсегда.",
  "Доход с команды начинается с ранга Лидер и идёт только вверх по прямой цепочке приглашений.",
  `Норма считается отдельно по каждому человеку: сделал ${sales(S)} за месяц — вам идёт доля со всех его продаж за этот месяц. Не сделал — за этот месяц ничего.`,
  "У Лидера и Менеджера есть месячный план: свои продажи, рабочая команда и новые люди. Нужно выполнить все три пункта. План действует со следующего месяца после повышения.",
  `Один месяц без плана — предупреждение. ${G} ${plural(G, ["месяц", "месяца", "месяцев"])} подряд — ранг понижается на один с 1-го числа.`,
  "Команда при понижении остаётся за вами. Чтобы вернуть ранг, выполните его план за один месяц: он вернётся сразу.",
  "Промоутер и Консультант не понижаются."
];

// src/lib/date.ts
var DAY_MS = 864e5;
var HUB_TZ = "Europe/Kyiv";
var hubFormat = new Intl.DateTimeFormat("en-CA", { timeZone: HUB_TZ, year: "numeric", month: "2-digit", day: "2-digit" });
var hubYmd = (d) => hubFormat.format(d);

// src/services/career.ts
var monthOf = (d) => hubYmd(new Date(d)).slice(0, 7);
var nextMonth = (m) => {
  const [y, mo] = m.split("-").map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
};
var isPlanRole = (r) => r === "leader" || r === "manager";
var planDone = (items) => items.every((i) => i.value >= i.target);
var replayCareer = (people, sales2, now = /* @__PURE__ */ new Date()) => {
  const { salesPerMonth, teamSize, graceMonths, keep: keep2 } = CAREER_RULES;
  const current = monthOf(now);
  const counts = /* @__PURE__ */ new Map();
  const kids = /* @__PURE__ */ new Map();
  const mentor = new Map(people.map((p) => [p.id, p.mentorId]));
  const firstSale = /* @__PURE__ */ new Map();
  let first = current;
  for (const s of sales2) {
    const m = monthOf(s.createdAt);
    if (m < first) first = m;
    if (m < (firstSale.get(s.sellerId) ?? "9999")) firstSale.set(s.sellerId, m);
    counts.set(`${s.sellerId}|${m}`, (counts.get(`${s.sellerId}|${m}`) ?? 0) + 1);
  }
  for (const p of people) if (p.mentorId) kids.set(p.mentorId, [...kids.get(p.mentorId) ?? [], p.id]);
  const salesIn = (id, m) => counts.get(`${id}|${m}`) ?? 0;
  const children = (id) => kids.get(id) ?? [];
  const role = new Map(people.map((p) => [p.id, "promoter"]));
  const missed = /* @__PURE__ */ new Map();
  const promoted = /* @__PURE__ */ new Map();
  const best = /* @__PURE__ */ new Map();
  const history = /* @__PURE__ */ new Map();
  const activeKids = (id, m) => children(id).filter((c) => salesIn(c, m) >= salesPerMonth).length;
  const leaderKids = (id) => children(id).filter((c) => roleIndex(role.get(c)) >= roleIndex("leader")).length;
  const newcomers = (id, m) => {
    const seen = /* @__PURE__ */ new Set([id]);
    const walk = (p) => children(p).reduce((n, c) => {
      if (seen.has(c)) return n;
      seen.add(c);
      return n + (firstSale.get(c) === m ? 1 : 0) + walk(c);
    }, 0);
    return walk(id);
  };
  const plan = (id, r, m) => [
    { id: "ownSales", value: salesIn(id, m), target: keep2[r].ownSales },
    { id: "team", value: r === "leader" ? activeKids(id, m) : leaderKids(id), target: keep2[r].team },
    { id: "newcomers", value: newcomers(id, m), target: keep2[r].newcomers }
  ];
  const lost = (id, next) => (best.get(id) ?? 0) >= roleIndex(next);
  const meets = (id, r, m) => {
    if (isPlanRole(r) && lost(id, r)) return planDone(plan(id, r, m));
    if (r === "consultant") return salesIn(id, m) >= salesPerMonth;
    if (r === "leader") return activeKids(id, m) >= teamSize;
    if (r === "manager") return leaderKids(id) >= teamSize;
    return true;
  };
  for (let m = first; m <= current; m = nextMonth(m)) {
    for (let changed = true; changed; ) {
      changed = false;
      for (const { id } of people) {
        const next = nextRole(role.get(id));
        if (next && meets(id, next, m)) {
          role.set(id, next);
          best.set(id, Math.max(best.get(id) ?? 0, roleIndex(next)));
          promoted.set(id, m);
          missed.set(id, 0);
          changed = true;
        }
      }
    }
    history.set(m, new Map(role));
    if (m === current) break;
    const down = [];
    for (const { id } of people) {
      const now2 = role.get(id);
      if (!isPlanRole(now2) || promoted.get(id) === m) continue;
      const n = planDone(plan(id, now2, m)) ? 0 : (missed.get(id) ?? 0) + 1;
      missed.set(id, n);
      if (n >= graceMonths) down.push([id, now2 === "manager" ? "leader" : "consultant"]);
    }
    for (const [id, to] of down) {
      role.set(id, to);
      missed.set(id, 0);
    }
  }
  return {
    current,
    roleIn: (id, m) => history.get(m)?.get(id) ?? "promoter",
    salesIn,
    missed: (id) => missed.get(id) ?? 0,
    promotedNow: (id) => promoted.get(id) === current,
    lost: (id) => {
      const next = nextRole(role.get(id) ?? "promoter");
      return !!next && lost(id, next);
    },
    plan,
    children,
    chain: (id) => {
      const out = [];
      for (let p = mentor.get(id); p && p !== id && !out.includes(p); p = mentor.get(p)) out.push(p);
      return out;
    }
  };
};
var uplineOf = (r, sellerId, month) => {
  const chain = r.chain(sellerId);
  return {
    leader: chain.find((id) => r.roleIn(id, month) === "leader"),
    manager: chain.find((id) => r.roleIn(id, month) === "manager")
  };
};
var isActiveIn = (r, id, month) => r.salesIn(id, month) >= CAREER_RULES.salesPerMonth;
var careerStatus = (r, id) => {
  const role = r.roleIn(id, r.current);
  const { salesPerMonth, teamSize } = CAREER_RULES;
  const monthSales = r.salesIn(id, r.current);
  const activeDirect = r.children(id).filter((c) => isActiveIn(r, c, r.current)).length;
  const leadersDirect = r.children(id).filter((c) => roleIndex(r.roleIn(c, r.current)) >= roleIndex("leader")).length;
  const condition = {
    promoter: { value: 1, target: 1 },
    consultant: { value: monthSales, target: salesPerMonth },
    leader: { value: activeDirect, target: teamSize },
    manager: { value: leadersDirect, target: teamSize }
  };
  const next = nextRole(role);
  const lost = r.lost(id);
  const planRole = lost && next && isPlanRole(next) ? next : isPlanRole(role) ? role : null;
  const items = planRole ? r.plan(id, planRole, r.current) : [];
  return {
    role,
    monthSales,
    activeDirect,
    leadersDirect,
    canInvite: roleIndex(role) >= roleIndex("consultant"),
    plan: planRole ? { mode: planRole === role ? "keep" : "return", role: planRole, items, done: planDone(items), missed: r.missed(id), justPromoted: r.promotedNow(id) } : null,
    next: next && !lost ? { role: next, ...condition[next] } : null
  };
};

// src/services/commission.ts
var splitSale = (check, poolPercent, ctx) => {
  const pool = Math.round(check * poolPercent);
  const part = (weight) => Math.floor(pool * weight / TOTAL_WEIGHT);
  const others = SHARES.filter((s) => s.id !== "platform").reduce((a, s) => a + part(s.weight), 0);
  const lines = SHARES.map(
    (s) => ({
      id: s.id,
      title: s.title,
      note: s.note,
      weight: s.weight,
      percent: sharePercent(s.id, poolPercent),
      amount: (s.id === "platform" ? pool - others : part(s.weight)) / 100,
      received: s.id === "platform" || s.id === "seller" || s.paid && !!ctx[s.id]
    })
  );
  const platformTotal = lines.filter((l) => l.id === "platform" || !l.received).reduce((a, l) => a + Math.round(l.amount * 100), 0) / 100;
  return { pool: pool / 100, lines, platformTotal };
};
var shareAmount = (check, poolPercent, id) => splitSale(check, poolPercent, {}).lines.find((l) => l.id === id)?.amount ?? 0;

// src/services/links.ts
var TELEGRAM_HOSTS = ["t.me", "telegram.me"];
var parse = (v) => {
  try {
    const url = new URL(v);
    return ["http:", "https:"].includes(url.protocol) ? url : null;
  } catch {
    return null;
  }
};
var normalizeLink = (v) => {
  const s = v.trim();
  return /^(t|telegram)\.me\//i.test(s) ? `https://${s}` : s;
};
var isTelegramLink = (v) => TELEGRAM_HOSTS.includes(parse(normalizeLink(v))?.hostname ?? "");
var appLinkError = (v) => {
  if (!v.trim()) return null;
  const url = parse(normalizeLink(v));
  if (!url) return "Ссылка должна начинаться с https:// или t.me/";
  if (TELEGRAM_HOSTS.includes(url.hostname) && !/^\/[A-Za-z]\w{3,31}(\/\w+)?\/?$/.test(url.pathname)) return "Нужен адрес вида t.me/имя_бота/app";
  return null;
};
var withStartApp = (base, code) => {
  const url = parse(normalizeLink(base));
  if (!url || appLinkError(base)) return null;
  url.protocol = "https:";
  ["start", "startgroup", "startattach", "startapp"].forEach((p) => url.searchParams.delete(p));
  url.searchParams.set("startapp", code);
  return url.toString();
};
var tagLink = (offer, code) => {
  if (!offer.link) return null;
  if (isTelegramLink(offer.link)) return withStartApp(offer.link, code);
  const url = parse(offer.link);
  if (!url) return null;
  Object.entries({ utm_source: "tinellhub", utm_medium: "promoter", utm_campaign: offer.code.toLowerCase(), utm_content: code }).forEach(([k, v]) => url.searchParams.set(k, v));
  return url.toString();
};

// src/services/survey.ts
var restOf = (b) => Math.max(0, (b.finalAmount ?? b.total) - b.prepayment);
var surveyOpensAt = (b) => new Date(b.visitAt).getTime() + SURVEY.delayHours * 36e5;
var surveyIsOpen = (b, now = Date.now()) => now >= surveyOpensAt(b) || b.status === "done";
var bookingAlerts = (bookings, now = Date.now()) => bookings.flatMap((b) => [
  ...b.status === "waiting" ? [`new:${b.id}`] : [],
  ...surveyIsOpen(b, now) && !b.survey?.finished ? [`survey:${b.id}`] : []
]);
var surveyQuestions = SURVEY.questions;
var bookingIssues = (b) => {
  const s = b.survey;
  if (!s) return [];
  const out = [];
  const done = b.status === "done";
  if (s.answers.visited === true && !done) out.push("Клиент был на месте, а партнёр не завершил заявку");
  if (s.answers.visited === false && done) out.push("Партнёр завершил заявку, а клиент ответил, что не был");
  if (s.answers.paid === false && done) out.push("Партнёр завершил заявку, а клиент ответил, что эту сумму не доплачивал");
  if (s.answers.paid === true && done && s.askedRest !== void 0 && s.askedRest > restOf(b))
    out.push(`Клиент подтвердил доплату ${formatMoney(s.askedRest)}, а партнёр указал ${formatMoney(restOf(b))}`);
  return out;
};
var needsReview = (b) => !b.reviewedAt && bookingIssues(b).length > 0;

// src/lib/random.ts
var uid = (prefix = "") => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

// src/services/tags.ts
var keyOf = (userId, offerId) => `${userId}:${offerId}`;
var tagOf = (db, userId, offerId) => db.tags[keyOf(userId, offerId)];
var tagCounters = (tag, data, bookings) => ({
  clicks: (data?.dailyStats ?? []).filter((d) => d.offerId === tag.offerId).reduce((a, d) => a + d.clicks, 0),
  bookings: bookings.filter((b) => b.promoterId === tag.userId && b.offerId === tag.offerId).length,
  sales: (data?.transactions ?? []).filter((t) => t.offerId === tag.offerId).length
});

// src/services/ledger.ts
var statusByAge = (createdAt, offerId, now = Date.now()) => now - new Date(createdAt).getTime() < (getOffer(offerId)?.holdDays ?? 3) * DAY_MS ? "pending" : "available";
var promotersOf = (db) => Object.values(db.users).filter((u) => u.kind === "promoter");
var allSales = (db) => promotersOf(db).flatMap(
  (u) => (db.data[u.id]?.transactions ?? []).map((t) => ({
    id: t.id,
    sellerId: u.id,
    offerId: t.offerId,
    offerTitle: t.offerTitle,
    check: t.check,
    poolPercent: t.poolPercent ?? DEFAULT_POOL,
    createdAt: t.createdAt,
    bookingNumber: t.bookingNumber
  }))
);
var replayOf = (db, now = /* @__PURE__ */ new Date()) => replayCareer(promotersOf(db), allSales(db), now);
var findInviter = (db, ref) => {
  const u = promotersOf(db).find((x) => x.referralCode === ref.toUpperCase());
  if (!u) return void 0;
  const r = replayOf(db);
  return roleIndex(r.roleIn(u.id, r.current)) >= roleIndex("consultant") ? u : void 0;
};
var networkTransactions = (db, r, sales2, userId, now = Date.now()) => sales2.flatMap((s) => {
  if (s.sellerId === userId) return [];
  const month = monthOf(s.createdAt);
  const up = uplineOf(r, s.sellerId, month);
  const share = up.leader === userId ? "leader" : up.manager === userId ? "manager" : null;
  if (!share) return [];
  const active = isActiveIn(r, s.sellerId, month);
  if (!active && month !== r.current) return [];
  return [
    {
      id: `net_${s.id}`,
      kind: "network",
      offerId: s.offerId,
      offerTitle: s.offerTitle,
      amount: shareAmount(s.check, s.poolPercent, share),
      check: s.check,
      status: active ? statusByAge(s.createdAt, s.offerId, now) : "waiting",
      createdAt: s.createdAt,
      bookingNumber: s.bookingNumber,
      sellerName: db.users[s.sellerId]?.name
    }
  ];
});
var sum = (list) => list.reduce((a, x) => a + Math.round(x.amount * 100), 0) / 100;
var balanceOf = (transactions, payouts) => {
  const by = (s) => sum(transactions.filter((t) => t.status === s));
  const paid = sum(payouts.filter((p) => p.status === "paid"));
  const inPayout = sum(payouts.filter((p) => p.status === "requested" || p.status === "processing"));
  const pending = by("pending");
  const free = by("available");
  const frozen = by("frozen");
  const rest = free + frozen - paid - inPayout;
  const available = Math.max(0, free - paid - inPayout);
  return {
    earned: Math.round((pending + free + frozen) * 100) / 100,
    pending,
    waiting: by("waiting"),
    frozen: Math.max(0, Math.round((rest - available) * 100) / 100),
    available: Math.round(available * 100) / 100,
    inPayout,
    paid
  };
};
var teamOf = (db, r, sales2, network, userId) => {
  const out = [];
  const seen = /* @__PURE__ */ new Set([userId]);
  const income = new Map(network.filter((t) => t.status !== "waiting").map((t) => [t.id, t]));
  const walk = (parent, level) => {
    for (const id of r.children(parent)) {
      if (seen.has(id)) continue;
      seen.add(id);
      const u = db.users[id];
      const up = uplineOf(r, id, r.current);
      const own = sales2.filter((s) => s.sellerId === id);
      const got = own.flatMap((s) => income.get(`net_${s.id}`) ?? []);
      out.push({
        id,
        name: u.name,
        photoUrl: u.photoUrl,
        role: r.roleIn(id, r.current),
        joinedAt: u.createdAt,
        level,
        viaName: level > 1 ? db.users[parent].name : void 0,
        monthSales: r.salesIn(id, r.current),
        totalSales: own.length,
        paysMe: up.leader === userId || up.manager === userId,
        paidTo: up.leader && up.leader !== userId ? db.users[up.leader]?.name : void 0,
        monthIncome: sum(got.filter((t) => monthOf(t.createdAt) === r.current)),
        totalIncome: sum(got)
      });
      walk(id, level + 1);
    }
  };
  walk(userId, 1);
  return out;
};
var buildView = (db, userId, now = /* @__PURE__ */ new Date()) => {
  const r = replayOf(db, now);
  const sales2 = allSales(db);
  const stored = db.data[userId];
  const own = stored.transactions.map((t) => ({ ...t, status: tagOf(db, userId, t.offerId)?.frozen ? "frozen" : statusByAge(t.createdAt, t.offerId, now.getTime()) }));
  const network = networkTransactions(db, r, sales2, userId, now.getTime());
  const transactions = [...own, ...network].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const payouts = db.payouts.filter((p) => p.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const balance = balanceOf(transactions, payouts);
  const career = careerStatus(r, userId);
  const savedOffers = stored.savedOffers.map((s) => {
    const offer = getOffer(s.offerId);
    const tag = tagOf(db, userId, s.offerId);
    return { ...s, tag, link: offer && tag ? tagLink(offer, tag.code) : null };
  });
  const seen = new Set(stored.seenAlerts);
  const alerts = bookingAlerts(db.bookings.filter((b) => b.promoterId === userId), now.getTime()).filter((a) => !seen.has(a));
  return {
    user: { ...db.users[userId], role: career.role, totalEarnings: balance.earned },
    data: { ...stored, savedOffers, transactions, payouts, balance, career, alerts, team: teamOf(db, r, sales2, network, userId) }
  };
};
var splitForBooking = (db, r, b) => {
  if (b.status !== "done" || !b.completedAt || !b.finalAmount) return null;
  const month = monthOf(b.completedAt);
  const up = uplineOf(r, b.promoterId, month);
  const active = isActiveIn(r, b.promoterId, month);
  const friend = b.friendOf ? db.bookings.find((x) => x.number === b.friendOf) : void 0;
  const cashback = b.survey?.answers.visited === true;
  const s = splitSale(b.finalAmount, b.poolPercent ?? DEFAULT_POOL, { leader: !!up.leader && active, manager: !!up.manager && active, friend: !!friend, cashback });
  const name = (id) => id ? db.users[id]?.name ?? "" : "";
  const wait = "нет нормы продаж за месяц, у платформы";
  const later = "доход с команды идёт с Лидера, у платформы";
  const to = {
    seller: b.promoterName,
    leader: !up.leader ? "нет в цепочке, у платформы" : active ? name(up.leader) : wait,
    manager: !up.manager ? "нет в цепочке, у платформы" : active ? name(up.manager) : wait,
    friend: friend ? friend.clientName : "пришёл не от друга, у платформы",
    cashback: cashback ? b.clientName : "визит не подтверждён, у платформы",
    platform: "TinellHub",
    consultant: later,
    promoter: later
  };
  return { ...s, lines: s.lines.map((l) => ({ ...l, to: to[l.id] })) };
};

// src/services/offerForm.ts
var MIN_PRICE = 100;
var OFFER_IN_USE = "По этому офферу есть заявки. Удалить его нельзя: пропадут продажи и деньги промоутеров. Снимите его с каталога";
var MAX_CATEGORY = 30;
var parseNumber = (v) => v.trim() ? Number(v.replace(/\s/g, "").replace(",", ".")) : NaN;
var isHttpUrl = (v) => {
  try {
    return ["http:", "https:"].includes(new URL(v.trim()).protocol);
  } catch {
    return false;
  }
};
var isImageSource = (v) => /^data:image\/(jpeg|png|webp);base64,/.test(v) || isHttpUrl(v);
var validateOffer = (f) => {
  const price = parseNumber(f.priceUah);
  const pct = parseNumber(f.commissionPercent);
  return {
    title: f.title.trim().length < 2 ? "Укажите название" : null,
    category: f.category.trim().length > MAX_CATEGORY ? `Не длиннее ${MAX_CATEGORY} символов` : null,
    description: f.description.trim().length < 10 ? "Опишите оффер хотя бы одним предложением" : null,
    priceUah: !Number.isInteger(price) || price < MIN_PRICE ? `Укажите цену целым числом, от ${MIN_PRICE} грн` : null,
    commissionPercent: !(pct > 0 && pct <= 100) ? "Укажите процент от 1 до 100" : pct < 1 ? "Минимум 1%" : null,
    link: appLinkError(f.link),
    imageUrl: f.imageUrl.trim() && !isImageSource(f.imageUrl.trim()) ? "Ссылка на картинку должна начинаться с https://" : null
  };
};
var makeCode = (offers) => {
  const taken = new Set(offers.map((o) => o.code));
  let code = "";
  do {
    code = `P${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  } while (taken.has(code) || code.length < 6);
  return code;
};
var makeOfferRow = (f, offers, prev) => ({
  terms: "Комиссия начисляется после визита и полной оплаты клиентом.",
  geo: "",
  holdDays: 3,
  payoutType: "sale",
  isActive: true,
  ...prev ?? { id: uid("offer_"), code: makeCode(offers) },
  title: f.title.trim(),
  category: f.category.trim() || prev?.category || "Другое",
  description: f.description.trim(),
  priceUah: parseNumber(f.priceUah),
  commissionPercent: parseNumber(f.commissionPercent),
  link: normalizeLink(f.link),
  imageUrl: f.imageUrl.trim()
});

// src/lib/validation.ts
var digits = (v) => v.replace(/\D/g, "");
var luhn = (d) => [...d].reverse().reduce((s, c, i) => {
  const n = Number(c) * (i % 2 ? 2 : 1);
  return s + (n > 9 ? n - 9 : n);
}, 0) % 10 === 0;
var normalizeCard = digits;
var normalizeIban = (v) => v.replace(/\s/g, "").toUpperCase();
var validateCard = (v) => {
  const d = digits(v);
  if (!d) return "Укажите номер карты";
  if (d.length !== 16) return "В номере карты должно быть 16 цифр";
  return luhn(d) ? null : "Проверьте номер карты, в нём опечатка";
};
var validateIban = (v) => {
  const s = normalizeIban(v);
  if (!s) return "Укажите IBAN";
  if (!/^UA\d{27}$/.test(s)) return "IBAN должен начинаться с UA и содержать 27 цифр";
  const num3 = [...s.slice(4) + s.slice(0, 4)].map((c) => /\d/.test(c) ? c : String(c.charCodeAt(0) - 55)).join("");
  const mod = [...num3].reduce((r, c) => (r * 10 + Number(c)) % 97, 0);
  return mod === 1 ? null : "Проверьте IBAN, в нём опечатка";
};

// src/services/payout.ts
var checkPayout = (p, { balance, payouts }) => {
  const amount = Math.round(p.amount * 100) / 100;
  if (payouts.some((x) => x.status === "requested" || x.status === "processing")) throw new ApiError("Дождитесь решения по текущей заявке");
  if (!(amount >= PAYOUT_RULES.minAmount)) throw new ApiError(`Минимальная сумма вывода ${PAYOUT_RULES.minAmount} грн`);
  if (amount > balance.available) throw new ApiError("На балансе нет такой суммы");
  const bad = p.method === "card" ? validateCard(p.requisites) : validateIban(p.requisites);
  if (bad) throw new ApiError(bad);
  return { amount, requisites: p.method === "card" ? normalizeCard(p.requisites) : normalizeIban(p.requisites) };
};

// src/services/profile.ts
var profileFrom = (t) => ({
  name: [t.first_name, t.last_name].map((x) => x?.trim()).filter(Boolean).join(" ") || t.username || "Без имени",
  telegramUsername: t.username,
  photoUrl: t.photo_url?.startsWith("https://") ? t.photo_url : void 0
});

// src/services/views.ts
var summaryView = (db) => {
  const r = replayOf(db);
  const sales2 = allSales(db);
  const promoters = promotersOf(db);
  const kop2 = (list) => list.reduce((a, t) => a + Math.round(t.amount * 100), 0);
  const turnover = sales2.reduce((a, s) => a + s.check, 0);
  const pool = sales2.reduce((a, s) => a + Math.round(s.check * s.poolPercent), 0);
  const sellers = kop2(promoters.flatMap((u) => db.data[u.id].transactions));
  const network = kop2(promoters.flatMap((u) => networkTransactions(db, r, sales2, u.id)).filter((t) => t.status !== "waiting"));
  const clients = kop2(
    db.bookings.flatMap((b) => splitForBooking(db, r, b)?.lines.filter((l) => l.received && (l.id === "friend" || l.id === "cashback")) ?? [])
  );
  return {
    salesCount: sales2.length,
    turnover,
    pool: pool / 100,
    sellers: sellers / 100,
    network: network / 100,
    clients: clients / 100,
    platform: (pool - sellers - network - clients) / 100,
    review: db.bookings.filter(needsReview).length,
    payoutsWaiting: db.payouts.filter((p) => p.status === "requested" || p.status === "processing").length
  };
};
var bookingsView = (db) => {
  const r = replayOf(db);
  return db.bookings.map((booking) => ({ booking, split: splitForBooking(db, r, booking) }));
};
var payoutsView = (db) => {
  const frozen = new Set(Object.values(db.tags).filter((t) => t.frozen).map((t) => t.userId));
  return db.payouts.map((p) => ({ ...p, hasFrozen: frozen.has(p.userId) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
};
var tagsView = (db) => {
  const weight = (t) => t.status === "blocked" || t.frozen ? 2 : t.status === "paused" || t.warnings ? 1 : 0;
  return Object.values(db.tags).map((tag) => ({
    tag,
    userName: db.users[tag.userId]?.name ?? "",
    offerTitle: getOffer(tag.offerId)?.title ?? tag.offerId,
    earned: (db.data[tag.userId]?.transactions ?? []).filter((t) => t.offerId === tag.offerId).reduce((a, t) => a + t.amount, 0),
    ...tagCounters(tag, db.data[tag.userId], db.bookings)
  })).sort((a, b) => weight(b.tag) - weight(a.tag) || b.clicks - a.clicks);
};
var promotersView = (db) => {
  const r = replayOf(db);
  return promotersOf(db).map((u) => ({
    user: { ...u, role: r.roleIn(u.id, r.current) },
    monthSales: r.salesIn(u.id, r.current),
    teamSize: r.children(u.id).length,
    mentorName: u.mentorId ? db.users[u.mentorId]?.name : void 0
  })).sort((a, b) => roleIndex(b.user.role) - roleIndex(a.user.role) || b.monthSales - a.monthSales);
};

// server/errors.ts
var HttpError = class extends ApiError {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
};
var sessionError = (message) => new HttpError(401, message);

// server/auth.ts
var enc = new TextEncoder();
var INIT_DATA_TTL = 24 * 3600;
var SESSION_TTL = 24 * 3600;
var hmacKey = (secret, usage) => crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, [usage]);
var hmac = async (secret, data) => crypto.subtle.sign("HMAC", await hmacKey(secret, "sign"), enc.encode(data));
var fromHex = (s) => Uint8Array.from(s.match(/../g) ?? [], (x) => parseInt(x, 16));
var toHex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
var sha256 = async (s) => toHex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
var verifyInitData = async (initData, botToken2, now = Date.now()) => {
  const bad = sessionError("Telegram не подтвердил вход. Закройте хаб и откройте его заново");
  if (typeof initData !== "string" || !initData || initData.length > 8192) throw bad;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash") ?? "";
  if (!/^[0-9a-f]{64}$/.test(hash)) throw bad;
  params.delete("hash");
  const check = [...params].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = await hmac(enc.encode("WebAppData"), botToken2);
  if (!await crypto.subtle.verify("HMAC", await hmacKey(secret, "verify"), fromHex(hash), enc.encode(check))) throw bad;
  const age = now / 1e3 - Number(params.get("auth_date"));
  if (!(age > -300 && age < INIT_DATA_TTL)) throw sessionError("Вход устарел. Закройте хаб и откройте его заново");
  const user = JSON.parse(params.get("user") ?? "null");
  if (!user || !Number.isSafeInteger(user.id) || user.is_bot) throw bad;
  return user;
};
var sessionSecret = (botToken2) => hmac(enc.encode("TinellHubSession"), botToken2);
var signSession = async (s, botToken2, now = Date.now()) => {
  const body = `${s.kind}.${s.telegramId}.${Math.floor(now / 1e3) + SESSION_TTL}`;
  return `${body}.${toHex(await hmac(await sessionSecret(botToken2), body))}`;
};
var readSessionToken = async (token, botToken2, now = Date.now()) => {
  const m = /^((promoter|admin)\.(\d{1,16})\.(\d{1,12}))\.([0-9a-f]{64})$/.exec(token);
  const ok = m && await crypto.subtle.verify("HMAC", await hmacKey(await sessionSecret(botToken2), "verify"), fromHex(m[5]), enc.encode(m[1]));
  if (!ok || Number(m[4]) * 1e3 < now) throw sessionError("Сессия истекла. Закройте хаб и откройте его заново");
  return { kind: m[2], telegramId: Number(m[3]) };
};

// server/bookings.ts
var money = (v, name, min = 0.01) => {
  const n = typeof v === "number" ? Math.round(v * 100) / 100 : NaN;
  if (!(n >= min && n <= 1e8)) throw new ApiError(`${name}: укажите сумму числом`);
  return n;
};
var completeBooking = async (tx, id, finalAmount) => {
  const [b] = await tx`select * from public.bookings where id = ${id} for update`;
  if (!b) throw new HttpError(404, "Заявка не найдена");
  if (b.status === "done") throw new HttpError(409, "Заявка уже завершена");
  if (finalAmount < Number(b.prepayment)) throw new ApiError("Итоговая сумма не может быть меньше предоплаты");
  const [done] = await tx`
    update public.bookings set status = 'done', final_amount = ${finalAmount}, commission = ${shareAmount(finalAmount, Number(b.pool_percent), "seller")},
      confirmed_at = coalesce(confirmed_at, now()), completed_at = now()
    where id = ${id} returning *`;
  return done;
};

// src/services/userData.ts
var emptyUserData = () => ({
  savedOffers: [],
  transactions: [],
  dailyStats: [],
  settings: { notifications: true, haptics: true }
});

// server/load.ts
var iso = (d) => d?.toISOString();
var num2 = (v) => v === null ? void 0 : Number(v);
var toUser = (r) => ({
  id: r.id,
  kind: "promoter",
  name: r.name,
  role: "promoter",
  totalEarnings: 0,
  referralCode: r.referral_code,
  mentorId: r.mentor_id ?? void 0,
  telegramId: Number(r.telegram_id),
  telegramUsername: r.telegram_username ?? void 0,
  photoUrl: r.photo_url ?? void 0,
  createdAt: iso(r.created_at)
});
var toOfferRow = (r) => ({
  id: r.id,
  title: r.title,
  category: r.category,
  description: r.description,
  terms: r.terms,
  visitPhrase: r.visit_phrase ?? void 0,
  priceUah: Number(r.price_uah),
  commissionPercent: Number(r.commission_percent),
  imageUrl: r.image_url ?? "",
  link: r.link,
  code: r.code,
  geo: r.geo,
  holdDays: r.hold_days,
  payoutType: r.payout_type,
  isActive: r.is_active
});
var toTag = (r) => ({
  code: r.code,
  userId: r.promoter_id,
  offerId: r.offer_id,
  status: r.status,
  frozen: r.frozen,
  warnings: r.warnings,
  reason: r.reason ?? void 0,
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at)
});
var toBooking = (r) => ({
  id: r.id,
  number: r.number,
  offerId: r.offer_id,
  offerTitle: r.offer_title,
  promoterId: r.promoter_id,
  promoterName: r.promoter_name ?? "",
  tagCode: r.tag_code,
  clientName: r.client_name,
  clientPhone: r.client_phone,
  comment: r.comment ?? void 0,
  visitAt: iso(r.visit_at),
  total: Number(r.total),
  prepayment: Number(r.prepayment),
  finalAmount: num2(r.final_amount),
  status: r.status,
  poolPercent: Number(r.pool_percent),
  commission: num2(r.commission),
  createdAt: iso(r.created_at),
  confirmedAt: iso(r.confirmed_at),
  completedAt: iso(r.completed_at),
  survey: r.survey ?? void 0,
  reviewedAt: iso(r.reviewed_at)
});
var toPayout = (r) => ({
  id: r.id,
  number: r.number,
  userId: r.promoter_id,
  userName: r.user_name ?? "",
  amount: Number(r.amount),
  method: r.method,
  requisites: r.requisites,
  status: r.status,
  reason: r.reason ?? void 0,
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at)
});
var loadDb = async (sql2, promoterId) => {
  const mine = promoterId ? sql2`p.id = ${promoterId}` : sql2`true`;
  const [people, offers, sales2, tags, bookings, payouts, clicks] = await Promise.all([
    sql2`select * from public.promoters order by created_at, id`,
    // картинки в расчётах не нужны, а весят больше всего остального
    sql2`select id, title, category, description, terms, visit_phrase, price_uah, commission_percent, link, code, geo, hold_days, payout_type, is_active
        from public.offers order by created_at desc`,
    sql2`select id, number, promoter_id, offer_id, offer_title, commission, final_amount, pool_percent, completed_at
        from public.bookings where status = 'done' order by completed_at desc`,
    sql2`select t.* from public.tags t join public.promoters p on p.id = t.promoter_id where ${mine}`,
    sql2`select b.*, p.name as promoter_name from public.bookings b join public.promoters p on p.id = b.promoter_id where ${mine} order by b.created_at desc`,
    sql2`select o.*, p.name as user_name from public.payouts o join public.promoters p on p.id = o.promoter_id where ${mine}`,
    sql2`select t.promoter_id, t.offer_id, to_char(e.created_at at time zone 'Europe/Kyiv', 'YYYY-MM-DD') as date, count(*)::int as clicks
        from public.events e join public.tags t on t.code = e.tag_code join public.promoters p on p.id = t.promoter_id
        where e.type = 'open' and ${mine} group by 1, 2, 3`
  ]);
  const db = { version: 4, users: {}, data: {}, bookings: bookings.map(toBooking), payouts: payouts.map(toPayout), offers: offers.map(toOfferRow), offerEdits: {}, tags: {} };
  for (const p of people) {
    db.users[p.id] = toUser(p);
    db.data[p.id] = { ...emptyUserData(), settings: p.settings, seenAlerts: p.seen_alerts, tourDone: p.tour_done };
  }
  for (const s of sales2)
    db.data[s.promoter_id].transactions.push({
      id: `tx_${s.id}`,
      kind: "sale",
      offerId: s.offer_id,
      offerTitle: s.offer_title,
      amount: Number(s.commission),
      check: Number(s.final_amount),
      poolPercent: Number(s.pool_percent),
      status: "pending",
      createdAt: iso(s.completed_at),
      bookingNumber: s.number
    });
  for (const c of clicks) db.data[c.promoter_id].dailyStats.push({ date: c.date, offerId: c.offer_id, clicks: c.clicks });
  for (const t of tags) {
    db.tags[`${t.promoter_id}:${t.offer_id}`] = toTag(t);
    if (!t.saved_at) continue;
    const { transactions, dailyStats, savedOffers } = db.data[t.promoter_id];
    const own = transactions.filter((x) => x.offerId === t.offer_id);
    savedOffers.push({
      offerId: t.offer_id,
      savedAt: iso(t.saved_at),
      clicks: dailyStats.filter((d) => d.offerId === t.offer_id).reduce((a, d) => a + d.clicks, 0),
      conversions: own.length,
      earned: own.reduce((a, x) => a + Math.round(x.amount * 100), 0) / 100
    });
  }
  Object.values(db.data).forEach((d) => d.savedOffers.sort((a, b) => b.savedAt.localeCompare(a.savedAt)));
  return db;
};
var compute = (db, fn) => fn(setServerDb(db));

// server/api.ts
var str2 = (v, max = 200) => {
  if (typeof v !== "string" || v.length > max) throw new ApiError("Неверный запрос");
  return v;
};
var uuid = (v) => {
  if (typeof v !== "string" || !/^[0-9a-f-]{36}$/.test(v)) throw new ApiError("Неверный запрос");
  return v;
};
var obj = (v) => {
  if (!v || typeof v !== "object") throw new ApiError("Неверный запрос");
  return v;
};
var reasonOf = (v, message) => {
  const s = str2(v, 500).trim();
  if (s.length < 3) throw new ApiError(message);
  return s;
};
var ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
var random = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ALPHABET[b % 32]).join("");
var promoterOf = async ({ sql: sql2, env, token }) => {
  const s = await readSessionToken(token, env.botToken);
  if (s.kind !== "promoter") throw new HttpError(403, "Нет доступа к этому разделу");
  const [row] = await sql2`select * from public.promoters where telegram_id = ${s.telegramId}`;
  if (!row) throw sessionError("Сессия истекла. Войдите снова");
  return toUser(row);
};
var isAdmin = async ({ sql: sql2, env }, telegramId) => env.adminIds.includes(telegramId) || (await sql2`select 1 from public.admins where telegram_id = ${telegramId}`).length > 0;
var requireAdmin = async (ctx) => {
  const s = await readSessionToken(ctx.token, ctx.env.botToken);
  if (s.kind !== "admin" || !await isAdmin(ctx, s.telegramId)) throw new HttpError(403, "Нет доступа к этому разделу");
};
var adminUser = (tg) => ({
  id: `admin_${tg.id}`,
  kind: "admin",
  ...profileFrom(tg),
  role: "promoter",
  totalEarnings: 0,
  referralCode: "",
  telegramId: tg.id,
  createdAt: (/* @__PURE__ */ new Date()).toISOString()
});
var viewOf = async (ctx, id) => compute(await loadDb(ctx.sql, id), (db) => buildView(db, id));
var dataOf = async (ctx, id) => (await viewOf(ctx, id)).data;
var updateProfile = async (sql2, tg) => {
  const p = profileFrom(tg);
  const [row] = await sql2`
    update public.promoters set name = ${p.name}, telegram_username = ${p.telegramUsername ?? null}, photo_url = ${p.photoUrl ?? null}
    where telegram_id = ${tg.id} returning id`;
  return row?.id;
};
var saveOffer = async (ctx, promoterId, offerId, savedAt) => {
  const [offer] = await ctx.sql`select code, is_active from public.offers where id = ${offerId}`;
  if (!offer) throw new ApiError("Оффер не найден");
  const saved = await ctx.sql`update public.tags set saved_at = coalesce(saved_at, ${savedAt}) where promoter_id = ${promoterId} and offer_id = ${offerId} returning code`;
  if (saved.length) return;
  if (!offer.is_active) throw new ApiError("Оффер приостановлен");
  const code = `${String(offer.code).toLowerCase().slice(0, 40)}_${random(8)}`;
  await ctx.sql`
    insert into public.tags (code, promoter_id, offer_id, saved_at) values (${code}, ${promoterId}, ${offerId}, ${savedAt})
    on conflict (promoter_id, offer_id) do update set saved_at = coalesce(tags.saved_at, excluded.saved_at)`;
};
var setPayout = async (ctx, id, from, status, reason = null) => {
  await requireAdmin(ctx);
  const [p] = await ctx.sql`
    update public.payouts set status = ${status}, reason = ${reason}, updated_at = now() where id = ${uuid(id)} and status in ${ctx.sql(from)} returning *`;
  if (!p) throw new ApiError("Статус этой выплаты уже изменился");
  return toPayout(p);
};
var bookingId = async (sql2, v) => {
  const [b] = await sql2`select id from public.bookings where id = ${uuid(v)}`;
  if (!b) throw new ApiError("Заявка не найдена");
  return b.id;
};
var methods = {
  "auth.loginPromoter": async (ctx, initData, inviteRef) => {
    const { sql: sql2, env } = ctx;
    const tg = await verifyInitData(initData, env.botToken);
    let id = await updateProfile(sql2, tg);
    if (!id) {
      const inviter = typeof inviteRef === "string" && inviteRef ? compute(await loadDb(sql2), (db) => findInviter(db, inviteRef)) : void 0;
      const p = profileFrom(tg);
      await sql2`
        insert into public.promoters (telegram_id, name, telegram_username, photo_url, referral_code, mentor_id)
        values (${tg.id}, ${p.name}, ${p.telegramUsername ?? null}, ${p.photoUrl ?? null}, ${`TH${random(8).toUpperCase()}`}, ${inviter?.id ?? null})
        on conflict (telegram_id) do nothing`;
      id = (await sql2`select id from public.promoters where telegram_id = ${tg.id}`)[0].id;
    }
    return { token: await signSession({ kind: "promoter", telegramId: tg.id }, env.botToken), user: (await viewOf(ctx, id)).user };
  },
  "auth.loginAdmin": async (ctx, initData) => {
    const { env } = ctx;
    const tg = await verifyInitData(initData, env.botToken);
    if (!await isAdmin(ctx, tg.id)) throw new HttpError(403, `Ваш Telegram ID ${tg.id}, прав админа нет`);
    return { token: await signSession({ kind: "admin", telegramId: tg.id }, env.botToken), user: adminUser(tg) };
  },
  /** Только для кнопки на стартовом экране. Сами права проверяет requireAdmin в каждом методе админки */
  "auth.isAdmin": async (ctx, initData) => isAdmin(ctx, (await verifyInitData(initData, ctx.env.botToken)).id),
  "auth.inviter": async ({ sql: sql2, env }, initData, ref) => {
    await verifyInitData(initData, env.botToken);
    const code = str2(ref, 40);
    return compute(await loadDb(sql2), (db) => findInviter(db, code))?.name ?? null;
  },
  "auth.me": async (ctx, initData) => {
    const tg = await verifyInitData(initData, ctx.env.botToken);
    const s = await readSessionToken(ctx.token, ctx.env.botToken);
    if (s.telegramId !== tg.id) return null;
    if (s.kind === "admin") return await isAdmin(ctx, tg.id) ? adminUser(tg) : null;
    const id = await updateProfile(ctx.sql, tg);
    return id ? (await viewOf(ctx, id)).user : null;
  },
  "offers.list": async (ctx) => {
    await readSessionToken(ctx.token, ctx.env.botToken);
    return (await ctx.sql`select * from public.offers order by created_at desc`).map(toOfferRow);
  },
  "me.load": async (ctx) => viewOf(ctx, (await promoterOf(ctx)).id),
  "me.updateSettings": async (ctx, patch) => {
    const { id } = await promoterOf(ctx);
    const clean = Object.fromEntries(Object.entries(obj(patch)).filter(([k, v]) => ["notifications", "haptics"].includes(k) && typeof v === "boolean"));
    await ctx.sql`update public.promoters set settings = settings || ${ctx.sql.json(clean)} where id = ${id}`;
    return dataOf(ctx, id);
  },
  "me.markAlertsSeen": async (ctx) => {
    const { id } = await promoterOf(ctx);
    const seen = compute(await loadDb(ctx.sql, id), (db) => bookingAlerts(db.bookings));
    await ctx.sql`update public.promoters set seen_alerts = ${seen} where id = ${id}`;
    return dataOf(ctx, id);
  },
  "me.markTourDone": async (ctx) => {
    const { id } = await promoterOf(ctx);
    await ctx.sql`update public.promoters set tour_done = true where id = ${id}`;
    return dataOf(ctx, id);
  },
  "me.requestPayout": async (ctx, request) => {
    const { id } = await promoterOf(ctx);
    const r = obj(request);
    const amount = money(r.amount, "Сумма");
    const method = r.method === "iban" ? "iban" : "card";
    const raw2 = str2(r.requisites, 60);
    await ctx.sql.begin(async (tx) => {
      await tx`select id from public.promoters where id = ${id} for update`;
      const p = compute(await loadDb(tx, id), (db) => checkPayout({ amount, method, requisites: raw2 }, buildView(db, id).data));
      await tx`insert into public.payouts (promoter_id, amount, method, requisites) values (${id}, ${p.amount}, ${method}, ${p.requisites})`;
    });
    return dataOf(ctx, id);
  },
  "folder.save": async (ctx, offerId) => {
    const { id } = await promoterOf(ctx);
    await saveOffer(ctx, id, str2(offerId), /* @__PURE__ */ new Date());
    return dataOf(ctx, id);
  },
  "folder.remove": async (ctx, offerId) => {
    const { id } = await promoterOf(ctx);
    await ctx.sql`update public.tags set saved_at = null where promoter_id = ${id} and offer_id = ${str2(offerId)}`;
    return dataOf(ctx, id);
  },
  "folder.restore": async (ctx, saved) => {
    const { id } = await promoterOf(ctx);
    const s = obj(saved);
    const at = new Date(str2(s.savedAt));
    await saveOffer(ctx, id, str2(s.offerId), at.getTime() < Date.now() ? at : /* @__PURE__ */ new Date());
    return dataOf(ctx, id);
  },
  "bookings.mine": async (ctx) => {
    const { id, name } = await promoterOf(ctx);
    return (await ctx.sql`select * from public.bookings where promoter_id = ${id} order by created_at desc`).map((b) => ({ ...toBooking(b), promoterName: name }));
  },
  "bookings.confirmPrepayment": async (ctx, id) => {
    await requireAdmin(ctx);
    const [b] = await ctx.sql`update public.bookings set status = 'in_work', confirmed_at = now() where id = ${uuid(id)} and status = 'waiting' returning *`;
    if (!b) throw new ApiError("Предоплата по этой заявке уже подтверждена");
    return toBooking(b);
  },
  "bookings.complete": async (ctx, id, finalAmount) => {
    await requireAdmin(ctx);
    const sum2 = money(finalAmount, "Итоговая сумма");
    return ctx.sql.begin(async (tx) => {
      const [b] = await tx`select status from public.bookings where id = ${await bookingId(tx, id)} for update`;
      if (b.status === "waiting") throw new ApiError("Сначала подтвердите предоплату");
      return toBooking(await completeBooking(tx, uuid(id), sum2));
    });
  },
  "admin.summary": async (ctx) => {
    await requireAdmin(ctx);
    return compute(await loadDb(ctx.sql), summaryView);
  },
  "admin.bookings": async (ctx) => {
    await requireAdmin(ctx);
    return compute(await loadDb(ctx.sql), bookingsView);
  },
  "admin.markReviewed": async (ctx, id) => {
    await requireAdmin(ctx);
    await ctx.sql`update public.bookings set reviewed_at = now() where id = ${await bookingId(ctx.sql, id)}`;
  },
  "admin.payouts": async (ctx) => {
    await requireAdmin(ctx);
    return compute(await loadDb(ctx.sql), payoutsView);
  },
  "admin.takePayout": (ctx, id) => setPayout(ctx, id, ["requested"], "processing"),
  "admin.markPaid": (ctx, id) => setPayout(ctx, id, ["processing"], "paid"),
  "admin.rejectPayout": (ctx, id, reason) => setPayout(ctx, id, ["requested", "processing"], "rejected", reasonOf(reason, "Напишите причину отказа")),
  "admin.tags": async (ctx) => {
    await requireAdmin(ctx);
    return compute(await loadDb(ctx.sql), tagsView);
  },
  "admin.updateTag": async (ctx, code, patch) => {
    await requireAdmin(ctx);
    const p = obj(patch);
    const status = str2(p.status);
    const frozen = p.frozen === true;
    if (!["active", "paused", "blocked"].includes(status)) throw new ApiError("Неверный запрос");
    const reason = status !== "active" || frozen ? reasonOf(p.reason, "Напишите причину, её увидит промоутер") : str2(p.reason ?? "", 500).trim() || null;
    const [t] = await ctx.sql`update public.tags set status = ${status}, frozen = ${frozen}, reason = ${reason}, updated_at = now() where code = ${str2(code)} returning *`;
    if (!t) throw new ApiError("Метка не найдена");
    return toTag(t);
  },
  "admin.warnTag": async (ctx, code, reason) => {
    await requireAdmin(ctx);
    const [t] = await ctx.sql`
      update public.tags set warnings = warnings + 1, reason = ${reasonOf(reason, "Напишите причину, её увидит промоутер")}, updated_at = now() where code = ${str2(code)} returning *`;
    if (!t) throw new ApiError("Метка не найдена");
    return toTag(t);
  },
  "admin.saveOffer": async (ctx, input, id) => {
    await requireAdmin(ctx);
    const f = obj(input);
    const form = {
      title: str2(f.title, 60),
      category: str2(f.category ?? "", 60),
      description: str2(f.description, 400),
      priceUah: str2(f.priceUah, 20),
      commissionPercent: str2(f.commissionPercent, 20),
      link: str2(f.link, 300),
      imageUrl: str2(f.imageUrl, 6e5)
    };
    const bad = Object.values(validateOffer(form)).find(Boolean);
    if (bad) throw new ApiError(bad);
    if (id === void 0 || id === null) {
      const o2 = makeOfferRow(form, []);
      const code = `p${random(5)}`.toUpperCase();
      const [row2] = await ctx.sql`
        insert into public.offers (id, title, category, description, terms, price_uah, commission_percent, image_url, link, code, geo, hold_days, payout_type)
        values (${o2.id}, ${o2.title}, ${o2.category}, ${o2.description}, ${o2.terms}, ${o2.priceUah}, ${o2.commissionPercent}, ${o2.imageUrl}, ${o2.link}, ${code}, ${o2.geo}, ${o2.holdDays}, ${o2.payoutType})
        returning *`;
      return toOfferRow(row2);
    }
    const [prev] = await ctx.sql`select * from public.offers where id = ${str2(id)}`;
    if (!prev) throw new ApiError("Оффер не найден");
    const o = makeOfferRow(form, [], toOfferRow(prev));
    const [row] = await ctx.sql`
      update public.offers set title = ${o.title}, category = ${o.category}, description = ${o.description}, price_uah = ${o.priceUah}, commission_percent = ${o.commissionPercent},
        link = ${o.link}, image_url = ${o.imageUrl}, updated_at = now() where id = ${prev.id} returning *`;
    return toOfferRow(row);
  },
  "admin.setOfferActive": async (ctx, id, isActive) => {
    await requireAdmin(ctx);
    await ctx.sql`update public.offers set is_active = ${isActive === true}, updated_at = now() where id = ${str2(id)}`;
  },
  /** Насовсем удаляется только оффер без заявок: на них держатся комиссии, ранги и выплаты */
  "admin.deleteOffer": async (ctx, id) => {
    await requireAdmin(ctx);
    await ctx.sql.begin(async (tx) => {
      const [offer] = await tx`select id from public.offers where id = ${str2(id)} for update`;
      if (!offer) throw new ApiError("Оффер не найден");
      const [used] = await tx`select 1 from public.bookings where offer_id = ${offer.id} limit 1`;
      if (used) throw new HttpError(409, OFFER_IN_USE);
      await tx`delete from public.events where offer_id = ${offer.id}`;
      await tx`delete from public.tags where offer_id = ${offer.id}`;
      await tx`delete from public.offers where id = ${offer.id}`;
    });
  },
  "admin.issueOfferKey": async (ctx, offerId) => {
    await requireAdmin(ctx);
    const [offer] = await ctx.sql`select id from public.offers where id = ${str2(offerId)}`;
    if (!offer) throw new ApiError("Оффер не найден");
    const key = `thp_${random(40)}`;
    const hash = await sha256(key);
    await ctx.sql`insert into public.offer_keys (offer_id, key_hash) values (${offer.id}, ${hash}) on conflict (offer_id) do update set key_hash = excluded.key_hash, created_at = now()`;
    return key;
  },
  "admin.promoters": async (ctx) => {
    await requireAdmin(ctx);
    return compute(await loadDb(ctx.sql), promotersView);
  },
  "admin.promoter": async (ctx, id) => {
    await requireAdmin(ctx);
    const [p] = await ctx.sql`select id from public.promoters where id = ${uuid(id)}`;
    if (!p) throw new ApiError("Промоутер не найден");
    return viewOf(ctx, p.id);
  }
};

// server/partner.ts
var text = (v, name, max, required = true) => {
  const s = typeof v === "string" || typeof v === "number" ? String(v).trim() : "";
  if (required && !s || s.length > max) throw new ApiError(`${name}: нужна строка до ${max} символов`);
  return s;
};
var handlePartner = async (sql2, key, body) => {
  const [auth] = key ? await sql2`select offer_id from public.offer_keys where key_hash = ${await sha256(key)}` : [];
  if (!auth) throw new HttpError(401, "Неверный ключ партнёра");
  const offerId = auth.offer_id;
  const activeTag = async () => {
    const code = text(body.code, "code", 64);
    const [tag] = await sql2`select * from public.tags where code = ${code} and offer_id = ${offerId}`;
    if (!tag) throw new HttpError(404, "Метка не найдена у этого оффера");
    if (tag.status !== "active") throw new HttpError(409, "Метка отключена, заявки по ней не принимаются");
    return tag;
  };
  const externalId = () => text(body.externalId, "externalId", 100);
  if (body.type === "open") {
    const tag = await activeTag();
    const visitor = text(body.visitor, "visitor", 100, false) || null;
    const added = await sql2`insert into public.events (type, offer_id, tag_code, visitor) values ('open', ${offerId}, ${tag.code}, ${visitor}) on conflict do nothing returning id`;
    return { ok: true, counted: added.length > 0 };
  }
  if (body.type === "booking") {
    const ext = externalId();
    const [same] = await sql2`select number, status from public.bookings where offer_id = ${offerId} and external_id = ${ext}`;
    if (same) return { ok: true, duplicate: true, number: same.number, status: same.status };
    const tag = await activeTag();
    const total = money(body.total, "total");
    const prepayment = money(body.prepayment ?? 0, "prepayment", 0);
    if (prepayment > total) throw new ApiError("prepayment: больше полной суммы");
    const visitAt = body.visitAt === void 0 ? /* @__PURE__ */ new Date() : new Date(text(body.visitAt, "visitAt", 40));
    if (Number.isNaN(visitAt.getTime())) throw new ApiError("visitAt: нужна дата в формате ISO, например 2026-12-31T15:00:00+02:00");
    const client = text(body.clientName, "clientName", 100);
    const phone = text(body.clientPhone, "clientPhone", 30, false);
    const comment = text(body.comment, "comment", 500, false) || null;
    return sql2.begin(async (tx) => {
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
  if (body.type !== "prepaid" && body.type !== "completed" && body.type !== "survey") throw new ApiError("type: open, booking, prepaid, completed или survey");
  const type = body.type;
  return sql2.begin(async (tx) => {
    const [b] = await tx`select * from public.bookings where offer_id = ${offerId} and external_id = ${externalId()} for update`;
    if (!b) throw new HttpError(404, "Заявка не найдена, сначала пришлите booking");
    let status = b.status;
    if (type === "prepaid") {
      if (status !== "waiting") return { ok: true, duplicate: true, number: b.number, status };
      status = "in_work";
      await tx`update public.bookings set status = 'in_work', confirmed_at = now() where id = ${b.id}`;
    } else if (type === "completed") {
      if (status === "done") return { ok: true, duplicate: true, number: b.number, status };
      status = (await completeBooking(tx, b.id, money(body.finalAmount, "finalAmount"))).status;
    } else {
      const raw2 = body.answers ?? {};
      const answers = Object.fromEntries(SURVEY.questions.map((q) => [q.id, raw2[q.id]]).filter(([, v]) => typeof v === "boolean"));
      if (!Object.keys(answers).length) throw new ApiError(`answers: ответы true или false на вопросы ${SURVEY.questions.map((q) => q.id).join(", ")}`);
      const survey = {
        answers: { ...b.survey?.answers ?? {}, ...answers },
        askedRest: body.askedRest === void 0 ? b.survey?.askedRest : money(body.askedRest, "askedRest", 0),
        answeredAt: (/* @__PURE__ */ new Date()).toISOString(),
        finished: body.finished === true || b.survey?.finished === true
      };
      await tx`update public.bookings set survey = ${tx.json(survey)} where id = ${b.id}`;
    }
    await tx`insert into public.events (type, offer_id, tag_code, booking_id) values (${type}, ${offerId}, ${b.tag_code}, ${b.id})`;
    return { ok: true, number: b.number, status };
  });
};

// server/handler.ts
var CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, x-hub-session", "Access-Control-Max-Age": "86400" };
var MAX_BODY = 1e6;
var json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
var createHandler = (sql2, env) => async (req) => {
  const partner = /\/partner\/?$/.test(new URL(req.url).pathname);
  const headers = partner ? {} : CORS;
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return json({ error: "Нужен POST" }, 405, headers);
  try {
    const text2 = await req.text();
    if (text2.length > MAX_BODY) throw new HttpError(413, "Слишком большой запрос");
    let body = null;
    try {
      body = JSON.parse(text2);
    } catch {
    }
    if (!body || typeof body !== "object") throw new ApiError("Нужен JSON");
    if (partner) return json(await handlePartner(sql2, req.headers.get("x-partner-key"), body));
    const name = String(body.method);
    const method = Object.hasOwn(methods, name) ? methods[name] : void 0;
    if (!method) throw new HttpError(404, "Неизвестный метод");
    const result = await method({ sql: sql2, env, token: req.headers.get("x-hub-session") ?? "" }, ...Array.isArray(body.args) ? body.args : []);
    return json({ result }, 200, headers);
  } catch (e) {
    if (e instanceof ApiError) return json({ error: e.message }, e instanceof HttpError ? e.status : 400, headers);
    console.error(e);
    return json({ error: "Ошибка сервера. Попробуйте ещё раз" }, 500, headers);
  }
};

// server/main.ts
var botToken = Deno.env.get("TELEGRAM_BOT_TOKEN")?.trim() ?? "";
var adminIds = (Deno.env.get("ADMIN_TELEGRAM_IDS") ?? "").split(/[\s,]+/).filter(Boolean).map(Number);
var sql = postgres(Deno.env.get("SUPABASE_DB_URL"), { prepare: false, max: 3, idle_timeout: 20 });
var handler = createHandler(sql, { botToken, adminIds });
Deno.serve((req) => {
  if (botToken) return handler(req);
  console.error("Не задан секрет TELEGRAM_BOT_TOKEN");
  return Promise.resolve(new Response(JSON.stringify({ error: "Сервер не настроен" }), { status: 503, headers: { "Access-Control-Allow-Origin": "*", "Content-Type": "application/json" } }));
});
