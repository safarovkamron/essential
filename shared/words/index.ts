// Словарь: общие типы и функции для приложения и сервера.
// Сами слова лежат в базе (таблица words). Учитель загружает их Excel-файлом через бота (/words).

/** Слово внутри юнита. Переводов может быть несколько. */
export interface Word {
  en: string;
  uz: string[];
  ru: string[];
}

/** Слово вместе с книгой и юнитом — так слова приходят из базы и с сервера. */
export interface WordRow extends Word {
  book: number;
  unit: number;
}

export const BOOK_NUMBERS = [1, 2, 3, 4, 5, 6];
export const UNITS_PER_BOOK = 30;

export interface Dictionary {
  /** Слова юнита по порядку. Пустой список — в юните пока нет слов. */
  unitWords(book: number, unit: number): Word[];
  /** Юниты, в которых есть слова. */
  units(): { book: number; unit: number }[];
}

/** Словарь из списка слов (строки идут по порядку внутри юнита). */
export function buildDictionary(rows: WordRow[]): Dictionary {
  const byUnit = new Map<string, Word[]>();
  for (const { book, unit, en, uz, ru } of rows) {
    const key = `${book}:${unit}`;
    let list = byUnit.get(key);
    if (!list) {
      list = [];
      byUnit.set(key, list);
    }
    list.push({ en, uz, ru });
  }
  return {
    unitWords: (book, unit) => byUnit.get(`${book}:${unit}`) ?? [],
    units: () =>
      [...byUnit.keys()].map((key) => {
        const [book, unit] = key.split(':').map(Number);
        return { book, unit };
      }),
  };
}

export function translation(word: Word, lang: 'uz' | 'ru'): string {
  return word[lang].join(', ');
}
