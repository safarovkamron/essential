import { createHash } from 'node:crypto';
import { Bot, InlineKeyboard, InputFile } from 'grammy';
import type { BotFullInfo } from 'grammy/types';
import { buildDictionary } from '../shared/words/index.js';
import { db, hasDatabaseUrl, type Sql } from './db.js';
import {
  answerFeedback,
  answerFitsWords,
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
import { helpMessage, WELCOME_TEXTS } from './help.js';
import { NEWS_TEXTS, newsPreview, newsRecipients, sendNews } from './news.js';
import { recordReview } from './rewards.js';
import { markStudentActive, saveBotLang } from './students.js';
import { isTeacher } from './teachers.js';
import { buildTemplateFile, buildWordFile, readWordFile } from './wordFile.js';
import {
  allWordsKeyboard,
  applyUpload,
  cancelUpload,
  parseAllWordsData,
  parseUploadData,
  planText,
  planUpload,
  saveKeyboard,
  storeUpload,
  unitsToSave,
  UPLOAD_TEXTS,
} from './wordUpload.js';
import { loadDictionary, loadWordRows } from './words.js';

// Весь бот. Работает и на сервере (api/bot.ts, вебхук), и на компьютере (bot/, для разработки).

type Lang = 'uz' | 'ru';

const TEXTS: Record<Lang, { chosen: string; open: string; noApp: string }> = {
  uz: {
    chosen: "Til: O'zbekcha ✅",
    open: '📚 Ochish',
    noApp: 'Ilova hali ulanmagan. Tez orada! ⏳',
  },
  ru: {
    chosen: 'Язык: Русский ✅',
    open: '📚 Открыть',
    noApp: 'Приложение ещё не подключено. Скоро! ⏳',
  },
};

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** Файл со словами всех 6 книг весит около 200 КБ. */
const MAX_FILE_BYTES = 5_000_000;

/**
 * Ссылка на приложение с выбранным языком: https://.../?lang=uz&lang_at=<время выбора>.
 * По времени приложение понимает, что новее: язык из бота или выбранный в самом приложении.
 */
export function appUrl(base: string, lang: Lang, at = Math.floor(Date.now() / 1000)): string {
  const url = new URL(base);
  url.searchParams.set('lang', lang);
  url.searchParams.set('lang_at', String(at));
  return url.toString();
}

/** Адрес приложения на сервере: из настройки WEBAPP_URL, иначе основной адрес сайта на Vercel. */
export function webAppBaseUrl(request: Request): string {
  if (process.env.WEBAPP_URL) return process.env.WEBAPP_URL;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return `https://${new URL(request.url).host}`;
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
  /** Скачивание файла, присланного боту (для проверок). Обычно — с серверов Telegram. */
  downloadFile?: (filePath: string) => Promise<ArrayBuffer>;
}

/** Язык из базы; если его там нет — по языку Telegram. */
async function userLang(from: { id: number; language_code?: string }, sql: Sql | null): Promise<Lang> {
  const fallback: Lang = from.language_code === 'ru' ? 'ru' : 'uz';
  return (sql && (await studentLang(sql, from.id))) || fallback;
}

export function createBot(token: string, { webAppUrl, botInfo, downloadFile }: BotOptions): Bot {
  const bot = new Bot(token, { botInfo });

  const download =
    downloadFile ??
    (async (filePath: string) => {
      const response = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`);
      if (!response.ok) throw new Error(`Не удалось скачать файл: ${response.status}`);
      return response.arrayBuffer();
    });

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

  // Ученик пишет боту — напоминания снова приходят. Без базы бот просто отвечает.
  const markActive = async (from: { id: number } | undefined) => {
    if (from && hasDatabaseUrl()) {
      await markStudentActive(db(), from.id).catch((error) => console.error('Ошибка базы:', error));
    }
  };

  // /start — приветствие на двух языках и выбор языка. После выбора — подробное приветствие (WELCOME_TEXTS).
  bot.command('start', async (ctx) => {
    await ctx.reply('👋 Assalomu alaykum! · Здравствуйте!\n\nTilni tanlang · Выберите язык', {
      reply_markup: askLanguage,
    });
    await markActive(ctx.from);
  });

  bot.command('language', async (ctx) => {
    await ctx.reply('Tilni tanlang · Выберите язык', { reply_markup: askLanguage });
    await markActive(ctx.from);
  });

  // /help — инструкция: как учить, повторять, что такое серия, цель и значки.
  bot.command('help', async (ctx) => {
    if (!ctx.from) return;
    const lang = await userLang(ctx.from, hasDatabaseUrl() ? db() : null);
    await ctx.reply(helpMessage(lang), {
      parse_mode: 'HTML',
      reply_markup: webAppUrl ? new InlineKeyboard().webApp(TEXTS[lang].open, appUrl(webAppUrl, lang)) : undefined,
    });
    await markActive(ctx.from);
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

    // Запоминаем язык: на нём бот пишет напоминания и отвечает на /help, даже до первого входа в приложение.
    const at = Math.floor(Date.now() / 1000);
    if (hasDatabaseUrl()) {
      await saveBotLang(db(), ctx.from, lang, at).catch((error) => console.error('Ошибка базы:', error));
    }

    if (!webAppUrl) {
      await ctx.editMessageText(`${t.chosen}\n${t.noApp}`);
      return;
    }

    const url = appUrl(webAppUrl, lang, at);

    // Кнопка «Открыть» слева от поля ввода. Telegram запоминает её для этого ученика.
    if (ctx.chat) {
      await ctx.api.setChatMenuButton({
        chat_id: ctx.chat.id,
        menu_button: { type: 'web_app', text: t.open, web_app: { url } },
      });
    }

    await ctx.editMessageText(`${t.chosen}\n\n${WELCOME_TEXTS[lang]}`, {
      parse_mode: 'HTML',
      reply_markup: new InlineKeyboard().webApp(t.open, url),
    });
  });

  // ---------- Повторение юнитов (тексты и кнопки — в quiz.ts) ----------

  // /review — повторить сейчас. Если по плану ничего нет, бот даёт дополнительное повторение.
  bot.command('review', async (ctx) => {
    if (!ctx.from) return;
    if (!hasDatabaseUrl()) {
      await ctx.reply(QUIZ_TEXTS[await userLang(ctx.from, null)].unavailable);
      return;
    }
    const sql = db();
    await markStudentActive(sql, ctx.from.id);
    const lang = await userLang(ctx.from, sql);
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
    const sql = db();
    const words = (await loadDictionary(sql)).unitWords(answer.book, answer.unit);
    if (!answerFitsWords(answer, words)) {
      await ctx.answerCallbackQuery(); // слова юнита изменились — старая кнопка больше не подходит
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
    await ctx.answerCallbackQuery({ text: answerFeedback(state, words, pos, correct) });

    const studentId = ctx.from.id;
    // Ученик отвечает на напоминание — бот продолжит напоминать.
    if (pos === 0 || pos + 1 === state.ids.length) await markStudentActive(sql, studentId);
    if (!correct) await addMistake(sql, studentId, state.book, state.unit, words[state.ids[pos]].en);

    if (pos + 1 < state.ids.length) {
      const message = questionMessage(state, words, pos + 1);
      await ctx.editMessageText(message.text, { parse_mode: 'HTML', reply_markup: message.reply_markup });
      return;
    }

    // Последний ответ: засчитываем повторение и предлагаем следующий юнит, если его пора повторить.
    const now = new Date();
    const today = todayInTashkent(now);
    const result = await finishReview(sql, studentId, state.book, state.unit, today);
    // Опыт, монеты и день в серии. Если тут что-то сломается, итог повторения ученик всё равно увидит.
    const right = state.ids.filter((_, i) => !(state.wrong & (1 << i))).length;
    const total = state.ids.length;
    const gain = await recordReview(sql, studentId, { book: state.book, unit: state.unit, right, total, result }, now).catch(
      (error) => {
        console.error('Награда за повторение не записана:', error);
        return null;
      },
    );
    const nextDue =
      (await dueReviews(sql, studentId, today)).find((r) => r.book !== state.book || r.unit !== state.unit) ?? null;
    // Награды — строками в итоге: цель дня, новый уровень, значки.
    const message = summaryMessage(state, words, result, nextDue, gain);
    await ctx.editMessageText(message.text, { parse_mode: 'HTML', reply_markup: message.reply_markup });
  });

  // Кнопка «▶️ следующий юнит» под итогом повторения.
  bot.callbackQuery(/^s:/, async (ctx) => {
    const start = parseStartData(ctx.callbackQuery.data);
    await ctx.answerCallbackQuery();
    if (!start || !hasDatabaseUrl()) return;
    const sql = db();
    if ((await loadDictionary(sql)).unitWords(start.book, start.unit).length === 0) return;
    // Убираем кнопку, чтобы двойное нажатие не начало повторение дважды.
    await ctx.editMessageReplyMarkup({ reply_markup: { inline_keyboard: [] } }).catch(() => undefined);
    await markStudentActive(sql, ctx.from.id);
    const message = await firstQuestion(sql, ctx.from.id, start.lang, start.book, start.unit);
    await ctx.reply(message.text, { parse_mode: 'HTML', reply_markup: message.reply_markup });
  });

  // ---------- Новость всем ученикам (тексты — в news.ts) ----------

  // /news — только учитель, после подтверждения кнопкой. Ученикам бот молчит: команды нет в меню.
  bot.command('news', async (ctx) => {
    if (!ctx.from || !isTeacher(ctx.from.id) || !hasDatabaseUrl()) return;
    const sql = db();
    const lang = await userLang(ctx.from, sql);
    const t = NEWS_TEXTS[lang];
    const count = await newsRecipients(sql);
    if (count === 0) {
      await ctx.reply(t.nobody);
      return;
    }
    await ctx.reply(newsPreview(lang, count), {
      parse_mode: 'HTML',
      reply_markup: new InlineKeyboard().text(t.yes, `news:yes:${lang}`).row().text(t.no, `news:no:${lang}`),
    });
  });

  bot.callbackQuery(/^news:(yes|no):(uz|ru)$/, async (ctx) => {
    const [, answer, lang] = ctx.match as RegExpMatchArray;
    const t = NEWS_TEXTS[lang as Lang];
    // Если Telegram прислал нажатие повторно, ответить на него уже нельзя — это не мешает продолжить.
    await ctx.answerCallbackQuery().catch(() => undefined);
    if (!isTeacher(ctx.from.id) || !hasDatabaseUrl()) return;
    if (answer === 'no') {
      await ctx.editMessageText(t.cancelled);
      return;
    }
    // Сначала убираем кнопки, чтобы не нажали второй раз.
    await ctx.editMessageText(t.working).catch(() => undefined);
    try {
      const openUrl = (studentLang: Lang | null) =>
        webAppUrl ? (studentLang ? appUrl(webAppUrl, studentLang) : webAppUrl) : null;
      const { sent, failed } = await sendNews(db(), ctx.api, openUrl);
      await ctx.editMessageText(t.done(sent, failed));
    } catch (error) {
      console.error('Ошибка рассылки новости:', error);
      await ctx.editMessageText(t.failed);
    }
  });

  // ---------- Слова: учитель загружает их Excel-файлом (проверка и сохранение — в wordUpload.ts) ----------

  // /words — пустой шаблон для новых слов и кнопка «📚 Все слова» (чтобы исправить готовые юниты).
  bot.command('words', async (ctx) => {
    if (!ctx.from) return;
    const sql = hasDatabaseUrl() ? db() : null;
    const lang = await userLang(ctx.from, sql);
    if (!isTeacher(ctx.from.id)) {
      await ctx.reply(UPLOAD_TEXTS[lang].notTeacher);
      return;
    }
    await ctx.replyWithDocument(new InputFile(await buildTemplateFile(), 'essential-template.xlsx'), {
      caption: UPLOAD_TEXTS[lang].templateCaption,
      reply_markup: allWordsKeyboard(lang),
    });
  });

  // «📚 Все слова» — файл со всеми словами из базы. Учитель исправляет его и присылает обратно.
  bot.callbackQuery(['w:all:uz', 'w:all:ru'], async (ctx) => {
    const lang = parseAllWordsData(ctx.callbackQuery.data) ?? 'uz';
    const t = UPLOAD_TEXTS[lang];
    if (!isTeacher(ctx.from.id)) {
      await ctx.answerCallbackQuery({ text: t.notTeacher });
      return;
    }
    await ctx.answerCallbackQuery();
    if (!hasDatabaseUrl()) {
      await ctx.reply(QUIZ_TEXTS[lang].unavailable);
      return;
    }
    const file = await buildWordFile(await loadWordRows(db()));
    await ctx.replyWithDocument(new InputFile(file, 'essential-words.xlsx'), { caption: t.allCaption });
  });

  // Учитель прислал файл: проверяем и показываем итог с кнопками «Сохранить / Отмена».
  // На файлы от учеников бот не отвечает (и не скачивает их).
  bot.on('message:document', async (ctx) => {
    if (!isTeacher(ctx.from.id)) return;
    const sql = hasDatabaseUrl() ? db() : null;
    const lang = await userLang(ctx.from, sql);
    const t = UPLOAD_TEXTS[lang];
    if (!sql) {
      await ctx.reply(QUIZ_TEXTS[lang].unavailable);
      return;
    }

    const document = ctx.message.document;
    const isXlsx = document.file_name?.toLowerCase().endsWith('.xlsx') || document.mime_type === XLSX_MIME;
    if (!isXlsx) {
      await ctx.reply(t.needXlsx);
      return;
    }
    if ((document.file_size ?? 0) > MAX_FILE_BYTES) {
      await ctx.reply(t.tooBig);
      return;
    }

    let parsed;
    try {
      const file = await ctx.getFile();
      if (!file.file_path) throw new Error('Telegram не дал путь к файлу');
      parsed = await readWordFile(await download(file.file_path));
    } catch (error) {
      console.error('Не удалось прочитать файл со словами:', (error as Error).message ?? error);
      await ctx.reply(t.unreadable);
      return;
    }
    if (parsed.units.length === 0 && parsed.errors.length === 0) {
      await ctx.reply(t.empty);
      return;
    }

    // Сравниваем с базой напрямую, а не с запомненным словарём: он может быть старше на полминуты.
    const plan = planUpload(parsed, buildDictionary(await loadWordRows(sql)));
    const toSave = unitsToSave(plan);
    const text = planText(plan, lang);
    if (toSave.length === 0) {
      await ctx.reply(`${text}\n\n${t.nothingToSave}`);
      return;
    }
    const uploadId = await storeUpload(sql, ctx.from.id, toSave);
    await ctx.reply(`${text}\n\n${t.ask}`, { reply_markup: saveKeyboard(uploadId, lang) });
  });

  // «✅ Сохранить» / «Отмена» под итогом проверки файла.
  bot.callbackQuery(/^w:/, async (ctx) => {
    const data = parseUploadData(ctx.callbackQuery.data);
    if (!data || !hasDatabaseUrl()) {
      await ctx.answerCallbackQuery();
      return;
    }
    const t = UPLOAD_TEXTS[data.lang];
    if (!isTeacher(ctx.from.id)) {
      await ctx.answerCallbackQuery({ text: t.notTeacher });
      return;
    }
    await ctx.answerCallbackQuery();

    const sql = db();
    let status: string;
    if (data.action === 'save') {
      status = (await applyUpload(sql, ctx.from.id, data.id)) === null ? t.expired : t.saved;
    } else {
      status = (await cancelUpload(sql, ctx.from.id, data.id)) ? t.cancelled : t.expired;
    }
    // Итог проверки остаётся, вместо вопроса «Сохранить?» — что произошло. Кнопки убираются.
    const message = ctx.callbackQuery.message;
    const summary = message && 'text' in message && message.text ? message.text.replace(/\n\n[^\n]*$/, '') : '';
    await ctx.editMessageText(summary ? `${summary}\n\n${status}` : status, {
      reply_markup: { inline_keyboard: [] },
    });
  });

  return bot;
}
