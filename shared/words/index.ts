import { essential1 } from './essential1.js';
import type { RawWord, Word } from './types.js';

// Словарь. Его используют и приложение (app/), и сервер (бот присылает из него вопросы).

export type { RawWord, Word } from './types.js';

export const BOOK_NUMBERS = [1, 2, 3, 4, 5, 6];
export const UNITS_PER_BOOK = 30;

// Номер книги → номер юнита → слова. Новую книгу добавляйте сюда.
const BOOKS: Record<number, Record<number, RawWord[]>> = {
  1: essential1,
};

const asList = (value: string | string[]) => (Array.isArray(value) ? value : [value]);

export function getUnitWords(book: number, unit: number): Word[] {
  return (BOOKS[book]?.[unit] ?? []).map((w) => ({
    en: w.en,
    uz: asList(w.uz),
    ru: asList(w.ru),
  }));
}

export function unitsWithWords(): { book: number; unit: number }[] {
  return Object.entries(BOOKS).flatMap(([book, units]) =>
    Object.keys(units).map((unit) => ({ book: Number(book), unit: Number(unit) })),
  );
}

export function translation(word: Word, lang: 'uz' | 'ru'): string {
  return word[lang].join(', ');
}
