// Значки: общий список для приложения, сервера и бота. Выдаёт значки только сервер (server/badges.ts).
//
// Обычный значок даётся один раз («Первый юнит»). Повторяющийся (repeatable) можно получать снова и снова,
// рядом виден счётчик ×N. Набрав нужное число раз, он превращается в секретный значок (evolves) —
// сколько раз нужно, ученику не показываем. Секретные значки — одноразовые, за них дают монеты.

export type Lang = 'uz' | 'ru';

export type BadgeId =
  | 'first_step'
  | 'first_unit'
  | 'half_book'
  | 'book'
  | 'vocab'
  | 'sniper'
  | 'speller'
  | 'fixer'
  | 'first_review'
  | 'on_time'
  | 'first_closed'
  | 'scholar'
  | 'streak'
  | 'steady'
  | 'brave'
  | 'owl'
  | 'early_bird'
  | 'lightning'
  | 'weekend'
  | 'comeback'
  // секретные
  | 'marksman'
  | 'pen_master'
  | 'fix_master'
  | 'clockwork'
  | 'professor'
  | 'iron_will'
  | 'fearless'
  | 'night_guard'
  | 'dawn'
  | 'hurricane'
  | 'weekend_king';

export type BadgeGroup = 'study' | 'reviews' | 'streak' | 'fun' | 'secret';

export interface BadgeDef {
  id: BadgeId;
  emoji: string;
  group: BadgeGroup;
  name: Record<Lang, string>;
  /** Как получить. */
  hint: Record<Lang, string>;
  /** Можно получать много раз. */
  repeatable?: boolean;
  /** Ступени: слова, дни подряд, номера книг. */
  tiers?: number[];
  /** Превращение в секретный значок: после стольких раз (у «Грамотея» — ступени 🥇). */
  evolves?: { to: BadgeId; after: number; tier?: number };
  /** Монеты за одноразовый значок (у ступенчатых — за каждую ступень). */
  coins?: number | Record<number, number>;
}

const BOOKS = [1, 2, 3, 4, 5, 6];

