import { isBadgeId, type BadgeId, type EarnedBadge, type NewBadge } from '../../shared/badges.js';
import { addDays, todayInTashkent } from '../../shared/schedule.js';
import {
  DEFAULT_GOAL,
  goalBonus,
  isDailyGoal,
  levelInfo,
  writeWordXp,
  type DailyGoal,
  type Gain,
  type StudentStats,
} from '../../shared/stats.js';
import { progressKey, type Progress, type WordRow } from './data';
import { isLang, type Lang } from './i18n';
import { inTelegram, tg } from './tg';

export type { BadgeId, DailyGoal, EarnedBadge, Gain, NewBadge, StudentStats };

/** Ответ сервера на действие ученика: что он получил и его новые опыт, уровень, цель и серия. */
export interface StatsUpdate {
  gain: Gain;
  stats: StudentStats;
  /** Вся коллекция значков — сервер присылает её, когда появились новые. */
  badges: EarnedBadge[] | null;
}

/** Ученик в списке учителя. */
export interface StudentInfo {
  id: string;
  firstName: string;
  lastName: string | null;
  username: string | null;
  wordsLearned: number;
  mistakes: number;
  lastSeenAt: string;
  /** Значок, который ученик носит (эмодзи). */
  badge?: string | null;
}

/** Повторение выученного юнита в боте. */
export interface ReviewInfo {
  /** Когда выучены все слова: '2026-12-07'. */
  completedOn: string;
  /** Сколько повторений пройдено (0–5). */
  stage: number;
  closed: boolean;
  /** Ученик отключил повторения этого юнита. */
  disabled: boolean;
}

/** Ключ юнита (progressKey) → его повторение. */
export type Reviews = Record<string, ReviewInfo>;

export interface LoadResult {
  lang: Lang | null;
  progress: Progress;
  reviews: Reviews;
  /** Юниты (progressKey), написанные до конца в режиме «Писать слова». */
  written: string[];
  /** null — сервер пока не прислал (например, ещё старая версия). Тогда панель не показываем. */
  stats: StudentStats | null;
  badges: EarnedBadge[];
  wornBadge: BadgeId | null;
  isTeacher: boolean;
}

/** Где хранятся язык и прогресс ученика. */
export interface Backend {
  /** urlLang/urlLangAt — язык, выбранный в боте, и когда он выбран (секунды). */
  load(urlLang: Lang | null, urlLangAt: number): Promise<LoadResult>;
  setLang(lang: Lang): void;
  /**
   * Слово выучено: mistakes — все ошибки на слове.
   * Ответ — что ученик за это получил (null — не удалось сохранить).
   */
  wordLearned(book: number, unit: number, word: string, mistakes: number): Promise<StatsUpdate | null>;
  /** «Писать слова»: слово написано правильно с первой попытки; hints — сколько букв открыто подсказкой. */
  wordWritten(book: number, unit: number, word: string, hints: number): Promise<StatsUpdate | null>;
  /** «Писать слова»: ошибка или «Показать ответ» — для «Грамотея» (счёт слов подряд сбрасывается). */
  wordMissed(book: number, unit: number, word: string): Promise<StatsUpdate | null>;
  /** «Писать слова»: юнит написан до конца. */
  unitWritten(book: number, unit: number): Promise<StatsUpdate | null>;
  setGoal(goal: DailyGoal): Promise<StatsUpdate | null>;
  /** Надеть значок (null — снять). false — не получилось. */
  wear(badge: BadgeId | null): Promise<boolean>;
  resetUnit(book: number, unit: number): void;
  setReviewsEnabled(book: number, unit: number, enabled: boolean): void;
  /** Только для учителя. */
  loadStudents(): Promise<StudentInfo[]>;
}

function parseList(value: string | null): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Слова всех юнитов. Их загружает учитель, поэтому они всегда приходят с сервера —
 * и в Telegram, и в обычном браузере (при запуске на компьютере — с основного сайта, см. vite.config.ts).
 */
