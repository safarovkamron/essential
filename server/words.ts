import { buildDictionary, type Dictionary, type WordRow } from '../shared/words/index.js';
import type { Sql } from './db.js';

// Слова из базы. Чтобы не читать базу на каждый ответ в боте, словарь хранится в памяти 30 секунд.

const CACHE_MS = 30_000;
let cached: { dictionary: Dictionary; at: number } | undefined;

/** Все слова по порядку: книга, юнит, место в юните. */
export async function loadWordRows(sql: Sql): Promise<WordRow[]> {
  const rows = await sql<WordRow[]>`
    select book, unit, en, uz, ru from words order by book, unit, position
  `;
  return [...rows];
}

export async function loadDictionary(sql: Sql, now = Date.now()): Promise<Dictionary> {
  if (cached && now - cached.at < CACHE_MS) return cached.dictionary;
  const dictionary = buildDictionary(await loadWordRows(sql));
  cached = { dictionary, at: now };
  return dictionary;
}

/** Слова изменились (учитель загрузил файл) — в следующий раз прочитать заново. */
export function forgetDictionary(): void {
  cached = undefined;
}
