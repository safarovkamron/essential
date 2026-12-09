import {
  badgeCoins,
  badgeDef,
  isBadgeId,
  type BadgeId,
  type EarnedBadge,
  type NewBadge,
} from '../shared/badges.js';
import { addDays, hourInTashkent, todayInTashkent, weekday } from '../shared/schedule.js';
import { countRewards, give, type Id, type Query, type Tx } from './ledger.js';
import { ACTIVE_DAY_WORDS, type Streak } from './streak.js';

// Значки: когда и за что их выдавать. Названия и условия — в shared/badges.ts.
// Значок хранится в таблице rewards с ключом badge:<значок>:<ступень>:<номер>.
// Номер делает повторяющийся значок уникальным (например, день для «Совы»), поэтому дважды за одно не дают.

/** «Отличник»: столько повторений подряд на 5 из 5. */
export const SCHOLAR_IN_A_ROW = 3;
/** «Упорный»: цель дня столько дней подряд. */
export const STEADY_DAYS = 5;
/** «Смелый»: сильная цель столько раз. Сильную цель видно по бонусу +20 ⭐. */
export const BRAVE_GOALS = 5;
const STRONG_GOAL_BONUS = 20;
/** «Грамотей»: слово засчитывается, если открыто не больше стольких букв подсказкой. */
export const SPELLER_MAX_HINTS = 2;
/** «Молния»: столько новых юнитов за день. */
export const LIGHTNING_UNITS = 3;
/** «Возвращение»: перерыв не меньше стольких дней. */
export const COMEBACK_DAYS = 7;
/** «Сова» — с 21:00 до 4:00, «Ранняя пташка» — с 4:00 до 8:00 (по Ташкенту). */
const OWL_FROM = 21;
const NIGHT_ENDS = 4;
const BIRD_UNTIL = 8;

/** Что произошло — от этого зависит, какие значки проверять. */
export interface BadgeEvent {
  /** Ученик учился (выучил слово или прошёл повторение), а не просто сменил цель. */
  learning: boolean;
  word?: {
    book: number;
    unit: number;
    /** За слово только что дали +5 ⭐ (новое слово). */
    newWord: boolean;
    /** Юнит выучен впервые — прямо сейчас. */
    unitFirstTime: boolean;
    /** Ошибок в юните (если он выучен сейчас). */
    unitMistakes: number;
    /** Юнит пройден заново с меньшим числом ошибок, чем в первый раз. */
    unitImproved: boolean;
  };
  review?: {
    book: number;
    unit: number;
    stage: number;
    /** Все ответы правильные. */
    perfect: boolean;
    /** Повторение по плану засчитано сейчас впервые. */
    counted: boolean;
    /** Пройдено в тот день, на который назначено. */
    onTime: boolean;
    /** Юнит закрыт сейчас впервые. */
    closed: boolean;
  };
  /**
   * «Писать слова»: слово написано (perfect — правильно с первой попытки и открыто не больше 2 букв)
   * или не написано (ошибка, «Показать ответ», 3 подсказки — perfect: false).
   */
  written?: { perfect: boolean };
  /** Цель дня выполнена именно сейчас. */
  goalMet: boolean;
  streak: Streak;
}

function badgeKey(id: BadgeId, tier: number | null = null, unique = ''): string {
  return `badge:${id}:${tier ?? ''}:${unique}`;
}

/** Выдаёт значки и запоминает, какие выданы сейчас. Повторяющийся значок, набранный нужное число раз, превращается. */
class Awards {
  readonly earned: NewBadge[] = [];

  constructor(
    private readonly tx: Tx,
    private readonly studentId: Id,
    private readonly today: string,
    private readonly now: Date,
  ) {}

