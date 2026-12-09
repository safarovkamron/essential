import { earnedBadges } from '../server/badges.js';
import { db } from '../server/db.js';
import { isInt, json, readJson, route } from '../server/http.js';
import { recordUnitWritten, recordWordWritten, studentStats } from '../server/rewards.js';
import { upsertStudent } from '../server/students.js';
import { loadDictionary } from '../server/words.js';

const MAX_BOOK = 20;
const MAX_UNIT = 50;
const MAX_WORD_LENGTH = 80;

/**
 * Режим «Писать слова».
 * {book, unit, word, hints} — слово написано правильно с первой попытки, hints — сколько букв открыто
 * подсказкой (0–3; нет — значит 0);
 * {book, unit, finished: true} — юнит написан до конца.
 * Опыт считает сервер (server/rewards.ts), в ответе — что ученик получил.
 */
export const POST = route(async (request, user) => {
  const { book, unit, word, hints = 0, finished } = await readJson(request);
  const isWord = typeof word === 'string' && word.length > 0 && word.length <= MAX_WORD_LENGTH;
  if (!isInt(book, 1, MAX_BOOK) || !isInt(unit, 1, MAX_UNIT) || isWord === (finished === true) || !isInt(hints, 0, 3)) {
    return json({ error: 'bad_request' }, 400);
  }

  const sql = db();
  const now = new Date();
  await upsertStudent(sql, user);
  const unitWords = (await loadDictionary(sql)).unitWords(book, unit);
  const gain = isWord
    ? await recordWordWritten(sql, user.id, { book, unit, word, hints, inUnit: unitWords.some((w) => w.en === word) }, now)
    : await recordUnitWritten(sql, user.id, { book, unit, hasWords: unitWords.length > 0 }, now);
  const badges = gain.badges.length > 0 ? await earnedBadges(sql, user.id) : undefined;
  return json({ ok: true, gain, stats: await studentStats(sql, user.id, now), badges });
});
