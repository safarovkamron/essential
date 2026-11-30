import { createHash } from 'node:crypto';
import { Bot, InlineKeyboard } from 'grammy';
import type { BotFullInfo } from 'grammy/types';

// Весь бот. Работает и на сервере (api/bot.ts, вебхук), и на компьютере (bot/, для разработки).

type Lang = 'uz' | 'ru';

const TEXTS: Record<Lang, { chosen: string; pressButton: string; open: string; noApp: string }> = {
  uz: {
    chosen: "Til: O'zbekcha ✅",
    pressButton: "So'zlarni o'rganish uchun tugmani bosing.",
    open: '📚 Ochish',
    noApp: 'Ilova hali ulanmagan. Tez orada! ⏳',
  },
  ru: {
    chosen: 'Язык: Русский ✅',
    pressButton: 'Нажмите кнопку, чтобы учить слова.',
    open: '📚 Открыть',
    noApp: 'Приложение ещё не подключено. Скоро! ⏳',
  },
};

/**
 * Ссылка на приложение с выбранным языком: https://.../?lang=uz&lang_at=<время выбора>.
 * По времени приложение понимает, что новее: язык из бота или выбранный в самом приложении.
 */
export function appUrl(base: string, lang: Lang): string {
  const url = new URL(base);
  url.searchParams.set('lang', lang);
  url.searchParams.set('lang_at', String(Math.floor(Date.now() / 1000)));
  return url.toString();
}

/**
 * Секрет вебхука: Telegram присылает его с каждым сообщением, а сервер сверяет.
 * Получается из токена бота, поэтому отдельная настройка не нужна.
 */
export function webhookSecret(token: string): string {
  return createHash('sha256').update(`webhook:${token}`).digest('hex');
}

export interface BotOptions {
  /** Адрес приложения (https). Без него бот работает, но без кнопки «Открыть». */
  webAppUrl: string | null;
  /** Данные бота, если они уже известны (для проверок). */
  botInfo?: BotFullInfo;
}

export function createBot(token: string, { webAppUrl, botInfo }: BotOptions): Bot {
  const bot = new Bot(token, { botInfo });

  // Ошибка в одном сообщении не должна ломать бота: записываем её и идём дальше.
  // (Иначе Telegram будет снова и снова присылать то же сообщение.)
  bot.use(async (_ctx, next) => {
    try {
      await next();
    } catch (error) {
      console.error('Ошибка бота:', error);
    }
  });

  const askLanguage = new InlineKeyboard().text("🇺🇿 O'zbekcha", 'lang:uz').text('🇷🇺 Русский', 'lang:ru');

  bot.command(['start', 'language'], async (ctx) => {
    await ctx.reply('Tilni tanlang · Выберите язык', { reply_markup: askLanguage });
  });

  // Номер ученика или учителя в Telegram. Учителю он нужен для настройки TEACHER_IDS на Vercel.
  bot.command('id', async (ctx) => {
    if (!ctx.from) return;
    const id = `<code>${ctx.from.id}</code>`;
    await ctx.reply(`Sizning Telegram ID: ${id}\nВаш Telegram ID: ${id}`, { parse_mode: 'HTML' });
  });

  bot.callbackQuery(['lang:uz', 'lang:ru'], async (ctx) => {
    const lang: Lang = ctx.callbackQuery.data === 'lang:ru' ? 'ru' : 'uz';
    const t = TEXTS[lang];
    await ctx.answerCallbackQuery();

    if (!webAppUrl) {
      await ctx.editMessageText(`${t.chosen}\n${t.noApp}`);
      return;
    }

    const url = appUrl(webAppUrl, lang);

    // Кнопка «Открыть» слева от поля ввода. Telegram запоминает её для этого ученика.
    if (ctx.chat) {
      await ctx.api.setChatMenuButton({
        chat_id: ctx.chat.id,
        menu_button: { type: 'web_app', text: t.open, web_app: { url } },
      });
    }

    await ctx.editMessageText(`${t.chosen}\n${t.pressButton}`, {
      reply_markup: new InlineKeyboard().webApp(t.open, url),
    });
  });

  return bot;
}
