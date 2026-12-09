import { earnedBadges, wearBadge, wornBadge } from '../server/badges.js';
import { db } from '../server/db.js';
import { isLang, json, readJson, route } from '../server/http.js';
import { addMissingCompletedUnits, studentReviews } from '../server/reviews.js';
import { setDailyGoal, studentStats, writtenUnits } from '../server/rewards.js';
import { upsertStudent } from '../server/students.js';
import { isTeacher } from '../server/teachers.js';
import { isBadgeId } from '../shared/badges.js';
import { isDailyGoal } from '../shared/stats.js';

/**
 * Открытие приложения: регистрирует ученика и возвращает его язык, выученные слова, повторения юнитов,
 * написанные юниты, опыт, уровень, цель дня, серию и значки.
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
  // Опыт, уровень, цель дня и серия (монеты пока не показываем).
  const stats = await studentStats(sql, user.id);

  return json({
    lang: student?.lang ?? null,
    learned,
    reviews,
    // Юниты, написанные до конца в режиме «Писать слова».
    written: await writtenUnits(sql, user.id),
    stats,
    badges: await earnedBadges(sql, user.id),
    wornBadge: await wornBadge(sql, user.id),
    isTeacher: isTeacher(user.id),
  });
});

/**
 * Ученик выбрал в самом приложении язык ({lang}), цель дня ({goal}: 25, 50 или 100)
 * или значок, который носит ({wear}: id значка или null — снять).
 */
export const PATCH = route(async (request, user) => {
  const { lang, goal, wear } = await readJson(request);
  if (lang === undefined && goal === undefined && wear === undefined) return json({ error: 'bad_request' }, 400);
  if (lang !== undefined && !isLang(lang)) return json({ error: 'bad_request' }, 400);
  if (goal !== undefined && !isDailyGoal(goal)) return json({ error: 'bad_request' }, 400);
  if (wear !== undefined && wear !== null && !isBadgeId(wear)) return json({ error: 'bad_request' }, 400);

  const sql = db();
  await upsertStudent(sql, user);
  // Значок проверяем первым: если его нет у ученика, ничего не меняем.
  if (wear !== undefined && !(await wearBadge(sql, user.id, wear))) return json({ error: 'not_earned' }, 400);
  if (lang !== undefined) {
    await sql`update students set lang = ${lang}, lang_updated_at = now() where telegram_id = ${user.id}`;
  }
  if (goal === undefined) return json({ ok: true });

  const now = new Date();
  const gain = await setDailyGoal(sql, user.id, goal, now);
  const badges = gain.badges.length > 0 ? await earnedBadges(sql, user.id) : undefined;
  return json({ ok: true, gain, stats: await studentStats(sql, user.id, now), badges });
});
