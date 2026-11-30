import { db } from '../server/db.js';
import { json, route } from '../server/http.js';
import { isTeacher } from '../server/teachers.js';

interface Row {
  id: string;
  first_name: string;
  last_name: string | null;
  username: string | null;
  lang: string | null;
  words_learned: number;
  mistakes: number;
  last_seen_at: Date;
}

/** Список учеников с прогрессом. Только для учителей. */
export const GET = route(async (_request, user) => {
  if (!isTeacher(user.id)) return json({ error: 'forbidden' }, 403);

  const rows = await db()<Row[]>`
    select
      telegram_id::text as id,
      first_name,
      last_name,
      username,
      lang,
      words_learned::int as words_learned,
      mistakes::int as mistakes,
      last_seen_at
    from student_summary
    order by last_seen_at desc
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
    })),
  });
});
