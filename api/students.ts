import { db } from '../server/db.js';
import { json, route } from '../server/http.js';
import { isTeacher } from '../server/teachers.js';
import { badgeDef, isBadgeId } from '../shared/badges.js';

interface Row {
  id: string;
  first_name: string;
  last_name: string | null;
  username: string | null;
  lang: string | null;
  words_learned: number;
  mistakes: number;
  last_seen_at: Date;
  worn_badge: string | null;
}

/** Список учеников с прогрессом и значком, который ученик носит. Только для учителей. */
export const GET = route(async (_request, user) => {
  if (!isTeacher(user.id)) return json({ error: 'forbidden' }, 403);

  const rows = await db()<Row[]>`
    select
      summary.telegram_id::text as id,
      summary.first_name,
      summary.last_name,
      summary.username,
      summary.lang,
      summary.words_learned::int as words_learned,
      summary.mistakes::int as mistakes,
      summary.last_seen_at,
      s.worn_badge
    from student_summary summary
    left join students s on s.telegram_id = summary.telegram_id
    order by summary.last_seen_at desc
    limit 1000
  `;

  return json({
    students: rows.map((r) => ({
      id: r.id,
      firstName: r.first_name,
      lastName: r.last_name,
      username: r.username,
      lang: r.lang,
      wordsLearned: r.words_learned,
      mistakes: r.mistakes,
      lastSeenAt: r.last_seen_at,
      badge: isBadgeId(r.worn_badge) ? badgeDef(r.worn_badge).emoji : null,
    })),
  });
});
