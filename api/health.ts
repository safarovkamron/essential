import { db, hasDatabaseUrl } from '../server/db.js';
import { json } from '../server/http.js';

/** Проверка, что сервер настроен: /api/health. Секреты не показывает, только «есть / нет». */
export async function GET(): Promise<Response> {
  const result: Record<string, unknown> = {
    region: process.env.VERCEL_REGION ?? null,
    botToken: Boolean(process.env.BOT_TOKEN),
    cronSecret: Boolean(process.env.CRON_SECRET),
    databaseUrl: hasDatabaseUrl(),
  };

  try {
    const rows = await db()<{ name: string }[]>`select name from schema_migrations order by name`;
    result.database = 'ok';
    result.migrations = rows.map((row) => row.name);
  } catch (error) {
    result.database = (error as { code?: string }).code ?? 'error';
  }

  return json(result);
}
