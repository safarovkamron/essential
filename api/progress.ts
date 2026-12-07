import { earnedBadges } from '../server/badges.js';
import { db } from '../server/db.js';
import { isInt, json, readJson, route } from '../server/http.js';
import { markUnitCompleted, todayInTashkent } from '../server/reviews.js';
import { recordWordLearned, studentStats } from '../server/rewards.js';
import { upsertStudent } from '../server/students.js';
import { loadDictionary } from '../server/words.js';

const MAX_BOOK = 20;
const MAX_UNIT = 50;
const MAX_WORD_LENGTH = 80;

/**
 * Ученик выучил слово. mistakes — все ошибки на этом слове, typos — из них ошибки при вводе по-английски
 * (для «Грамотея»; старое приложение их не присылает — тогда считаем по всем ошибкам).
 */
export const POST = route(async (request, user) => {
  const { book, unit, word, mistakes, typos } = await readJson(request);
  if (
    !isInt(book, 1, MAX_BOOK) ||
    !isInt(unit, 1, MAX_UNIT) ||
    typeof word !== 'string' ||
    word.length === 0 ||
    word.length > MAX_WORD_LENGTH ||
    !isInt(mistakes, 0, 1000) ||
    (typos !== undefined && !isInt(typos, 0, 1000))
  ) {
    return json({ error: 'bad_request' }, 400);
  }

  const sql = db();
  const now = new Date();
  await upsertStudent(sql, user);
  const unitWords = (await loadDictionary(sql)).unitWords(book, unit);
  // inserted = false — то же слово пришло ещё раз (например, приложение повторило отправку).
  const [row] = await sql<{ inserted: boolean }[]>`
    insert into word_progress (telegram_id, book, unit, word, mistakes)
    values (${user.id}, ${book}, ${unit}, ${word}, ${mistakes})
    on conflict (telegram_id, book, unit, word) do update set
      mistakes = excluded.mistakes,
      learned_at = now()
    returning (xmax = 0) as inserted
  `;
  // Последнее слово юнита → юнит встаёт на повторение (бот напомнит через 1, 3, 7, 14 и 30 дней).
  const unitComplete = await markUnitCompleted(sql, user.id, book, unit, todayInTashkent(now));
  // Опыт, монеты, цель дня и серия.
  const gain = await recordWordLearned(
    sql,
    user.id,
    {
      book,
      unit,
      word,
      inUnit: unitWords.some((w) => w.en === word),
      unitWordCount: unitWords.length,
      inserted: row.inserted,
      unitComplete,
      typedPerfect: (typos ?? mistakes) === 0,
    },
    now,
  );
  // Если появились новые значки, сразу присылаем всю коллекцию, чтобы профиль был свежим.
  const badges = gain.badges.length > 0 ? await earnedBadges(sql, user.id) : undefined;
  return json({ ok: true, gain, stats: await studentStats(sql, user.id, now), badges });
});

/** «Учить заново»: стирает прогресс ученика по юниту и его повторения. */
export const DELETE = route(async (request, user) => {
  const params = new URL(request.url, 'http://localhost').searchParams;
  const book = Number(params.get('book'));
  const unit = Number(params.get('unit'));
  if (!isInt(book, 1, MAX_BOOK) || !isInt(unit, 1, MAX_UNIT)) return json({ error: 'bad_request' }, 400);

  await db().begin(async (tx) => {
    await tx`delete from unit_reviews where telegram_id = ${user.id} and book = ${book} and unit = ${unit}`;
    await tx`delete from word_progress where telegram_id = ${user.id} and book = ${book} and unit = ${unit}`;
  });
  return json({ ok: true });
});
