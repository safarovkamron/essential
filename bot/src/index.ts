import 'dotenv/config';
import { createBot } from '../../server/bot.js';

// Запуск бота на компьютере — только для разработки. Обычно бот работает на сервере (Vercel).

const token = process.env.BOT_TOKEN;
if (!token) {
  console.error('BOT_TOKEN не найден. Вставьте токен от @BotFather в файл bot/.env');
  process.exit(1);
}

// https-ссылка на приложение со словами.
const webAppUrl = process.env.WEBAPP_URL?.trim() || null;
if (webAppUrl && !webAppUrl.startsWith('https://')) {
  console.error('WEBAPP_URL должен начинаться с https://');
  process.exit(1);
}

const bot = createBot(token, { webAppUrl });

// Если бот уже работает на сервере, локальный запуск отключил бы его. Не даём это сделать случайно.
const webhook = await bot.api.getWebhookInfo();
if (webhook.url) {
  console.error(
    `Бот уже работает на сервере (${webhook.url}), запускать его на компьютере не нужно.\n` +
      'Если всё-таки нужно для разработки: npm run webhook:delete, а после — npm run webhook:set',
  );
  process.exit(1);
}

bot.catch((err) => {
  console.error('Ошибка бота:', err.error);
});

bot.start({
  onStart: (me) => console.log(`Бот @${me.username} запущен на компьютере. Остановить: Ctrl+C`),
});
