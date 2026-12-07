import { addDays } from '../shared/schedule.js';

// Серия 🔥: сколько дней подряд ученик учится. Дни — по Ташкенту.
//
// День засчитан, если ученик выучил хотя бы 5 слов (новых или повторённых), выучил юнит
// или прошёл повторение в боте (любое, и дополнительное тоже).
//
// Заморозка ❄️: один пропущенный день серию не прерывает, но не чаще раза в 7 дней.
// Заморозка тратится, только если ученик вернулся на следующий день: два пропуска подряд
// прерывают серию. Сегодняшний день ещё не закончился, поэтому пропуском не считается.

/** Заморозка — не чаще, чем раз в столько дней. */
export const FREEZE_EVERY_DAYS = 7;
/** Сколько дней истории смотреть. */
export const STREAK_LOOKBACK_DAYS = 400;
/** За серию в 7, 30 и 100 дней — монеты. */
export const STREAK_COINS: Record<number, number> = { 7: 5, 30: 15, 100: 50 };

/** Сколько слов за день нужно выучить, чтобы день засчитался (одна партия урока). */
export const ACTIVE_DAY_WORDS = 5;

export interface Streak {
  /** Дней в серии (замороженный день не считается, но и не прерывает). */
  days: number;
  /** Первый день серии — по нему награда за серию не выдаётся дважды. */
  startedOn: string | null;
  /** Сегодня уже засчитано. */
  today: boolean;
  /** Заморозка готова на случай пропуска. */
  freezeReady: boolean;
  /** Через сколько дней заморозка снова будет готова (0 — уже готова). */
  freezeReadyIn: number;
  /** Дни, которые спасла заморозка. */
  frozen: string[];
}

function daysBetween(later: string, earlier: string): number {
  return Math.round((Date.parse(later) - Date.parse(earlier)) / 86_400_000);
}

/** activeDays — засчитанные дни ('2026-12-08'), today — сегодня по Ташкенту. */
export function computeStreak(activeDays: Iterable<string>, today: string): Streak {
  const active = new Set(activeDays);
  let days = 0;
  let startedOn: string | null = null;
  let lastFreeze: string | null = null;
  const frozen: string[] = [];

  for (let day = addDays(today, -STREAK_LOOKBACK_DAYS); day < today; day = addDays(day, 1)) {
    if (active.has(day)) {
      days++;
      startedOn ??= day;
      continue;
    }
    const next = addDays(day, 1);
    const freezeAvailable = lastFreeze === null || daysBetween(day, lastFreeze) >= FREEZE_EVERY_DAYS;
    // Вчерашний пропуск: ученик ещё может спасти серию сегодня.
    if (days > 0 && freezeAvailable && (active.has(next) || next === today)) {
      lastFreeze = day;
      frozen.push(day);
      continue;
    }
    days = 0;
    startedOn = null;
  }

  const activeToday = active.has(today);
  if (activeToday) {
    days++;
    startedOn ??= today;
  }
  const freezeReadyIn = lastFreeze === null ? 0 : Math.max(0, FREEZE_EVERY_DAYS - daysBetween(today, lastFreeze));
  return { days, startedOn, today: activeToday, freezeReady: freezeReadyIn === 0, freezeReadyIn, frozen };
}
