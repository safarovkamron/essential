// Опыт ⭐, уровни и цель дня: общие правила для приложения и сервера.
// Начисляет опыт только сервер (server/rewards.ts), приложение лишь показывает.

import type { NewBadge } from './badges.js';

/** Первый уровень стоит 100 ⭐ (примерно один юнит), каждый следующий — на 20 ⭐ дороже. */
export const FIRST_LEVEL_XP = 100;
export const LEVEL_STEP_XP = 20;

/** Сколько опыта стоит уровень номер level (1, 2, 3…): 100, 120, 140… */
export function levelCost(level: number): number {
  return FIRST_LEVEL_XP + LEVEL_STEP_XP * (level - 1);
}

/** Сколько всего опыта нужно, чтобы получить уровень: 100, 220, 360… */
export function xpForLevel(level: number): number {
  return FIRST_LEVEL_XP * level + (LEVEL_STEP_XP * level * (level - 1)) / 2;
}

export interface LevelInfo {
  /** Уровень ученика (с нуля). */
  level: number;
  /** Опыт, набранный внутри текущего уровня. */
  levelXp: number;
  /** Сколько опыта стоит следующий уровень. */
  levelCost: number;
}

export function levelInfo(xp: number): LevelInfo {
  let level = 0;
  while (xpForLevel(level + 1) <= xp) level++;
  return { level, levelXp: xp - xpForLevel(level), levelCost: levelCost(level + 1) };
}

/** Цель дня: лёгкая, обычная или сильная. Ученик выбирает сам. */
export const DAILY_GOALS = [25, 50, 100] as const;
export type DailyGoal = (typeof DAILY_GOALS)[number];
export const DEFAULT_GOAL: DailyGoal = 50;

export function isDailyGoal(value: unknown): value is DailyGoal {
  return DAILY_GOALS.includes(value as DailyGoal);
}

/** Бонус за выполненную цель — пятая часть цели: 5, 10 или 20 ⭐. */
export function goalBonus(goal: DailyGoal): number {
  return goal / 5;
}

/**
 * «Писать слова»: опыт за слово, впервые написанное правильно с первой попытки, по числу открытых букв:
 * 0–1 подсказка — 2 ⭐, 2 подсказки — 1 ⭐, 3 — 0 ⭐ (как с «Показать ответ»).
 */
export function writeWordXp(hints: number): number {
  if (hints <= 1) return 2;
  return hints === 2 ? 1 : 0;
}

/** Опыт, уровень, цель дня и серия ученика — то, что показывает приложение. */
export interface StudentStats extends LevelInfo {
  /** Всего опыта. */
  xp: number;
  /** Опыт за сегодня (по Ташкенту). */
  todayXp: number;
  goal: DailyGoal;
  /** Цель дня сегодня выполнена. */
  goalMet: boolean;
  /** Серия: сколько дней подряд ученик учится. */
  streak: number;
  /** Сегодняшний день уже засчитан в серию. */
  streakToday: boolean;
  /** Заморозка ❄️ готова: если пропустить день, серия не прервётся. */
  freezeReady: boolean;
  /** Через сколько дней заморозка снова будет готова (0 — уже готова). */
  freezeReadyIn: number;
}

/** Что ученик получил за одно действие (выученное слово, повторение, смену цели). */
export interface Gain {
  xp: number;
  /** Новый уровень, если ученик его получил. */
  level: number | null;
  /** Цель дня выполнена именно сейчас. */
  goalMet: boolean;
  /** Новые значки. */
  badges: NewBadge[];
}