export const BADGES: BadgeDef[] = [
  // ---------- Учёба ----------
  {
    id: 'first_step',
    emoji: '🌱',
    group: 'study',
    name: { ru: 'Первый шаг', uz: 'Birinchi qadam' },
    hint: { ru: 'Выучить первые 5 слов', uz: "Birinchi 5 ta so'zni o'rganish" },
    coins: 2,
  },
  {
    id: 'first_unit',
    emoji: '📘',
    group: 'study',
    name: { ru: 'Первый юнит', uz: 'Birinchi unit' },
    hint: { ru: 'Выучить первый юнит', uz: "Birinchi unitni o'rganish" },
    coins: 5,
  },
  {
    id: 'half_book',
    emoji: '📖',
    group: 'study',
    name: { ru: 'Полкниги', uz: 'Yarim kitob' },
    hint: { ru: 'Выучить 15 юнитов одной книги', uz: "Bitta kitobning 15 ta unitini o'rganish" },
    tiers: BOOKS,
    coins: 15,
  },
  {
    id: 'book',
    emoji: '📚',
    group: 'study',
    name: { ru: 'Книга', uz: 'Kitob' },
    hint: { ru: 'Выучить все 30 юнитов книги', uz: "Kitobning barcha 30 ta unitini o'rganish" },
    tiers: BOOKS,
    coins: 30,
  },
  {
    id: 'vocab',
    emoji: '🔤',
    group: 'study',
    name: { ru: 'Словарь', uz: "Lug'at" },
    hint: { ru: 'Выучить 100, 500, 1 000 и 3 600 слов', uz: "100, 500, 1 000 va 3 600 ta so'z o'rganish" },
    tiers: [100, 500, 1000, 3600],
    coins: { 100: 5, 500: 15, 1000: 25, 3600: 100 },
  },
  {
    id: 'sniper',
    emoji: '🎯',
    group: 'study',
    name: { ru: 'Снайпер', uz: 'Mergan' },
    hint: { ru: 'Выучить новый юнит без единой ошибки', uz: "Yangi unitni bitta ham xatosiz o'rganish" },
    repeatable: true,
    evolves: { to: 'marksman', after: 5 },
  },
  {
    id: 'speller',
    emoji: '✍️',
    group: 'study',
    name: { ru: 'Грамотей', uz: 'Savodxon' },
    hint: {
      ru: 'В режиме «Писать слова» написать 10, 15 или 20 слов подряд без ошибок (можно открыть до 2 букв)',
      uz: "«So'zlarni yozish» rejimida 10, 15 yoki 20 ta so'zni ketma-ket xatosiz yozish (2 tagacha harf ochish mumkin)",
    },
    repeatable: true,
    tiers: [10, 15, 20],
    evolves: { to: 'pen_master', after: 10, tier: 20 },
  },
  {
    id: 'fixer',
    emoji: '🔄',
    group: 'study',
    name: { ru: 'Работа над ошибками', uz: 'Xatolar ustida ishlash' },
    hint: {
      ru: 'Пройти юнит заново и ошибиться меньше, чем в первый раз',
      uz: "Unitni qaytadan o'rganib, birinchi martadan kamroq xato qilish",
    },
    repeatable: true,
    evolves: { to: 'fix_master', after: 10 },
  },
  // ---------- Повторения ----------
  {
    id: 'first_review',
    emoji: '🧩',
    group: 'reviews',
    name: { ru: 'Первое повторение', uz: 'Birinchi takrorlash' },
    hint: { ru: 'Пройти первое повторение в боте', uz: 'Botda birinchi takrorlashni bajarish' },
    coins: 2,
  },
  {
    id: 'on_time',
    emoji: '⏰',
    group: 'reviews',
    name: { ru: 'Точно в срок', uz: 'Aynan vaqtida' },
    hint: { ru: 'Пройти повторение в тот день, на который оно назначено', uz: 'Takrorlashni belgilangan kuni bajarish' },
    repeatable: true,
    evolves: { to: 'clockwork', after: 15 },
  },
  {
    id: 'first_closed',
    emoji: '🏆',
    group: 'reviews',
    name: { ru: 'Первый закрытый юнит', uz: 'Birinchi yopilgan unit' },
    hint: { ru: 'Пройти все 5 повторений юнита', uz: 'Unitning barcha 5 ta takrorlashini bajarish' },
    coins: 5,
  },
  {
    id: 'scholar',
    emoji: '🧠',
    group: 'reviews',
    name: { ru: 'Отличник', uz: "A'lochi" },
    hint: { ru: '3 повторения подряд на 5 из 5', uz: 'Ketma-ket 3 ta takrorlashda 5 dan 5' },
    repeatable: true,
    evolves: { to: 'professor', after: 10 },
  },
  // ---------- Серия и цель ----------
  {
    id: 'streak',
    emoji: '🔥',
    group: 'streak',
    name: { ru: 'Серия', uz: 'Seriya' },
    hint: { ru: 'Учиться 3, 7, 14 и 30 дней подряд', uz: "3, 7, 14 va 30 kun ketma-ket o'qish" },
    repeatable: true,
    tiers: [3, 7, 14, 30],
  },
  {
    id: 'steady',
    emoji: '💪',
    group: 'streak',
    name: { ru: 'Упорный', uz: "Qat'iyatli" },
    hint: { ru: 'Выполнять цель дня 5 дней подряд', uz: 'Kunlik maqsadni 5 kun ketma-ket bajarish' },
    repeatable: true,
    evolves: { to: 'iron_will', after: 5 },
  },
  {
    id: 'brave',
    emoji: '🚀',
    group: 'streak',
    name: { ru: 'Смелый', uz: 'Jasur' },
    hint: { ru: 'Выполнить сильную цель 5 раз', uz: 'Kuchli maqsadni 5 marta bajarish' },
    repeatable: true,
    evolves: { to: 'fearless', after: 3 },
  },
  // ---------- Весёлые ----------
  {
    id: 'owl',
    emoji: '🦉',
    group: 'fun',
    name: { ru: 'Сова', uz: 'Boyqush' },
    hint: { ru: 'Учиться после 21:00', uz: "Soat 21:00 dan keyin o'qish" },
    repeatable: true,
    evolves: { to: 'night_guard', after: 15 },
  },
  {
    id: 'early_bird',
    emoji: '🐦',
    group: 'fun',
    name: { ru: 'Ранняя пташка', uz: 'Erta qush' },
    hint: { ru: 'Учиться до 8:00 утра', uz: "Ertalab soat 8:00 gacha o'qish" },
    repeatable: true,
    evolves: { to: 'dawn', after: 15 },
  },
  {
    id: 'lightning',
    emoji: '⚡',
    group: 'fun',
    name: { ru: 'Молния', uz: 'Chaqmoq' },
    hint: { ru: 'Выучить 3 новых юнита за один день', uz: "Bir kunda 3 ta yangi unit o'rganish" },
    repeatable: true,
    evolves: { to: 'hurricane', after: 5 },
  },
  {
    id: 'weekend',
    emoji: '📅',
    group: 'fun',
    name: { ru: 'Герой выходных', uz: 'Dam olish qahramoni' },
    hint: { ru: 'Учиться и в субботу, и в воскресенье', uz: "Shanba va yakshanba kunlari ham o'qish" },
    repeatable: true,
    evolves: { to: 'weekend_king', after: 10 },
  },
  {
    id: 'comeback',
    emoji: '🌈',
    group: 'fun',
    name: { ru: 'Возвращение', uz: 'Qaytish' },
    hint: {
      ru: 'Вернуться к учёбе после перерыва в неделю или больше',
      uz: "Bir hafta yoki undan ko'p tanaffusdan keyin o'qishga qaytish",
    },
    repeatable: true,
  },
  // ---------- Секретные: в них превращаются повторяющиеся значки ----------
  secret('marksman', '🏹', { ru: 'Меткий стрелок', uz: "Aniq o'qchi" }, 20),
  secret('pen_master', '🖋️', { ru: 'Мастер пера', uz: 'Qalam ustasi' }, 15),
  secret('fix_master', '🛠️', { ru: 'Мастер исправлений', uz: 'Tuzatish ustasi' }, 15),
  secret('clockwork', '⌚', { ru: 'Человек-часы', uz: 'Soat odam' }, 10),
  secret('professor', '🎓', { ru: 'Профессор', uz: 'Professor' }, 15),
  secret('iron_will', '🦾', { ru: 'Железная воля', uz: 'Temir iroda' }, 20),
  secret('fearless', '🌋', { ru: 'Бесстрашный', uz: "Qo'rqmas" }, 20),
  secret('night_guard', '🌌', { ru: 'Ночной страж', uz: 'Tungi qorovul' }, 10),
  secret('dawn', '🌅', { ru: 'Покоритель рассвета', uz: 'Tong zabtchisi' }, 10),
  secret('hurricane', '🌪️', { ru: 'Ураган', uz: "Bo'ron" }, 20),
  secret('weekend_king', '👑', { ru: 'Король выходных', uz: 'Dam olish qiroli' }, 15),
];

