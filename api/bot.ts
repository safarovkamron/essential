import { webhookCallback } from 'grammy';
import { createBot, webAppBaseUrl, webhookSecret } from '../server/bot.js';
import { json } from '../server/http.js';

let handler: ((request: Request) => Promise<Response>) | undefined;

/** Сюда Telegram присылает все сообщения боту (вебхук). Чужие запросы без секрета отклоняются. */
export async function POST(request: Request): Promise<Response> {
  const token = process.env.BOT_TOKEN;
  if (!token) return json({ error: 'server_not_configured' }, 500);

  handler ??= webhookCallback(createBot(token, { webAppUrl: webAppBaseUrl(request) }), 'std/http', {
    secretToken: webhookSecret(token),
  });
  return handler(request);
}
