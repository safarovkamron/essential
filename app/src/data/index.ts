import {
  buildDictionary,
  UNITS_PER_BOOK,
  type Dictionary,
  type WordRow,
} from '../../../shared/words/index.js';

// Слова приходят с сервера при открытии приложения (App.tsx вызывает setWords).
// Общие типы — в shared/words/. Здесь — то, что нужно только приложению.

export {
  BOOK_NUMBERS,
  translation,
  UNITS_PER_BOOK,
  type Word,
  type WordRow,
} from '../../../shared/words/index.js';

let dictionary: Dictionary = buildDictionary([]);

/** Запоминает слова, полученные с сервера. */
export function setWords(rows: WordRow[]): void {
  dictionary = buildDictionary(rows);
}

export function getUnitWords(book: number, unit: number) {
  return dictionary.unitWords(book, unit);
}

/** Номера юнитов книги, в которых есть слова. */
export function bookUnits(book: number): number[] {
  return Array.from({ length: UNITS_PER_BOOK }, (_, i) => i + 1).filter(
    (unit) => getUnitWords(book, unit).length > 0,
  );
}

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
