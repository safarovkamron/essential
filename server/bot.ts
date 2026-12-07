import { createHash } from 'node:crypto';
import { Bot, InlineKeyboard } from 'grammy';
import type { BotFullInfo } from 'grammy/types';
import { getUnitWords } from '../shared/words/index.js';
import { db, hasDatabaseUrl } from './db.js';
import { markStudentActive } from './students.js';
import {
  answerFeedback,
  firstQuestion,
  parseAnswerData,
  parseStartData,
  QUIZ_TEXTS,
  questionMessage,
  summaryMessage,
  type QuizState,
} from './quiz.js';
import {
  addMissingCompletedUnits,
  addMistake,
  dueReviews,
  finishReview,
  openReviews,
  studentLang,
  todayInTashkent,
} from './reviews.js';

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
    // Ученик вернулся к боту — напоминания снова приходят. Без базы бот просто отвечает.
    if (ctx.from && hasDatabaseUrl()) {
      await markStudentActive(db(), ctx.from.id).catch((error) => console.error('Ошибка базы:', error));
    }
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

  // ---------- Повторение юнитов (тексты и кнопки — в quiz.ts) ----------

  // /review — повторить сейчас. Если по плану ничего нет, бот даёт дополнительное повторение.
  bot.command('review', async (ctx) => {
    if (!ctx.from) return;
    const fallback: Lang = ctx.from.language_code === 'ru' ? 'ru' : 'uz';
    if (!hasDatabaseUrl()) {
      await ctx.reply(QUIZ_TEXTS[fallback].unavailable);
      return;
    }
    const sql = db();
    await markStudentActive(sql, ctx.from.id);
    const lang = (await studentLang(sql, ctx.from.id)) ?? fallback;
    // Юниты, выученные до появления повторений, тоже встают на повторение.
    await addMissingCompletedUnits(sql, ctx.from.id);
    // Первым идёт юнит, повторение которого наступило раньше всех.
    const [review] = await openReviews(sql, ctx.from.id);
    if (!review) {
      await ctx.reply(QUIZ_TEXTS[lang].nothing);
      return;
    }
    const message = await firstQuestion(sql, ctx.from.id, lang, review.book, review.unit);
    await ctx.reply(message.text, { parse_mode: 'HTML', reply_markup: message.reply_markup });
  });

  // Ответ на вопрос.
  bot.callbackQuery(/^r:/, async (ctx) => {
    const answer = parseAnswerData(ctx.callbackQuery.data);
    if (!answer || !hasDatabaseUrl()) {
      await ctx.answerCallbackQuery();
      return;
    }
    const { pos, chosen } = answer;
    const correct = chosen === answer.ids[pos];
    const state: QuizState = {
      lang: answer.lang,
      book: answer.book,
      unit: answer.unit,
      ids: answer.ids,
      wrong: correct ? answer.wrong : answer.wrong | (1 << pos),
    };
    await ctx.answerCallbackQuery({ text: answerFeedback(state, pos, correct) });

    const sql = db();
    const studentId = ctx.from.id;
    // Ученик отвечает на напоминание — бот продолжит напоминать (на правильные ответы в середине база не нужна).
    if (pos === 0 || pos + 1 === state.ids.length) await markStudentActive(sql, studentId);
    if (!correct) {
      const word = getUnitWords(state.book, state.unit)[state.ids[pos]];
      await addMistake(sql, studentId, state.book, state.unit, word.en);
    }

    if (pos + 1 < state.ids.length) {
      const message = questionMessage(state, pos + 1);
      await ctx.editMessageText(message.text, { parse_mode: 'HTML', reply_markup: message.reply_markup });
      return;
    }

    // Последний ответ: засчитываем повторение и предлагаем следующий юнит, если его пора повторить.
    const today = todayInTashkent();
    const result = await finishReview(sql, studentId, state.book, state.unit, today);
    const nextDue =
      (await dueReviews(sql, studentId, today)).find((r) => r.book !== state.book || r.unit !== state.unit) ?? null;
    const message = summaryMessage(state, result, nextDue);
    await ctx.editMessageText(message.text, { parse_mode: 'HTML', reply_markup: message.reply_markup });
  });

  // Кнопка «▶️ следующий юнит» под итогом повторения.
  bot.callbackQuery(/^s:/, async (ctx) => {
    const start = parseStartData(ctx.callbackQuery.data);
    await ctx.answerCallbackQuery();
    if (!start || !hasDatabaseUrl()) return;
    // Убираем кнопку, чтобы двойное нажатие не начало повторение дважды.
    await ctx.editMessageReplyMarkup({ reply_markup: { inline_keyboard: [] } }).catch(() => undefined);
    const sql = db();
    await markStudentActive(sql, ctx.from.id);
    const message = await firstQuestion(sql, ctx.from.id, start.lang, start.book, start.unit);
    await ctx.reply(message.text, { parse_mode: 'HTML', reply_markup: message.reply_markup });
  });

  return bot;
}
