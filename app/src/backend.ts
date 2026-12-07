import { progressKey, type Progress, type WordRow } from './data';
import { isLang, type Lang } from './i18n';
import { inTelegram, tg } from './tg';

/** Ученик в списке учителя. */
export interface StudentInfo {
  id: string;
  firstName: string;
  lastName: string | null;
  username: string | null;
  wordsLearned: number;
  mistakes: number;
  lastSeenAt: string;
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
  isTeacher: boolean;
}

/** Где хранятся язык и прогресс ученика. */
export interface Backend {
  /** urlLang/urlLangAt — язык, выбранный в боте, и когда он выбран (секунды). */
  load(urlLang: Lang | null, urlLangAt: number): Promise<LoadResult>;
  setLang(lang: Lang): void;
  wordLearned(book: number, unit: number, word: string, mistakes: number): void;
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

/** Отправляет изменение на сервер; при плохом интернете повторяет ещё 3 раза. */
function send(method: string, path: string, body?: unknown, attempt = 1) {
  call(method, path, body).catch((error) => {
    if (attempt < MAX_ATTEMPTS) {
      window.setTimeout(() => send(method, path, body, attempt + 1), 1000 * 2 ** attempt);
    } else {
      console.error('Не удалось сохранить на сервере', error);
    }
  });
}

interface MeResponse {
  lang: unknown;
  learned: { book: number; unit: number; word: string }[];
  reviews?: ({ book: number; unit: number } & ReviewInfo)[];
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
      isTeacher: data.isTeacher === true,
    };
  },
  setLang: (lang) => send('PATCH', '/api/me', { lang }),
  wordLearned: (book, unit, word, mistakes) => send('POST', '/api/progress', { book, unit, word, mistakes }),
  resetUnit: (book, unit) => send('DELETE', `/api/progress?book=${book}&unit=${unit}`),
  setReviewsEnabled: (book, unit, enabled) => send('PATCH', '/api/reviews', { book, unit, enabled }),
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

const localBackend: Backend = {
  async load(urlLang) {
    if (urlLang) writeLocal('lang', urlLang);
    const progress: Progress = {};
    for (const key of localKeys()) {
      if (/^p_\d+_\d+$/.test(key)) progress[key] = parseList(readLocal(key));
    }
    const lang = readLocal('lang');
    // Повторения присылает бот, поэтому в обычном браузере их нет.
    return { lang: isLang(lang) ? lang : null, progress, reviews: {}, isTeacher: demoTeacher };
  },
  async loadStudents() {
    return demoTeacher ? DEMO_STUDENTS : [];
  },
  setLang: (lang) => writeLocal('lang', lang),
  wordLearned(book, unit, word) {
    const key = progressKey(book, unit);
    const list = parseList(readLocal(key));
    if (!list.includes(word)) writeLocal(key, JSON.stringify([...list, word]));
  },
  resetUnit: (book, unit) => writeLocal(progressKey(book, unit), '[]'),
  setReviewsEnabled: () => {},
};

export const backend: Backend = inTelegram ? serverBackend : localBackend;
