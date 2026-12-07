import { db } from '../server/db.js';
import { loadWordRows } from '../server/words.js';

/**
 * Все слова для приложения: [{book, unit, en, uz, ru}] по порядку.
 * Без входа: слова не секрет (раньше они лежали прямо в коде сайта).
 * Vercel держит ответ в кэше 10 секунд, поэтому новые слова ученики видят почти сразу.
 */
export async function GET(): Promise<Response> {
  try {
    const words = await loadWordRows(db());
    return Response.json(
      { words },
      { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=10, stale-while-revalidate=60' } },
    );
  } catch (error) {
    console.error(error);
    return Response.json({ error: 'server_error' }, { status: 500 });
  }
}
