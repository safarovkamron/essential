import type postgres from 'postgres';
import { addDays, todayInTashkent } from '../shared/schedule.js';
import {
  DEFAULT_GOAL,
  goalBonus,
  isDailyGoal,
  levelInfo,
  type DailyGoal,
  type Gain,
  type StudentStats,
} from '../shared/stats.js';
import type { Sql } from './db.js';
import type { ReviewResult } from './reviews.js';
import { ACTIVE_DAY_WORDS, computeStreak, STREAK_COINS, STREAK_LOOKBACK_DAYS, type Streak } from './streak.js';

// Опыт ⭐, монеты 🪙, цель дня и серия 🔥. Всё считает сервер по своим записям (таблица rewards),
// приложение не может «прислать» себе очки. Монеты пока ученикам не показываются.

/** Новое слово (впервые). */
export const XP_NEW_WORD = 5;
/** Слово выучено повторно («Учить заново»). */
export const XP_REPEAT_WORD = 1;
/** Больше опыта за повторно выученные слова в один день не дают. */
export const REPEAT_XP_PER_DAY = 20;
/** Правильный ответ в повторении по плану. */
export const XP_REVIEW_ANSWER = 1;

export const COINS_UNIT = 3;
export const COINS_REVIEW = 1;
export const COINS_CLOSED = 5;
export const COINS_LEVEL = 2;
export const COINS_GOAL = 1;

/**
 * Проверка скорости: честный ученик учит партию из 5 слов не меньше чем за полминуты,
 * поэтому больше 10 новых слов за минуту — это не урок. За такие слова опыт не дают.
 */
export const SPEED_WINDOW_SECONDS = 60;
export const SPEED_MAX_WORDS = 10;

export const NO_GAIN: Gain = { xp: 0, level: null, goalMet: false };

/** Запросы и в транзакции, и без неё. */
type Query = postgres.ISql<{}>;
type Tx = postgres.TransactionSql<{}>;
type Id = number | string;

async function totalXp(q: Query, studentId: Id): Promise<number> {
  const [row] = await q<{ xp: number }[]>`
    select coalesce(sum(xp), 0)::int as xp from rewards where telegram_id = ${studentId}
  `;
  return row.xp;
}

/** Выдаёт награду, если такой ещё не было. true — выдана сейчас. */
async function give(tx: Tx, studentId: Id, key: string, day: string, now: Date, xp: number, coins: number) {
  const result = await tx`
    insert into rewards (telegram_id, key, day, xp, coins, created_at)
    values (${studentId}, ${key}, ${day}, ${xp}, ${coins}, ${now})
    on conflict do nothing
  `;
  return result.count > 0;
}

async function hasReward(q: Query, studentId: Id, key: string): Promise<boolean> {
  const rows = await q`select 1 from rewards where telegram_id = ${studentId} and key = ${key}`;
  return rows.length > 0;
}

async function addActivity(
  tx: Tx,
  studentId: Id,
  day: string,
  { words = 0, units = 0, reviews = 0 }: { words?: number; units?: number; reviews?: number },
) {
  await tx`
    insert into daily_activity (telegram_id, day, words, units, reviews)
    values (${studentId}, ${day}, ${words}, ${units}, ${reviews})
    on conflict (telegram_id, day) do update set
      words = daily_activity.words + excluded.words,
      units = daily_activity.units + excluded.units,
      reviews = daily_activity.reviews + excluded.reviews
  `;
}

async function loadStreak(q: Query, studentId: Id, today: string): Promise<Streak> {
  const rows = await q<{ day: string }[]>`
    select day::text as day from daily_activity
    where telegram_id = ${studentId}
      and day >= ${addDays(today, -STREAK_LOOKBACK_DAYS)}::date
      and (words >= ${ACTIVE_DAY_WORDS} or units > 0 or reviews > 0)
  `;
  return computeStreak(
    rows.map((row) => row.day),
    today,
  );
}

/**
 * После любого действия: цель дня (+1 🪙 и бонус ⭐), новые уровни (+2 🪙 за каждый)
 * и серия 7/30/100 дней. Возвращает true, если цель дня выполнена именно сейчас.
 */
