import { earnedBadges } from '../server/badges.js';
import { db } from '../server/db.js';
import { isInt, json, readJson, route } from '../server/http.js';
import { recordUnitWritten, recordWordMissed, recordWordWritten, studentStats } from '../server/rewards.js';
import { upsertStudent } from '../server/students.js';
import { loadDictionary } from '../server/words.js';

const MAX_BOOK = 20;
const MAX_UNIT = 50;
const MAX_WORD_LENGTH = 80;

/**
 * Режим «Писать слова».
 * {book, unit, word, hints} — слово написано правильно с первой попытки, hints — сколько букв открыто
 * подсказкой (0–3; нет — значит 0);
 * {book, unit, word, missed: true} — ошибка или «Показать ответ» (для «Грамотея»);
 * {book, unit, finished: true} — юнит написан до конца.
 * Опыт и значки считает сервер (server/rewards.ts), в ответе — что ученик получил.
 */
export const POST = route(async (request, user) => {
  const { book, unit, word, hints = 0, missed, finished } = await readJson(request);
  const isWord = typeof word === 'string' && word.length > 0 && word.length <= MAX_WORD_LENGTH;
  if (
    !isInt(book, 1, MAX_BOOK) ||
    !isInt(unit, 1, MAX_UNIT) ||
    !isInt(hints, 0, 3) ||
    (missed !== undefined && missed !== true) ||
    (finished !== undefined && finished !== true) ||
    isWord === (finished === true) ||
    (missed === true && !isWord)
  ) {
    return json({ error: 'bad_request' }, 400);
  }

  const sql = db();
  const now = new Date();
  await upsertStudent(sql, user);
  const unitWords = (await loadDictionary(sql)).unitWords(book, unit);
  const inUnit = isWord && unitWords.some((w) => w.en === word);
  const gain = !isWord
    ? await recordUnitWritten(sql, user.id, { book, unit, hasWords: unitWords.length > 0 }, now)
    : missed === true
      ? await recordWordMissed(sql, user.id, { inUnit }, now)
      : await recordWordWritten(sql, user.id, { book, unit, word, hints, inUnit }, now);
  const badges = gain.badges.length > 0 ? await earnedBadges(sql, user.id) : undefined;
  return json({ ok: true, gain, stats: await studentStats(sql, user.id, now), badges });
});
