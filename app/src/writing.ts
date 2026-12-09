import type { Word } from './data';
import { shuffle } from './lesson';

// Режим «Писать слова»: ученик видит перевод и пишет слово по-английски.

export interface WriteTask {
  id: number;
  word: Word;
  /** Слово вернулось после ошибки: опыт за него уже не дают, а вторая ошибка — идём дальше. */
  retry: boolean;
}

let lastId = 0;
function makeTask(word: Word, retry: boolean): WriteTask {
  lastId += 1;
  return { id: lastId, word, retry };
}

export function firstWriteTasks(words: readonly Word[]): WriteTask[] {
  return shuffle(words).map((word) => makeTask(word, false));
}

/** Очередь после ответа: ошибка в первый раз — слово вернётся в конце; во второй раз — идём дальше. */
export function afterWrite(queue: readonly WriteTask[], correct: boolean): WriteTask[] {
  const [task, ...rest] = queue;
  return correct || task.retry ? rest : [...rest, makeTask(task.word, true)];
}

/** Сколько раз можно нажать «Открыть букву»: первая буква, последняя, одна случайная. */
export const MAX_HINTS = 3;

const isLetter = (ch: string) => /\p{L}/u.test(ch);

/** Номера букв слова (пробелы, дефисы и апострофы не считаются). */
function letterIndexes(en: string): number[] {
  return [...en].flatMap((ch, i) => (isLetter(ch) ? [i] : []));
}

/**
 * Слово, где видны только открытые буквы: «afraid» → «_ _ _ _ _ _», с открытой первой — «a _ _ _ _ _».
 * Пробелы, дефисы и апострофы видны всегда; между словами — три пробела.
 */
export function maskWord(en: string, revealed: ReadonlySet<number>): string {
  const chars = [...en];
  const words: string[] = [];
  let current: string[] = [];
  chars.forEach((ch, i) => {
    if (ch === ' ') {
      if (current.length > 0) words.push(current.join(' '));
      current = [];
    } else {
      current.push(isLetter(ch) && !revealed.has(i) ? '_' : ch);
    }
  });
  if (current.length > 0) words.push(current.join(' '));
  return words.join('   ');
}

/**
 * Какую букву открыть следующей: сначала первую, потом последнюю, потом одну случайную.
 * null — подсказок больше нет: все 3 использованы или открытая буква показала бы слово целиком
 * (одна буква всегда остаётся скрытой).
 */
export function nextHint(en: string, revealed: ReadonlySet<number>, random = Math.random): number | null {
  const letters = letterIndexes(en);
  const hidden = letters.filter((i) => !revealed.has(i));
  if (revealed.size >= MAX_HINTS || hidden.length < 2) return null;
  const first = letters[0];
  const last = letters[letters.length - 1];
  if (!revealed.has(first)) return first;
  if (!revealed.has(last)) return last;
  return hidden[Math.floor(random() * hidden.length)];
}

function normalize(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[’‘`ʻʼ]/g, "'")
    .replace(/\s+/g, ' ');
}

/** Большие и маленькие буквы и лишние пробелы не важны. */
export function isCorrectWriting(input: string, word: Word): boolean {
  return normalize(input) === normalize(word.en);
}