async function settle(tx: Tx, studentId: Id, today: string, now: Date): Promise<boolean> {
  const [student] = await tx<{ goal: number }[]>`select daily_goal as goal from students where telegram_id = ${studentId}`;
  const goal: DailyGoal = isDailyGoal(student?.goal) ? student.goal : DEFAULT_GOAL;
  const [day] = await tx<{ xp: number }[]>`
    select coalesce(sum(xp), 0)::int as xp from rewards where telegram_id = ${studentId} and day = ${today}
  `;
  // Один раз в день: если сменить цель после выполнения, бонус второй раз не придёт.
  const goalMet = day.xp >= goal && (await give(tx, studentId, `goal:${today}`, today, now, goalBonus(goal), COINS_GOAL));

  const { level } = levelInfo(await totalXp(tx, studentId));
  if (level > 0) {
    await tx`
      insert into rewards (telegram_id, key, day, coins, created_at)
      select ${studentId}, 'level:' || n, ${today}, ${COINS_LEVEL}, ${now}
      from generate_series(1, ${level}::int) as n
      on conflict do nothing
    `;
  }

  const streak = await loadStreak(tx, studentId, today);
  for (const [days, coins] of Object.entries(STREAK_COINS)) {
    if (streak.startedOn && streak.days >= Number(days)) {
      await give(tx, studentId, `streak:${days}:${streak.startedOn}`, today, now, 0, coins);
    }
  }
  return goalMet;
}

/**
 * Действие ученика и награды за него — в одной транзакции. Блокировка по ученику:
 * если два действия пришли одновременно, они выполнятся по очереди и награда не задвоится.
 */
