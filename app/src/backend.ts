import { progressKey, unitsWithWords, type Progress } from './data';
import { isLang, type Lang } from './i18n';
import { inTelegram, tg } from './tg';

/** Где хранятся язык и прогресс ученика. */
export interface Backend {
  /** urlLang/urlLangAt — язык, выбранный в боте, и когда он выбран (секунды). */
  load(urlLang: Lang | null, urlLangAt: number): Promise<{ lang: Lang | null; progress: Progress }>;
  setLang(lang: Lang): void;
  wordLearned(book: number, unit: number, word: string, mistakes: number): void;
  resetUnit(book: number, unit: number): void;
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
}

const serverBackend: Backend = {
  async load(urlLang, urlLangAt) {
    const query = urlLang ? `?lang=${urlLang}&lang_at=${urlLangAt}` : '';
    const data = (await call('GET', `/api/me${query}`)) as MeResponse;
    const progress: Progress = {};
    for (const { book, unit, word } of data.learned) {
      (progress[progressKey(book, unit)] ??= []).push(word);
    }
    return { lang: isLang(data.lang) ? data.lang : null, progress };
  },
  setLang: (lang) => send('PATCH', '/api/me', { lang }),
  wordLearned: (book, unit, word, mistakes) => send('POST', '/api/progress', { book, unit, word, mistakes }),
  resetUnit: (book, unit) => send('DELETE', `/api/progress?book=${book}&unit=${unit}`),
};

// ---------- В обычном браузере (проверка на компьютере): память браузера ----------

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // хранилище недоступно (например, приватный режим) — просто не сохраняем
  }
}

const localBackend: Backend = {
  async load(urlLang) {
    if (urlLang) writeLocal('lang', urlLang);
    const progress: Progress = {};
    for (const { book, unit } of unitsWithWords()) {
      const key = progressKey(book, unit);
      progress[key] = parseList(readLocal(key));
    }
    const lang = readLocal('lang');
    return { lang: isLang(lang) ? lang : null, progress };
  },
  setLang: (lang) => writeLocal('lang', lang),
  wordLearned(book, unit, word) {
    const key = progressKey(book, unit);
    const list = parseList(readLocal(key));
    if (!list.includes(word)) writeLocal(key, JSON.stringify([...list, word]));
  },
  resetUnit: (book, unit) => writeLocal(progressKey(book, unit), '[]'),
};

export const backend: Backend = inTelegram ? serverBackend : localBackend;
