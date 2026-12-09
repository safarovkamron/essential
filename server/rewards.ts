import { addDays, todayInTashkent } from '../shared/schedule.js';
import {
  DEFAULT_GOAL,
  goalBonus,
  isDailyGoal,
  levelInfo,
  writeWordXp,
  type DailyGoal,
  type Gain,
  type StudentStats,
} from '../shared/stats.js';
import { checkBadges, SPELLER_MAX_HINTS, type BadgeEvent } from './badges.js';
import type { Sql } from './db.js';
import { countRewards, give, hasReward, totalXp, type Id, type Query, type Tx } from './ledger.js';
import type { ReviewResult } from './reviews.js';
import { ACTIVE_DAY_WORDS, computeStreak, STREAK_COINS, STREAK_LOOKBACK_DAYS, type Streak } from './streak.js';

// Опыт ⭐, монеты 🪙, цель дня, серия 🔥 и значки. Всё считает сервер по своим записям (таблица rewards),
// приложение не может «прислать» себе очки. Монеты пока ученикам не показываются.

/** Новое слово (впервые). */
export const XP_NEW_WORD = 5;
/** Слово выучено повторно («Учить заново»). */
export const XP_REPEAT_WORD = 1;
/** Больше опыта за повторно выученные слова в один день не дают. */
export const REPEAT_XP_PER_DAY = 20;
/** Правильный ответ в повторении по плану. */
export const XP_REVIEW_ANSWER = 1;

// Режим «Писать слова»: ученик видит перевод и пишет слово по-английски.
// Опыт за слово — writeWordXp в shared/stats.ts (зависит от числа подсказок).
/** Юнит написан до конца впервые. */
export const XP_WRITE_UNIT = 10;
/** Юнит написан до конца повторно — один раз в день на каждый юнит. */
export const XP_WRITE_AGAIN = 10;
/** Проверка скорости: больше стольких написанных слов за минуту — это не письмо, опыт не даём. */
export const WRITE_SPEED_MAX_WORDS = 15;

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

export const NO_GAIN: Gain = { xp: 0, level: null, goalMet: false, badges: [] };

/** Что произошло — для значков (цель дня и серию добавляет withGain). */
type Happened = Omit<BadgeEvent, 'goalMet' | 'streak'>;
const NOTHING: Happened = { learning: false };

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