  async award(id: BadgeId, tier: number | null = null, unique = ''): Promise<void> {
    const def = badgeDef(id);
    // Монеты — только за одноразовые значки (за повторяющиеся — когда они превратятся в секретный).
    const coins = def.repeatable ? 0 : badgeCoins(def, tier);
    if (!(await give(this.tx, this.studentId, badgeKey(id, tier, unique), this.today, this.now, 0, coins))) return;
    const count = def.repeatable ? await countRewards(this.tx, this.studentId, badgeKey(id, tier)) : 1;
    this.earned.push({ id, tier, count });

    const evolves = def.evolves;
    if (evolves && (evolves.tier ?? null) === tier && count >= evolves.after) {
      const to = badgeDef(evolves.to);
      if (await give(this.tx, this.studentId, badgeKey(to.id), this.today, this.now, 0, badgeCoins(to, null))) {
        this.earned.push({ id: to.id, tier: null, count: 1, from: id });
      }
    }
  }
}

/** Проверяет значки после действия ученика. Возвращает новые. */
export async function checkBadges(tx: Tx, studentId: Id, event: BadgeEvent, today: string, now: Date) {
  const awards = new Awards(tx, studentId, today, now);
  const { word, review, written } = event;

  if (word?.newWord) {
    const words = await countRewards(tx, studentId, 'word:');
    if (words >= 5) await awards.award('first_step');
    for (const tier of badgeDef('vocab').tiers!) if (words >= tier) await awards.award('vocab', tier);
  }

  if (written) {
    // «Грамотей»: слова подряд, написанные в «Писать слова» без ошибок (можно открыть до 2 букв).
    // 10, 15 и 20 подряд — ступени; после 20 считаем заново.
    const [row] = await tx<{ n: number }[]>`
      update students set typing_streak = case when ${written.perfect}::boolean then typing_streak + 1 else 0 end
      where telegram_id = ${studentId}
      returning typing_streak as n
    `;
    const tiers = badgeDef('speller').tiers!;
    if (tiers.includes(row.n)) {
      const times = await countRewards(tx, studentId, badgeKey('speller', row.n));
      await awards.award('speller', row.n, String(times + 1));
    }
    if (row.n >= Math.max(...tiers)) await tx`update students set typing_streak = 0 where telegram_id = ${studentId}`;
  }

  if (word?.unitFirstTime) {
    const { book, unit } = word;
    await awards.award('first_unit');
    if (word.unitMistakes === 0) await awards.award('sniper', null, `${book}-${unit}`);
    const bookUnits = await countRewards(tx, studentId, `unit:${book}:`);
    if (bookUnits >= 15) await awards.award('half_book', book);
    if (bookUnits >= 30) await awards.award('book', book);
    if ((await countRewards(tx, studentId, 'unit:', today)) >= LIGHTNING_UNITS) {
      await awards.award('lightning', null, today);
    }
  }
  if (word?.unitImproved) await awards.award('fixer', null, `${word.book}-${word.unit}`);

  if (review) {
    await awards.award('first_review');
    if (review.counted) {
      if (review.onTime) await awards.award('on_time', null, `${review.book}-${review.unit}-${review.stage}`);
      // «Отличник»: повторения по плану подряд на 5 из 5.
      const [row] = await tx<{ n: number }[]>`
        update students set perfect_reviews = case when ${review.perfect}::boolean then perfect_reviews + 1 else 0 end
        where telegram_id = ${studentId}
        returning perfect_reviews as n
      `;
      if (row.n >= SCHOLAR_IN_A_ROW) {
        await tx`update students set perfect_reviews = 0 where telegram_id = ${studentId}`;
        const times = await countRewards(tx, studentId, badgeKey('scholar'));
        await awards.award('scholar', null, String(times + 1));
      }
    }
    if (review.closed) await awards.award('first_closed');
  }

  if (event.goalMet) await goalBadges(tx, studentId, awards, today);

  const { streak } = event;
  if (streak.startedOn) {
    for (const tier of badgeDef('streak').tiers!) {
      if (streak.days >= tier) await awards.award('streak', tier, streak.startedOn);
    }
  }

  if (event.learning) await timeBadges(tx, studentId, awards, today, now);
  return awards.earned;
}