function secret(id: BadgeId, emoji: string, name: Record<Lang, string>, coins: number): BadgeDef {
  return { id, emoji, group: 'secret', name, hint: { ru: '', uz: '' }, coins };
}

const BY_ID = new Map(BADGES.map((badge) => [badge.id, badge]));

export function isBadgeId(value: unknown): value is BadgeId {
  return typeof value === 'string' && BY_ID.has(value as BadgeId);
}

export function badgeDef(id: BadgeId): BadgeDef {
  return BY_ID.get(id)!;
}

/** Из какого значка получается секретный. */
export function evolvedFrom(id: BadgeId): BadgeDef | undefined {
  return BADGES.find((badge) => badge.evolves?.to === id);
}

/** Монеты за значок (у ступенчатых — за ступень). */
export function badgeCoins(def: BadgeDef, tier: number | null): number {
  if (typeof def.coins === 'number') return def.coins;
  return (def.coins && tier !== null ? def.coins[tier] : 0) ?? 0;
}

const SPELLER_MEDALS: Record<number, string> = { 10: '🥉', 15: '🥈', 20: '🥇' };

/** Подпись ступени: «Essential 2», «500 слов», «🥇 20», «7 дней». */
export function tierLabel(id: BadgeId, tier: number, lang: Lang): string {
  switch (id) {
    case 'half_book':
    case 'book':
      return `Essential ${tier}`;
    case 'vocab':
      return lang === 'ru' ? `${tier} слов` : `${tier} ta so'z`;
    case 'speller':
      return `${SPELLER_MEDALS[tier] ?? ''} ${tier}`.trim();
    case 'streak':
      return lang === 'ru' ? `${tier} ${tier === 3 ? 'дня' : 'дней'}` : `${tier} kun`;
    default:
      return String(tier);
  }
}

/** Название значка со ступенью: «🔥 Серия · 7 дней». */
export function badgeTitle(id: BadgeId, tier: number | null, lang: Lang): string {
  const def = badgeDef(id);
  const base = `${def.emoji} ${def.name[lang]}`;
  return tier === null ? base : `${base} · ${tierLabel(id, tier, lang)}`;
}

/** Значок, который ученик только что получил. */
export interface NewBadge {
  id: BadgeId;
  tier: number | null;
  /** Сколько раз получен (у повторяющихся; у одноразовых — 1). */
  count: number;
  /** Секретный значок: из какого он получился. */
  from?: BadgeId;
}

/** Значок в коллекции ученика: одна строка на значок и ступень. */
export interface EarnedBadge {
  id: BadgeId;
  tier: number | null;
  count: number;
  /** Когда получен первый и последний раз (ISO). */
  firstAt: string;
  lastAt: string;
}