/** Серия ученика на сегодня. */
export async function loadStreak(q: Query, studentId: Id, today: string): Promise<Streak> {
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
 * и серия 7/30/100 дней.
 */
async function settle(tx: Tx, studentId: Id, today: string, now: Date) {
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
  return { goalMet, streak };
}

/**
 * Действие ученика и награды за него — в одной транзакции. Блокировка по ученику:
 * если два действия пришли одновременно, они выполнятся по очереди и награда не задвоится.
 */
async function withGain(
  sql: Sql,
  studentId: Id,
  now: Date,
  action: (tx: Tx, today: string) => Promise<Happened | void>,
): Promise<Gain> {
  const today = todayInTashkent(now);
  const gain = await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${studentId}::bigint)`;
    if (!(await tx`select 1 from students where telegram_id = ${studentId}`).length) return NO_GAIN;

    const before = await totalXp(tx, studentId);
    const happened = (await action(tx, today)) ?? NOTHING;
    const { goalMet, streak } = await settle(tx, studentId, today, now);
    const badges = await checkBadges(tx, studentId, { ...happened, goalMet, streak }, today, now);
    const after = await totalXp(tx, studentId);
    const levelBefore = levelInfo(before).level;
    const levelAfter = levelInfo(after).level;
    return { xp: after - before, level: levelAfter > levelBefore ? levelAfter : null, goalMet, badges };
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
  return withGain(sql, studentId, now, async (tx, today): Promise<Happened | void> => {
    // За выдуманные слова — ничего, и день в серию они тоже не засчитывают.
    if (!inUnit) return;
    // Это слово завершило юнит: оно добавилось только что, и теперь выучены все слова.
    const completed = inserted && learned.unitComplete;
    if (inserted) await addActivity(tx, studentId, today, { words: 1, units: completed ? 1 : 0 });

    const key = `word:${book}:${unit}:${word}`;
    let newWord = false;
    if (!(await hasReward(tx, studentId, key))) {
      // Новое слово. Если оно пришло повторно, а награды нет (прошлый раз сервер не успел), — тоже новое.
      const since = new Date(now.getTime() - SPEED_WINDOW_SECONDS * 1000);
      const [recent] = await tx<{ count: number }[]>`
        select count(*)::int as count from rewards
        where telegram_id = ${studentId} and starts_with(key, 'word:') and created_at > ${since}
      `;
      if (recent.count < SPEED_MAX_WORDS) newWord = await give(tx, studentId, key, today, now, XP_NEW_WORD, 0);
    } else if (inserted) {
      // Повтор юнита: +1 ⭐ за слово, но не больше 20 ⭐ в день.
      const [repeat] = await tx<{ xp: number }[]>`
        select coalesce(sum(xp), 0)::int as xp from rewards
        where telegram_id = ${studentId} and day = ${today} and starts_with(key, 'repeat:')
      `;
      if (repeat.xp < REPEAT_XP_PER_DAY) {
        await give(tx, studentId, `repeat:${today}:${book}:${unit}:${word}`, today, now, XP_REPEAT_WORD, 0);
      }
    }

    let unitFirstTime = false;
    let unitMistakes = 0;
    let unitImproved = false;
    if (learned.unitComplete) {
      const unitKey = `unit:${book}:${unit}`;
      const learnedBefore = await hasReward(tx, studentId, unitKey);
      // Монеты за юнит — только если опыт начислен за каждое его слово (юнит выучен честно).
      if (!learnedBefore && (await countRewards(tx, studentId, `word:${book}:${unit}:`)) >= learned.unitWordCount) {
        unitFirstTime = await give(tx, studentId, unitKey, today, now, 0, COINS_UNIT);
      }
      if (completed) {
        const [sum] = await tx<{ mistakes: number }[]>`
          select coalesce(sum(mistakes), 0)::int as mistakes from word_progress
          where telegram_id = ${studentId} and book = ${book} and unit = ${unit}
        `;
        unitMistakes = sum.mistakes;
        if (unitFirstTime) {
          await tx`
            insert into first_learning (telegram_id, book, unit, mistakes)
            values (${studentId}, ${book}, ${unit}, ${unitMistakes})
            on conflict do nothing
          `;
        } else if (learnedBefore) {
          // Юнит пройден заново: меньше ошибок, чем в первый раз, — «Работа над ошибками».
          const [first] = await tx<{ mistakes: number }[]>`
            select mistakes from first_learning where telegram_id = ${studentId} and book = ${book} and unit = ${unit}
          `;
          unitImproved = first !== undefined && unitMistakes < first.mistakes;
        }
      }
    }

    return {
      learning: inserted,
      word: { book, unit, newWord, unitFirstTime, unitMistakes, unitImproved },
    };
  });
}

export interface FinishedReview {
  book: number;
  unit: number;
  /** Сколько ответов правильные. */
  right: number;
  /** Сколько было вопросов. */
  total: number;
  /** Итог из finishReview: засчитано ли повторение по плану. */
  result: ReviewResult | null;
}

/**
 * Ученик прошёл повторение в боте. День засчитывается в серию всегда,
 * а опыт и монеты — только за повторение по плану и только один раз за каждое.
 */
export async function recordReview(sql: Sql, studentId: Id, review: FinishedReview, now = new Date()) {
  const { book, unit, right, total, result } = review;
  return withGain(sql, studentId, now, async (tx, today): Promise<Happened> => {
    await addActivity(tx, studentId, today, { reviews: 1 });
    let counted = false;
    let closed = false;
    if (result?.counted) {
      // Если опоздал и одно повторение засчиталось за несколько дат — монета всё равно одна.
      const xp = right * XP_REVIEW_ANSWER;
      counted = await give(tx, studentId, `review:${book}:${unit}:${result.stage}`, today, now, xp, COINS_REVIEW);
      if (result.closed) closed = await give(tx, studentId, `closed:${book}:${unit}`, today, now, 0, COINS_CLOSED);
    }
    return {
      learning: true,
      review: {
        book,
        unit,
        stage: result?.stage ?? 0,
        perfect: total > 0 && right === total,
        counted,
        onTime: counted && result?.dueOn === today,
        closed,
      },
    };
  });
}

/**
 * Режим «Писать слова»: слово написано правильно с первой попытки. День засчитывается в серию так же,
 * как выученное слово. Опыт — один раз на слово и только пока юнит не написан до конца впервые
 * (повторные прохождения дают лишь +10 ⭐ за юнит): 2 ⭐, с 2 открытыми буквами 1 ⭐, с 3 — 0 ⭐.
 * inUnit — слово есть в этом юните (за выдуманные слова ничего не дают). hints — сколько букв открыл.
 */
export async function recordWordWritten(
  sql: Sql,
  studentId: Id,
  { book, unit, word, inUnit, hints }: { book: number; unit: number; word: string; inUnit: boolean; hints: number },
  now = new Date(),
) {
  return withGain(sql, studentId, now, async (tx, today): Promise<Happened | void> => {
    if (!inUnit) return;
    await addActivity(tx, studentId, today, { words: 1 });
    const key = `write:${book}:${unit}:${word}`;
    const xp = writeWordXp(hints);
    const firstPass = !(await hasReward(tx, studentId, `write-unit:${book}:${unit}`));
    if (xp > 0 && firstPass && !(await hasReward(tx, studentId, key))) {
      const since = new Date(now.getTime() - SPEED_WINDOW_SECONDS * 1000);
      const [recent] = await tx<{ count: number }[]>`
        select count(*)::int as count from rewards
        where telegram_id = ${studentId} and starts_with(key, 'write:') and created_at > ${since}
      `;
      if (recent.count < WRITE_SPEED_MAX_WORDS) await give(tx, studentId, key, today, now, xp, 0);
    }
    return { learning: true, written: { perfect: hints <= SPELLER_MAX_HINTS } };
  });
}

/**
 * Режим «Писать слова»: слово не написано — ошибка или «Показать ответ». Опыта нет;
 * счёт «Грамотея» начинается заново.
 */
export async function recordWordMissed(
  sql: Sql,
  studentId: Id,
  { inUnit }: { inUnit: boolean },
  now = new Date(),
) {
  return withGain(sql, studentId, now, async (): Promise<Happened | void> => {
    if (!inUnit) return;
    return { learning: false, written: { perfect: false } };
  });
}

/**
 * Режим «Писать слова»: юнит написан до конца. Впервые — +10 ⭐; повторно — +10 ⭐, но один раз в день
 * на каждый юнит (третий раз за день ничего не даёт). Быстрее одного юнита в минуту не засчитываем.
 * hasWords — в юните есть слова.
 */
export async function recordUnitWritten(
  sql: Sql,
  studentId: Id,
  { book, unit, hasWords }: { book: number; unit: number; hasWords: boolean },
  now = new Date(),
) {
  return withGain(sql, studentId, now, async (tx, today): Promise<Happened | void> => {
    if (!hasWords) return;
    const since = new Date(now.getTime() - SPEED_WINDOW_SECONDS * 1000);
    const [recent] = await tx<{ count: number }[]>`
      select count(*)::int as count from rewards
      where telegram_id = ${studentId} and (starts_with(key, 'write-unit:') or starts_with(key, 'write-again:'))
        and created_at > ${since}
    `;
    if (recent.count > 0) return;
    if (!(await give(tx, studentId, `write-unit:${book}:${unit}`, today, now, XP_WRITE_UNIT, 0))) {
      await give(tx, studentId, `write-again:${book}:${unit}:${today}`, today, now, XP_WRITE_AGAIN, 0);
    }
    return { learning: true };
  });
}

/** Юниты, которые ученик хотя бы раз написал до конца в режиме «Писать слова». */
export async function writtenUnits(q: Query, studentId: Id): Promise<{ book: number; unit: number }[]> {
  const rows = await q<{ key: string }[]>`
    select key from rewards where telegram_id = ${studentId} and starts_with(key, 'write-unit:')
  `;
  return rows.map(({ key }) => {
    const [, book, unit] = key.split(':');
    return { book: Number(book), unit: Number(unit) };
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
