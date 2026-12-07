import { getUnitWords, UNITS_PER_BOOK } from '../../../shared/words/index.js';

// Слова лежат в shared/words/ (общие с сервером). Здесь — то, что нужно только приложению.

export {
  BOOK_NUMBERS,
  getUnitWords,
  translation,
  UNITS_PER_BOOK,
  unitsWithWords,
  type Word,
} from '../../../shared/words/index.js';

/** Какие слова ученик уже выучил: ключ юнита → список английских слов. */
export type Progress = Record<string, string[]>;

export function progressKey(book: number, unit: number): string {
  return `p_${book}_${unit}`;
}

export function unitStats(book: number, unit: number, progress: Progress) {
  const words = getUnitWords(book, unit);
  const learned = new Set(progress[progressKey(book, unit)] ?? []);
  return {
    total: words.length,
    learned: words.filter((w) => learned.has(w.en)).length,
  };
}

export function bookStats(book: number, progress: Progress) {
  let total = 0;
  let learned = 0;
  for (let unit = 1; unit <= UNITS_PER_BOOK; unit++) {
    const stats = unitStats(book, unit, progress);
    total += stats.total;
    learned += stats.learned;
  }
  return { total, learned };
}
