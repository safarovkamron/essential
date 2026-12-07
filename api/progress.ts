import { db } from '../server/db.js';
import { isInt, json, readJson, route } from '../server/http.js';
import { markUnitCompleted, todayInTashkent } from '../server/reviews.js';
import { upsertStudent } from '../server/students.js';

const MAX_BOOK = 20;
const MAX_UNIT = 50;
const MAX_WORD_LENGTH = 80;

/** Ученик выучил слово. */
export const POST = route(async (request, user) => {
  const { book, unit, word, mistakes } = await readJson(request);
  if (
    !isInt(book, 1, MAX_BOOK) ||
    !isInt(unit, 1, MAX_UNIT) ||
    typeof word !== 'string' ||
    word.length === 0 ||
    word.length > MAX_WORD_LENGTH ||
    !isInt(mistakes, 0, 1000)
  ) {
    return json({ error: 'bad_request' }, 400);
  }

  const sql = db();
  await upsertStudent(sql, user);
  await sql`
    insert into word_progress (telegram_id, book, unit, word, mistakes)
    values (${user.id}, ${book}, ${unit}, ${word}, ${mistakes})
    on conflict (telegram_id, book, unit, word) do update set
      mistakes = excluded.mistakes,
      learned_at = now()
  `;
  // Последнее слово юнита → юнит встаёт на повторение (бот напомнит через 1, 3, 7, 14 и 30 дней).
  await markUnitCompleted(sql, user.id, book, unit, todayInTashkent());
  return json({ ok: true });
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
