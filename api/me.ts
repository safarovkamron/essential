import { db } from '../server/db.js';
import { isLang, json, readJson, route } from '../server/http.js';
import { addMissingCompletedUnits, studentReviews } from '../server/reviews.js';
import { upsertStudent } from '../server/students.js';
import { isTeacher } from '../server/teachers.js';

/**
 * Открытие приложения: регистрирует ученика и возвращает его язык, выученные слова и повторения юнитов.
 * ?lang=ru&lang_at=<время> — язык, выбранный в боте. Он применяется, только если
 * выбран позже, чем язык, сохранённый в базе (например, переключённый в приложении).
 */
export const GET = route(async (request, user) => {
  const sql = db();
  await upsertStudent(sql, user);

  const params = new URL(request.url, 'http://localhost').searchParams;
  const urlLang = params.get('lang');
  const langAt = Number(params.get('lang_at') ?? 0);
  if (isLang(urlLang) && Number.isFinite(langAt) && langAt >= 0) {
    await sql`
      update students
      set lang = ${urlLang}, lang_updated_at = to_timestamp(${langAt})
      where telegram_id = ${user.id}
        and (lang is null or lang_updated_at is null or lang_updated_at < to_timestamp(${langAt}))
    `;
  }

  const [student] = await sql<{ lang: string | null }[]>`
    select lang from students where telegram_id = ${user.id}
  `;
  const learned = await sql<{ book: number; unit: number; word: string }[]>`
    select book, unit, word from word_progress where telegram_id = ${user.id}
  `;
  // Повторения юнитов. Юниты, выученные до появления повторений, сначала встают на повторение.
  await addMissingCompletedUnits(sql, user.id);
  const reviews = await studentReviews(sql, user.id);

  return json({ lang: student?.lang ?? null, learned, reviews, isTeacher: isTeacher(user.id) });
});

/** Ученик выбрал язык в самом приложении. */
export const PATCH = route(async (request, user) => {
  const { lang } = await readJson(request);
  if (!isLang(lang)) return json({ error: 'bad_request' }, 400);

  const sql = db();
  await upsertStudent(sql, user);
  await sql`update students set lang = ${lang}, lang_updated_at = now() where telegram_id = ${user.id}`;
  return json({ ok: true });
});
