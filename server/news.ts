import { GrammyError, InlineKeyboard, type Api } from 'grammy';
import type { Sql } from './db.js';

// Новость всем ученикам (команда /news, только для учителя). Каждый получает её один раз, на своём языке.
// Кому новость уже ушла, записано в таблице news_sent: повторное нажатие или повтор от Telegram
// второй раз её не пришлют. Для следующей новости поменяйте NEWS_ID и тексты.

type Lang = 'uz' | 'ru';

export const NEWS_ID = 'write-mode';

export const NEWS: Record<Lang, string> = {
  uz: [
    "✍️ <b>Yangi rejim — «So'zlarni yozish»!</b>",
    '',
    "Tarjimani ko'rasiz va so'zni inglizcha yozasiz. Qiyin bo'lsa, «💡 Harfni ochish» tugmasini bosing.",
    '• Istalgan unitni yoki 🎲 tasodifiy unitni tanlang',
    "• So'zlar va unitlar uchun tajriba ⭐ beriladi",
    "• Yangi nishon ✍️ «Savodxon» — ketma-ket xatosiz yozilgan so'zlar uchun",
    '',
    "Ilovani oching va sinab ko'ring 👇",
  ].join('\n'),
  ru: [
    '✍️ <b>Новый режим — «Писать слова»!</b>',
    '',
    'Видите перевод и пишете слово по-английски. Если трудно, нажмите «💡 Открыть букву».',
    '• Выберите любой юнит или 🎲 случайный',
    '• За слова и юниты дают опыт ⭐',
    '• Новый значок ✍️ «Грамотей» — за слова подряд без ошибок',
    '',
    'Откройте приложение и попробуйте 👇',
  ].join('\n'),
};

const OPEN: Record<Lang, string> = { uz: '📚 Ochish', ru: '📚 Открыть' };

/** Тексты для учителя. */
export const NEWS_TEXTS = {
  uz: {
    confirm: (count: number) => `📣 Yangilikni <b>${count}</b> ta o'quvchi oladi, har biri o'z tilida:`,
    nobody: "Bu yangilikni barcha o'quvchilar allaqachon olgan ✅",
    ask: 'Yuborilsinmi?',
    yes: '✅ Yuborish',
    no: 'Bekor qilish',
    cancelled: 'Bekor qilindi, hech narsa yuborilmadi.',
    working: '⏳ Yuborilmoqda…',
    done: (sent: number, failed: number) =>
      `✅ Yangilik yuborildi: ${sent}.` +
      (failed > 0 ? `\nYetkazilmadi: ${failed} (masalan, o'quvchi botni bloklagan).` : ''),
    failed: "Yuborib bo'lmadi. Yana urinib ko'ring: /news — yangilikni olganlar uni qayta olmaydi.",
  },
  ru: {
    confirm: (count: number) => `📣 Новость получат учеников: <b>${count}</b>, каждый на своём языке:`,
    nobody: 'Эту новость уже получили все ученики ✅',
    ask: 'Отправить?',
    yes: '✅ Отправить',
    no: 'Отмена',
    cancelled: 'Отменено, ничего не отправлено.',
    working: '⏳ Отправляю…',
    done: (sent: number, failed: number) =>
      `✅ Новость отправлена: ${sent}.` +
      (failed > 0 ? `\nНе доставлено: ${failed} (например, ученик заблокировал бота).` : ''),
    failed: 'Не получилось отправить. Попробуйте ещё раз: /news — кто уже получил новость, второй раз её не получит.',
  },
} satisfies Record<Lang, unknown>;

/** Сколько учеников ещё не получили новость. */
export async function newsRecipients(sql: Sql): Promise<number> {
  const [row] = await sql<{ n: number }[]>`
    select count(*)::int as n from students s
    where not exists (select 1 from news_sent n where n.telegram_id = s.telegram_id and n.news = ${NEWS_ID})
  `;
  return row.n;
}

/** Что увидит учитель перед отправкой: обе версии, сначала на его языке. */
export function newsPreview(lang: Lang, count: number): string {
  const other: Lang = lang === 'ru' ? 'uz' : 'ru';
  return [NEWS_TEXTS[lang].confirm(count), '', NEWS[lang], '', '— — —', '', NEWS[other], '', NEWS_TEXTS[lang].ask].join('\n');
}

/** Сообщение ученику. Язык неизвестен — обе версии. */
export function newsMessage(lang: Lang | null, url: string | null) {
  const text = lang ? NEWS[lang] : `${NEWS.uz}\n\n— — —\n\n${NEWS.ru}`;
  const open = lang ? OPEN[lang] : `${OPEN.uz} · ${OPEN.ru.replace('📚 ', '')}`;
  return { text, reply_markup: url ? new InlineKeyboard().webApp(open, url) : undefined };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Отправляет новость всем, кто её ещё не получил. openUrl — ссылка на приложение для кнопки «Открыть»
 * (null — без кнопки). Сначала записываем ученика в news_sent, потом отправляем: так при повторе
 * никто не получит новость дважды.
 */
export async function sendNews(sql: Sql, api: Api, openUrl: (lang: Lang | null) => string | null) {
  const students = await sql<{ studentId: string; lang: Lang | null }[]>`
    select telegram_id::text as "studentId", lang from students s
    where not exists (select 1 from news_sent n where n.telegram_id = s.telegram_id and n.news = ${NEWS_ID})
    order by telegram_id
  `;
  let sent = 0;
  let failed = 0;
  for (const { studentId, lang } of students) {
    const claimed = await sql`
      insert into news_sent (telegram_id, news) values (${studentId}, ${NEWS_ID})
      on conflict do nothing
      returning 1
    `;
    if (claimed.length === 0) continue;
    const message = newsMessage(lang, openUrl(lang));
    const send = () => api.sendMessage(studentId, message.text, { parse_mode: 'HTML', reply_markup: message.reply_markup });
    try {
      try {
        await send();
      } catch (error) {
        // Слишком часто — Telegram просит подождать. Ждём и пробуем ещё раз.
        const retryAfter = error instanceof GrammyError ? error.parameters.retry_after : undefined;
        if (retryAfter === undefined) throw error;
        await wait(Math.min(retryAfter, 10) * 1000);
        await send();
      }
      await sql`update news_sent set delivered = true where telegram_id = ${studentId} and news = ${NEWS_ID}`;
      sent++;
    } catch (error) {
      // Например, ученик заблокировал бота.
      failed++;
      console.error(`Новость ученику ${studentId} не отправлена:`, (error as Error).message ?? error);
    }
  }
  return { sent, failed };
}