/** «Упорный» (цель 5 дней подряд) и «Смелый» (сильная цель 5 раз). */
async function goalBadges(tx: Tx, studentId: Id, awards: Awards, today: string) {
  const goals = await tx<{ day: string; xp: number }[]>`
    select day::text as day, xp from rewards where telegram_id = ${studentId} and starts_with(key, 'goal:')
  `;
  const days = new Set(goals.map((goal) => goal.day));
  let inARow = 0;
  for (let day = today; days.has(day); day = addDays(day, -1)) inARow++;
  if (inARow > 0 && inARow % STEADY_DAYS === 0) await awards.award('steady', null, today);

  const todayGoal = goals.find((goal) => goal.day === today);
  const strong = goals.filter((goal) => goal.xp === STRONG_GOAL_BONUS).length;
  if (todayGoal?.xp === STRONG_GOAL_BONUS && strong % BRAVE_GOALS === 0) {
    await awards.award('brave', null, String(strong / BRAVE_GOALS));
  }
}

/** «Сова», «Ранняя пташка», «Герой выходных», «Возвращение». */
async function timeBadges(tx: Tx, studentId: Id, awards: Awards, today: string, now: Date) {
  const hour = hourInTashkent(now);
  if (hour >= OWL_FROM || hour < NIGHT_ENDS) {
    // Ночь после полуночи относится к вечеру накануне — одна «Сова» за ночь.
    await awards.award('owl', null, todayInTashkent(new Date(now.getTime() - NIGHT_ENDS * 3_600_000)));
  } else if (hour < BIRD_UNTIL) {
    await awards.award('early_bird', null, today);
  }

  // Выходные: в воскресенье проверяем, что засчитаны и суббота, и воскресенье.
  if (weekday(today) === 0) {
    const saturday = addDays(today, -1);
    const active = await tx`
      select 1 from daily_activity
      where telegram_id = ${studentId} and day in (${saturday}::date, ${today}::date)
        and (words >= ${ACTIVE_DAY_WORDS} or units > 0 or reviews > 0)
    `;
    if (active.length === 2) await awards.award('weekend', null, saturday);
  }

  // Возвращение: до сегодняшнего дня ученик не учился неделю или дольше.
  const [last] = await tx<{ day: string | null }[]>`
    select max(day)::text as day from daily_activity
    where telegram_id = ${studentId} and day < ${today}::date and (words > 0 or units > 0 or reviews > 0)
  `;
  if (last.day && last.day <= addDays(today, -(COMEBACK_DAYS + 1))) await awards.award('comeback', null, today);
}

/** Коллекция ученика: одна строка на значок и ступень, со счётчиком и датами. */
export async function earnedBadges(q: Query, studentId: Id): Promise<EarnedBadge[]> {
  const rows = await q<{ key: string; at: Date }[]>`
    select key, created_at as at from rewards
    where telegram_id = ${studentId} and starts_with(key, 'badge:')
    order by created_at, key
  `;
  const byBadge = new Map<string, EarnedBadge>();
  for (const { key, at } of rows) {
    const [, id, tierText] = key.split(':');
    if (!isBadgeId(id)) continue;
    const iso = new Date(at).toISOString();
    const item = byBadge.get(`${id}:${tierText}`);
    if (item) {
      item.count++;
      item.lastAt = iso;
    } else {
      const tier = tierText === '' ? null : Number(tierText);
      byBadge.set(`${id}:${tierText}`, { id, tier, count: 1, firstAt: iso, lastAt: iso });
    }
  }
  return [...byBadge.values()];
}

/** Значок, который ученик носит (null — никакой). */
export async function wornBadge(q: Query, studentId: Id): Promise<BadgeId | null> {
  const [row] = await q<{ badge: string | null }[]>`select worn_badge as badge from students where telegram_id = ${studentId}`;
  return isBadgeId(row?.badge) ? row.badge : null;
}

/** Надеть полученный значок или снять (null). false — такого значка у ученика нет. */
export async function wearBadge(q: Query, studentId: Id, badge: BadgeId | null): Promise<boolean> {
  if (badge !== null && (await countRewards(q, studentId, `badge:${badge}:`)) === 0) return false;
  await q`update students set worn_badge = ${badge} where telegram_id = ${studentId}`;
  return true;
}