export async function loadWords(): Promise<WordRow[]> {
  const response = await fetch('/api/words');
  if (!response.ok) throw new Error(`GET /api/words: ${response.status}`);
  const data = (await response.json()) as { words: WordRow[] };
  return data.words;
}

// ---------- В Telegram: данные на сервере ----------

async function call(method: string, path: string, body?: unknown): Promise<unknown> {
  const headers: Record<string, string> = { Authorization: `tma ${tg?.initData ?? ''}` };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status}`);
  return response.json();
}

const MAX_ATTEMPTS = 4;

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

/** Отправляет изменение на сервер; при плохом интернете повторяет ещё 3 раза. null — так и не получилось. */
async function send(method: string, path: string, body?: unknown): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await call(method, path, body);
    } catch (error) {
      if (attempt >= MAX_ATTEMPTS) {
        console.error('Не удалось сохранить на сервере', error);
        return null;
      }
      await wait(1000 * 2 ** attempt);
    }
  }
}

function isStats(value: unknown): value is StudentStats {
  return typeof value === 'object' && value !== null && typeof (value as StudentStats).xp === 'number';
}

function toBadges<T extends { id: unknown }>(value: unknown): T[] {
  return Array.isArray(value) ? value.filter((badge: T) => isBadgeId(badge?.id)) : [];
}

/** Ответ сервера с опытом и наградами. Старый сервер их не присылает — тогда null. */
function toStatsUpdate(data: unknown): StatsUpdate | null {
  const { gain, stats, badges } = (data ?? {}) as { gain?: Gain; stats?: unknown; badges?: unknown };
  if (!gain || !isStats(stats)) return null;
  return {
    gain: { ...gain, badges: toBadges<NewBadge>(gain.badges) },
    stats,
    badges: badges === undefined ? null : toBadges<EarnedBadge>(badges),
  };
}

interface MeResponse {
  lang: unknown;
  learned: { book: number; unit: number; word: string }[];
  reviews?: ({ book: number; unit: number } & ReviewInfo)[];
  written?: { book: number; unit: number }[];
  stats?: unknown;
  badges?: unknown;
  wornBadge?: unknown;
  isTeacher?: boolean;
}

const serverBackend: Backend = {
  async load(urlLang, urlLangAt) {
    const query = urlLang ? `?lang=${urlLang}&lang_at=${urlLangAt}` : '';
    const data = (await call('GET', `/api/me${query}`)) as MeResponse;
    const progress: Progress = {};
    for (const { book, unit, word } of data.learned) {
      (progress[progressKey(book, unit)] ??= []).push(word);
    }
    const reviews: Reviews = {};
    for (const { book, unit, completedOn, stage, closed, disabled } of data.reviews ?? []) {
      reviews[progressKey(book, unit)] = { completedOn, stage, closed, disabled };
    }
    return {
      lang: isLang(data.lang) ? data.lang : null,
      progress,
      reviews,
      written: (data.written ?? []).map(({ book, unit }) => progressKey(book, unit)),
      stats: isStats(data.stats) ? data.stats : null,
      badges: toBadges<EarnedBadge>(data.badges),
      wornBadge: isBadgeId(data.wornBadge) ? data.wornBadge : null,
      isTeacher: data.isTeacher === true,
    };
  },
  setLang: (lang) => void send('PATCH', '/api/me', { lang }),
  wordLearned: async (book, unit, word, mistakes) =>
    toStatsUpdate(await send('POST', '/api/progress', { book, unit, word, mistakes })),
  wordWritten: async (book, unit, word, hints) =>
    toStatsUpdate(await send('POST', '/api/writing', { book, unit, word, hints })),
  wordMissed: async (book, unit, word) =>
    toStatsUpdate(await send('POST', '/api/writing', { book, unit, word, missed: true })),
  unitWritten: async (book, unit) => toStatsUpdate(await send('POST', '/api/writing', { book, unit, finished: true })),
  setGoal: async (goal) => toStatsUpdate(await send('PATCH', '/api/me', { goal })),
  // Без повторов: если не получилось, значок сразу вернётся как был, и ученик нажмёт ещё раз.
  async wear(badge) {
    try {
      await call('PATCH', '/api/me', { wear: badge });
      return true;
    } catch (error) {
      console.error('Не удалось надеть значок', error);
      return false;
    }
  },
  resetUnit: (book, unit) => void send('DELETE', `/api/progress?book=${book}&unit=${unit}`),
  setReviewsEnabled: (book, unit, enabled) => void send('PATCH', '/api/reviews', { book, unit, enabled }),
  async loadStudents() {
    const data = (await call('GET', '/api/students')) as { students: StudentInfo[] };
    return data.students;
  },
};

// ---------- В обычном браузере (проверка на компьютере): память браузера ----------

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function localKeys(): string[] {
  try {
    return Object.keys(localStorage);
  } catch {
    return [];
  }
}

function writeLocal(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // хранилище недоступно (например, приватный режим) — просто не сохраняем
  }
}

// В браузере экран учителя можно посмотреть с выдуманными учениками: добавьте ?demo_teacher=1 к адресу.
const demoTeacher = new URLSearchParams(window.location.search).has('demo_teacher');

const DEMO_STUDENTS: StudentInfo[] = [
  {
    id: 'demo-1',
    firstName: 'Aziza',
    lastName: 'Karimova',
    username: 'aziza_k',
    wordsLearned: 20,
    mistakes: 4,
    lastSeenAt: new Date().toISOString(),
  },
  {
    id: 'demo-2',
    firstName: 'Timur',
    lastName: null,
    username: null,
    wordsLearned: 7,
    mistakes: 11,
    lastSeenAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
  },
];

// В браузере опыт, цель и серия считаются упрощённо — только чтобы было видно, как это выглядит.
// Настоящий подсчёт (с защитой от накрутки и заморозкой серии) — на сервере, в server/rewards.ts.

interface LocalStats {
  xp: number;
  goal: DailyGoal;
  /** Слова, за которые уже дали +5 ⭐: «книга:юнит:слово». */
  seen: string[];
  days: Record<string, { xp: number; words: number }>;
  /** Дни, когда цель выполнена. */
  goalMet: string[];
  /** «Писать слова»: слова, за которые уже дали +2 ⭐ («книга:юнит:слово»). */
  writtenWords?: string[];
  /** «Писать слова»: юниты (progressKey), написанные до конца хотя бы раз. */
  writtenUnits?: string[];
  /** «Писать слова»: повторы с опытом — «progressKey@день». */
  writtenAgain?: string[];
}

function readLocalStats(): LocalStats {
  try {
    const value = JSON.parse(readLocal('stats') ?? '') as LocalStats;
    if (typeof value?.xp === 'number' && isDailyGoal(value.goal)) return value;
  } catch {
    // нет сохранённых данных — начинаем с нуля
  }
  return { xp: 0, goal: DEFAULT_GOAL, seen: [], days: {}, goalMet: [] };
}

function toLocalStats(stats: LocalStats): StudentStats {
  const today = todayInTashkent();
  const active = (day: string) => (stats.days[day]?.words ?? 0) >= 5;
  let streak = 0;
  for (let day = active(today) ? today : addDays(today, -1); active(day); day = addDays(day, -1)) streak++;
  return {
    xp: stats.xp,
    ...levelInfo(stats.xp),
    todayXp: stats.days[today]?.xp ?? 0,
    goal: stats.goal,
    goalMet: stats.goalMet.includes(today),
    streak,
    streakToday: active(today),
    freezeReady: true,
    freezeReadyIn: 0,
  };
}

function addLocalXp(stats: LocalStats, xp: number, words: number): Gain {
  const today = todayInTashkent();
  const before = stats.xp;
  const day = (stats.days[today] ??= { xp: 0, words: 0 });
  day.xp += xp;
  day.words += words;
  stats.xp += xp;
  const goalMet = day.xp >= stats.goal && !stats.goalMet.includes(today);
  if (goalMet) {
    stats.goalMet.push(today);
    day.xp += goalBonus(stats.goal);
    stats.xp += goalBonus(stats.goal);
  }
  const level = levelInfo(stats.xp).level;
  return { xp: stats.xp - before, level: level > levelInfo(before).level ? level : null, goalMet, badges: [] };
}

const localBackend: Backend = {
  async load(urlLang) {
    if (urlLang) writeLocal('lang', urlLang);
    const progress: Progress = {};
    for (const key of localKeys()) {
      if (/^p_\d+_\d+$/.test(key)) progress[key] = parseList(readLocal(key));
    }
    const lang = readLocal('lang');
    // Повторения присылает бот, поэтому в обычном браузере их нет.
    const stats = readLocalStats();
    return {
      lang: isLang(lang) ? lang : null,
      progress,
      reviews: {},
      written: stats.writtenUnits ?? [],
      stats: toLocalStats(stats),
      // Значки выдаёт только сервер, поэтому в обычном браузере их нет.
      badges: [],
      wornBadge: null,
      isTeacher: demoTeacher,
    };
  },
  async loadStudents() {
    return demoTeacher ? DEMO_STUDENTS : [];
  },
  setLang: (lang) => writeLocal('lang', lang),
  async wordLearned(book, unit, word) {
    const key = progressKey(book, unit);
    const list = parseList(readLocal(key));
    if (list.includes(word)) return null;
    writeLocal(key, JSON.stringify([...list, word]));

    const stats = readLocalStats();
    const id = `${book}:${unit}:${word}`;
    const first = !stats.seen.includes(id);
    if (first) stats.seen.push(id);
    const gain = addLocalXp(stats, first ? 5 : 1, 1);
    writeLocal('stats', JSON.stringify(stats));
    return { gain, stats: toLocalStats(stats), badges: null };
  },
  async wordWritten(book, unit, word, hints) {
    const stats = readLocalStats();
    const id = `${book}:${unit}:${word}`;
    const words = (stats.writtenWords ??= []);
    const xp = writeWordXp(hints);
    const firstPass = !(stats.writtenUnits ?? []).includes(progressKey(book, unit));
    const paid = xp > 0 && firstPass && !words.includes(id);
    if (paid) words.push(id);
    const gain = addLocalXp(stats, paid ? xp : 0, 1);
    writeLocal('stats', JSON.stringify(stats));
    return { gain, stats: toLocalStats(stats), badges: null };
  },
  // Значки считает только сервер.
  wordMissed: async () => null,
  async unitWritten(book, unit) {
    const stats = readLocalStats();
    const key = progressKey(book, unit);
    const units = (stats.writtenUnits ??= []);
    const again = (stats.writtenAgain ??= []);
    let xp = 0;
    if (!units.includes(key)) {
      units.push(key);
      xp = 10;
    } else if (!again.includes(`${key}@${todayInTashkent()}`)) {
      again.push(`${key}@${todayInTashkent()}`);
      xp = 10;
    }
    const gain = addLocalXp(stats, xp, 0);
    writeLocal('stats', JSON.stringify(stats));
    return { gain, stats: toLocalStats(stats), badges: null };
  },
  async setGoal(goal) {
    const stats = readLocalStats();
    stats.goal = goal;
    const gain = addLocalXp(stats, 0, 0);
    writeLocal('stats', JSON.stringify(stats));
    return { gain, stats: toLocalStats(stats), badges: null };
  },
  wear: async () => false,
  resetUnit: (book, unit) => writeLocal(progressKey(book, unit), '[]'),
  setReviewsEnabled: () => {},
};

export const backend: Backend = inTelegram ? serverBackend : localBackend;
