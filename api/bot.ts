import { webhookCallback } from 'grammy';
import { createBot, webhookSecret } from '../server/bot.js';
import { json } from '../server/http.js';

let handler: ((request: Request) => Promise<Response>) | undefined;

/** Адрес приложения: из настройки WEBAPP_URL, иначе основной адрес сайта на Vercel. */
function webAppBaseUrl(request: Request): string {
  if (process.env.WEBAPP_URL) return process.env.WEBAPP_URL;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return `https://${new URL(request.url).host}`;
}

/** Сюда Telegram присылает все сообщения боту (вебхук). Чужие запросы без секрета отклоняются. */
export async function POST(request: Request): Promise<Response> {
  const token = process.env.BOT_TOKEN;
  if (!token) return json({ error: 'server_not_configured' }, 500);

  handler ??= webhookCallback(createBot(token, { webAppUrl: webAppBaseUrl(request) }), 'std/http', {
    secretToken: webhookSecret(token),
  });
  return handler(request);
}
