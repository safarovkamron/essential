import { createHash, timingSafeEqual } from 'node:crypto';
import { Api } from 'grammy';
import { webAppBaseUrl } from '../../server/bot.js';
import { db } from '../../server/db.js';
import { json } from '../../server/http.js';
import { sendReminders } from '../../server/reminders.js';
import { todayInTashkent } from '../../server/reviews.js';

/**
 * Напоминания о повторении и о серии. Vercel вызывает эту функцию раз в день в 16:00 UTC — это 21:00 по Ташкенту
 * (расписание — «crons» в vercel.json). Vercel подписывает вызов секретом CRON_SECRET; чужие запросы отклоняются.
 */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  const token = process.env.BOT_TOKEN;
  if (!secret || !token) return json({ error: 'server_not_configured' }, 500);
  if (!sameText(request.headers.get('authorization') ?? '', `Bearer ${secret}`)) {
    return json({ error: 'unauthorized' }, 401);
  }

  try {
    return json(await sendReminders(db(), new Api(token), todayInTashkent(), webAppBaseUrl(request)));
  } catch (error) {
    console.error('Ошибка напоминаний:', error);
    return json({ error: 'server_error' }, 500);
  }
}

/** Сравнение без утечки по времени ответа. */
function sameText(a: string, b: string): boolean {
  const hash = (text: string) => createHash('sha256').update(text).digest();
  return timingSafeEqual(hash(a), hash(b));
}
