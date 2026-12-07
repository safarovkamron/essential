import { readSheet } from 'read-excel-file/node';
import writeXlsxFile from 'write-excel-file/node';
import { BOOK_NUMBERS, UNITS_PER_BOOK, type Word, type WordRow } from '../shared/words/index.js';

// Excel-файл со словами. Столбцы: книга, юнит, English, O'zbekcha, Русский. Одна строка — одно слово.
// Несколько вариантов перевода пишутся через запятую.

export const MAX_WORD_LENGTH = 80;
/** Меньше слов нельзя: в вопросах 4 варианта ответа из того же юнита. */
export const MIN_UNIT_WORDS = 4;
/** Обычно в юните столько слов; если иначе — бот предупреждает. */
export const USUAL_UNIT_WORDS = 20;

const HEADER = ['Kitob · Книга', 'Unit · Юнит', 'English', "O'zbekcha", 'Русский'];
/** Строка-пример во второй строке шаблона. Бот её пропускает, поэтому учитель может её не удалять. */
const EXAMPLE = ['1–6', '1–30', 'clever', 'aqlli, ziyrak', 'умный, сообразительный'];
const COLUMNS = [{ width: 12 }, { width: 12 }, { width: 22 }, { width: 40 }, { width: 32 }];

export type RowProblem = 'book' | 'unit' | 'english' | 'englishLong' | 'uz' | 'ru' | 'duplicate';

export interface RowError {
  /** Номер строки, как в Excel (с 1). */
  row: number;
  problem: RowProblem;
  /** Для «duplicate»: строка, где это слово уже есть. */
  firstRow?: number;
}

export interface FileUnit {
  book: number;
  unit: number;
  words: Word[];
  /** В строках этого юнита есть ошибки — его нельзя сохранять. */
  hasErrors: boolean;
}

export interface ParsedFile {
  units: FileUnit[];
  errors: RowError[];
}

type Cell = string | number | boolean | Date | null | undefined;

function text(cell: Cell): string {
  if (cell === null || cell === undefined) return '';
  return String(cell).replace(/\s+/g, ' ').trim();
}

function wholeNumber(cell: Cell, min: number, max: number): number | null {
  const value = Number(text(cell));
  return text(cell) !== '' && Number.isInteger(value) && value >= min && value <= max ? value : null;
}

/** «aqlli, ziyrak» → ['aqlli', 'ziyrak']. Разделители: запятая, точка с запятой, новая строка. */
function variants(cell: Cell): string[] {
  if (cell === null || cell === undefined) return [];
  return String(cell)
    .split(/[,;\n]/)
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/**
 * Разбирает строки таблицы. Пропускаются: первая строка, если это заголовок (в первом столбце не число),
 * и строка-пример из шаблона.
 */
export function parseWordRows(rows: Cell[][]): ParsedFile {
  const units = new Map<string, FileUnit>();
  const firstRowOfWord = new Map<string, number>();
  const errors: RowError[] = [];
  const maxBook = Math.max(...BOOK_NUMBERS);

  rows.forEach((cells, index) => {
    const row = index + 1;
    const [bookCell, unitCell, enCell, uzCell, ruCell] = cells;
    if (cells.slice(0, 5).every((cell) => text(cell) === '')) return; // пустая строка
    if (index === 0 && wholeNumber(bookCell, -Infinity, Infinity) === null) return; // заголовок
    if (text(bookCell) === EXAMPLE[0]) return; // пример из шаблона

    const book = wholeNumber(bookCell, 1, maxBook);
    const unit = wholeNumber(unitCell, 1, UNITS_PER_BOOK);
    const en = text(enCell);
    const uz = variants(uzCell);
    const ru = variants(ruCell);

    const problems: RowError[] = [];
    if (book === null) problems.push({ row, problem: 'book' });
    if (unit === null) problems.push({ row, problem: 'unit' });
    if (en === '') problems.push({ row, problem: 'english' });
    else if (en.length > MAX_WORD_LENGTH) problems.push({ row, problem: 'englishLong' });
    if (uz.length === 0) problems.push({ row, problem: 'uz' });
    if (ru.length === 0) problems.push({ row, problem: 'ru' });

    if (book === null || unit === null) {
      errors.push(...problems);
      return;
    }

    const key = `${book}:${unit}`;
    let fileUnit = units.get(key);
    if (!fileUnit) {
      fileUnit = { book, unit, words: [], hasErrors: false };
      units.set(key, fileUnit);
    }

    if (en !== '') {
      const wordKey = `${key}:${en.toLowerCase()}`;
      const firstRow = firstRowOfWord.get(wordKey);
      if (firstRow !== undefined) problems.push({ row, problem: 'duplicate', firstRow });
      else firstRowOfWord.set(wordKey, row);
    }

    if (problems.length > 0) {
      errors.push(...problems);
      fileUnit.hasErrors = true;
      return;
    }
    fileUnit.words.push({ en, uz, ru });
  });

  const sorted = [...units.values()].sort((a, b) => a.book - b.book || a.unit - b.unit);
  return { units: sorted, errors };
}

/** Читает первый лист Excel-файла. Бросает ошибку, если это не .xlsx. */
export async function readWordFile(file: ArrayBuffer | Buffer): Promise<ParsedFile> {
  const rows = await readSheet(file);
  return parseWordRows(rows);
}

const header = () => HEADER.map((value) => ({ value, fontWeight: 'bold' as const }));

/** Пустой шаблон для новых слов: заголовок и строка-пример (серым курсивом). */
export async function buildTemplateFile(): Promise<Buffer> {
  const example = EXAMPLE.map((value) => ({ value, fontStyle: 'italic' as const, textColor: '#888888' }));
  return writeXlsxFile([header(), example], { sheet: 'Words', stickyRowsCount: 1, columns: COLUMNS }).toBuffer();
}

/** Excel-файл со всеми словами — учитель исправляет его и присылает обратно. */
export async function buildWordFile(words: WordRow[]): Promise<Buffer> {
  const rows = words.map((w) => [w.book, w.unit, w.en, w.uz.join(', '), w.ru.join(', ')]);
  return writeXlsxFile([header(), ...rows], { sheet: 'Words', stickyRowsCount: 1, columns: COLUMNS }).toBuffer();
}
