import 'dotenv/config';
import { Api } from 'grammy';
import { webhookSecret } from '../../server/bot.js';

// npm run webhook:set    — бот работает на сервере (Telegram присылает сообщения на Vercel)
// npm run webhook:delete — отключить сервер, чтобы запустить бота на компьютере (npm run dev)
// npm run webhook:info   — посмотреть, где сейчас работает бот

const token = process.env.BOT_TOKEN;
const appUrl = process.env.WEBAPP_URL?.trim();
if (!token || !appUrl) {
  console.error('Заполните BOT_TOKEN и WEBAPP_URL в файле bot/.env');
  process.exit(1);
}

const api = new Api(token);
const action = process.argv[2];

if (action === 'set') {
  const url = new URL('/api/bot', appUrl).toString();
  await api.setWebhook(url, {
    secret_token: webhookSecret(token),
    allowed_updates: ['message', 'callback_query'],
  });
  console.log(`Готово: бот работает на сервере (${url})`);
} else if (action === 'delete') {
  await api.deleteWebhook();
  console.log('Сервер отключён. Теперь бота можно запустить на компьютере: npm run dev');
}

const info = await api.getWebhookInfo();
console.log({
  адрес: info.url || '(нет — бот работает на компьютере или выключен)',
  ждут_обработки: info.pending_update_count,
  последняя_ошибка: info.last_error_message ?? 'нет',
});
