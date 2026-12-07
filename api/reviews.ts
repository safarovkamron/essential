import { getUnitWords } from '../shared/words/index.js';
import { db } from '../server/db.js';
import { isInt, json, readJson, route } from '../server/http.js';
import { setReviewsEnabled, todayInTashkent } from '../server/reviews.js';
import { upsertStudent } from '../server/students.js';

/** Ученик отключил ({enabled: false}) или включил ({enabled: true}) повторения юнита. */
export const PATCH = route(async (request, user) => {
  const { book, unit, enabled } = await readJson(request);
  if (!isInt(book, 1, 20) || !isInt(unit, 1, 50) || typeof enabled !== 'boolean') {
    return json({ error: 'bad_request' }, 400);
  }
  if (getUnitWords(book, unit).length === 0) return json({ error: 'bad_request' }, 400);

  const sql = db();
  await upsertStudent(sql, user);
  const review = await setReviewsEnabled(sql, user.id, book, unit, enabled, todayInTashkent());
  return json({ review });
});