async function withGain(sql: Sql, studentId: Id, now: Date, action: (tx: Tx, today: string) => Promise<void>) {
  const today = todayInTashkent(now);
  const gain = await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${studentId}::bigint)`;
    if (!(await tx`select 1 from students where telegram_id = ${studentId}`).length) return NO_GAIN;

    const before = await totalXp(tx, studentId);
    await action(tx, today);
    const goalMet = await settle(tx, studentId, today, now);
    const after = await totalXp(tx, studentId);
    const levelBefore = levelInfo(before).level;
    const levelAfter = levelInfo(after).level;
    return { xp: after - before, level: levelAfter > levelBefore ? levelAfter : null, goalMet };
  });
  return gain as Gain;
}

export interface LearnedWord {
  book: number;
  unit: number;
  word: string;
  /** Слово есть в этом юните (за выдуманные слова ничего не дают). */
  inUnit: boolean;
  /** Сколько слов в юните. */
  unitWordCount: number;
  /** Строка в word_progress появилась сейчас (false — повторная отправка того же слова). */
  inserted: boolean;
  /** Все слова юнита выучены. */
  unitComplete: boolean;
}

/** Ученик выучил слово в приложении. */
export async function recordWordLearned(sql: Sql, studentId: Id, learned: LearnedWord, now = new Date()) {
  const { book, unit, word, inUnit, inserted } = learned;
  return withGain(sql, studentId, now, async (tx, today) => {
    // За выдуманные слова — ничего, и день в серию они тоже не засчитывают.
    if (!inUnit) return;
    // Это слово завершило юнит: оно добавилось только что, и теперь выучены все слова.
    if (inserted) await addActivity(tx, studentId, today, { words: 1, units: learned.unitComplete ? 1 : 0 });

    const key = `word:${book}:${unit}:${word}`;
    const seen = await hasReward(tx, studentId, key);
    if (!seen) {
      // Новое слово. Если оно пришло повторно, а награды нет (прошлый раз сервер не успел), — тоже новое.
      const since = new Date(now.getTime() - SPEED_WINDOW_SECONDS * 1000);
      const [recent] = await tx<{ count: number }[]>`
        select count(*)::int as count from rewards
        where telegram_id = ${studentId} and key like 'word:%' and created_at > ${since}
      `;
      if (recent.count < SPEED_MAX_WORDS) await give(tx, studentId, key, today, now, XP_NEW_WORD, 0);
    } else if (inserted) {
      // Повтор юнита: +1 ⭐ за слово, но не больше 20 ⭐ в день.
      const [repeat] = await tx<{ xp: number }[]>`
        select coalesce(sum(xp), 0)::int as xp from rewards
        where telegram_id = ${studentId} and day = ${today} and key like 'repeat:%'
      `;
      if (repeat.xp < REPEAT_XP_PER_DAY) {
        await give(tx, studentId, `repeat:${today}:${book}:${unit}:${word}`, today, now, XP_REPEAT_WORD, 0);
      }
    }

    if (learned.unitComplete) {
      // Монеты за юнит — только если опыт начислен за каждое его слово (юнит выучен честно).
      const [rewarded] = await tx<{ count: number }[]>`
        select count(*)::int as count from rewards
        where telegram_id = ${studentId} and key like ${`word:${book}:${unit}:%`}
      `;
      if (rewarded.count >= learned.unitWordCount) {
        await give(tx, studentId, `unit:${book}:${unit}`, today, now, 0, COINS_UNIT);
      }
    }
  });
}

export interface FinishedReview {
  book: number;
  unit: number;
  /** Сколько ответов правильные. */
  right: number;
  /** Итог из finishReview: засчитано ли повторение по плану. */
  result: ReviewResult | null;
}

/**
 * Ученик прошёл повторение в боте. День засчитывается в серию всегда,
 * а опыт и монеты — только за повторение по плану и только один раз за каждое.
 */
export async function recordReview(sql: Sql, studentId: Id, review: FinishedReview, now = new Date()) {
  const { book, unit, right, result } = review;
  return withGain(sql, studentId, now, async (tx, today) => {
    await addActivity(tx, studentId, today, { reviews: 1 });
    if (!result?.counted) return;
    // Если опоздал и одно повторение засчиталось за несколько дат — монета всё равно одна.
    const xp = right * XP_REVIEW_ANSWER;
    await give(tx, studentId, `review:${book}:${unit}:${result.stage}`, today, now, xp, COINS_REVIEW);
    if (result.closed) await give(tx, studentId, `closed:${book}:${unit}`, today, now, 0, COINS_CLOSED);
  });
}

/** Ученик выбрал цель дня. Если сегодня он уже набрал столько опыта, цель сразу выполнена. */
export async function setDailyGoal(sql: Sql, studentId: Id, goal: DailyGoal, now = new Date()) {
  return withGain(sql, studentId, now, async (tx) => {
    await tx`update students set daily_goal = ${goal} where telegram_id = ${studentId}`;
  });
}

/** Опыт, уровень, цель дня и серия — для приложения. Монеты не показываем. */
export async function studentStats(q: Query, studentId: Id, now = new Date()): Promise<StudentStats> {
  const today = todayInTashkent(now);
  const [row] = await q<{ xp: number; today_xp: number; goal: number; goal_met: boolean }[]>`
    select
      coalesce((select sum(xp) from rewards r where r.telegram_id = s.telegram_id), 0)::int as xp,
      coalesce((select sum(xp) from rewards r where r.telegram_id = s.telegram_id and r.day = ${today}), 0)::int
        as today_xp,
      s.daily_goal as goal,
      exists (select 1 from rewards r where r.telegram_id = s.telegram_id and r.key = ${`goal:${today}`}) as goal_met
    from students s
    where s.telegram_id = ${studentId}
  `;
  const xp = row?.xp ?? 0;
  const streak = await loadStreak(q, studentId, today);
  return {
    xp,
    ...levelInfo(xp),
    todayXp: row?.today_xp ?? 0,
    goal: isDailyGoal(row?.goal) ? row.goal : DEFAULT_GOAL,
    goalMet: row?.goal_met ?? false,
    streak: streak.days,
    streakToday: streak.today,
    freezeReady: streak.freezeReady,
    freezeReadyIn: streak.freezeReadyIn,
  };
}
