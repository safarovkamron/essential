import { InlineKeyboard } from 'grammy';
import { badgeDef, badgeTitle } from '../shared/badges.js';
import type { Gain } from '../shared/stats.js';
import { translation, type Word } from '../shared/words/index.js';
import type { Sql } from './db.js';
import { pickHardWords, REVIEW_COUNT, shuffle, type ReviewResult, type UnitReview } from './reviews.js';
import { loadDictionary } from './words.js';

// Повторение в чате: тексты сообщений и кнопки. Работа с базой — в reviews.ts.
//
// Всё, что нужно для следующего вопроса, хранится в самой кнопке (callback_data, до 64 байт):
//   r:<язык>:<книга>:<юнит>:<номера слов через точку>:<номер вопроса>:<ошибки>:<выбранное слово>
// «ошибки» — битовая маска: бит i = 1, если на вопрос i ответ был неверный.
// Номер слова — его место в списке юнита. Поэтому ходом повторения бот в базе не хранит.

export type Lang = 'uz' | 'ru';

const MONTHS: Record<Lang, string[]> = {
  uz: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
};

/** '2026-12-15' → «15-dekabr» / «15 декабря». */
export function formatDate(date: string, lang: Lang): string {
  const [, month, day] = date.split('-').map(Number);
  const name = MONTHS[lang][month - 1];
  return lang === 'uz' ? `${day}-${name}` : `${day} ${name}`;
}

export const QUIZ_TEXTS = {
  uz: {
    title: (name: string) => `🔁 <b>Takrorlash: ${name}</b>`,
    hardWords: (count: number) => `${count} ta qiyin so'z`,
    chooseTranslation: 'Tarjimasini tanlang:',
    chooseEnglish: 'Inglizchasini tanlang:',
    correct: "✅ To'g'ri!",
    wrong: (answer: string) => `❌ To'g'ri javob: ${answer}`,
    score: (right: number, total: number) => `Natija: ${right}/${total}`,
    passed: (stage: number, next: string) => `Takrorlash ${stage}/${REVIEW_COUNT} bajarildi. Keyingisi: ${next}.`,
    closed: (unit: number) => `🏆 Barcha ${REVIEW_COUNT} ta takrorlash bajarildi. Unit ${unit} yopildi!`,
    extra: (next: string) => `Bu qo'shimcha takrorlash edi. Rejadagi keyingisi: ${next}.`,
    alsoDue: (name: string) => `Yana takrorlash kerak: ${name}`,
    lastReminder: "🔕 Javob bermasangiz, bu eslatma oxirgisi bo'ladi. Istalgan vaqtda qaytishingiz mumkin: /review",
    nothing:
      "Hozircha takrorlash yo'q. Unitning barcha so'zlarini ilovada o'rganing — keyin bot ularni takrorlashni eslatadi.",
    unavailable: 'Takrorlash hozircha ishlamayapti.',
    xp: (xp: number) => `+${xp} ⭐ tajriba`,
    goalMet: '🎯 Kunlik maqsad bajarildi!',
    level: (level: number) => `⭐ Yangi daraja: ${level}!`,
    badge: (title: string) => `🏅 Yangi nishon: ${title}`,
    secret: (title: string) => `✨ Maxfiy nishon: ${title}!`,
  },
  ru: {
    title: (name: string) => `🔁 <b>Повторение: ${name}</b>`,
    hardWords: (count: number) => `Трудных слов: ${count}`,
    chooseTranslation: 'Выберите перевод:',
    chooseEnglish: 'Выберите английское слово:',
    correct: '✅ Правильно!',
    wrong: (answer: string) => `❌ Правильно: ${answer}`,
    score: (right: number, total: number) => `Результат: ${right} из ${total}`,
    passed: (stage: number, next: string) => `Повторение ${stage} из ${REVIEW_COUNT} пройдено. Следующее — ${next}.`,
    closed: (unit: number) => `🏆 Все ${REVIEW_COUNT} повторений пройдены. Unit ${unit} закрыт!`,
    extra: (next: string) => `Это было дополнительное повторение. Следующее по плану — ${next}.`,
    alsoDue: (name: string) => `Ещё нужно повторить: ${name}`,
    lastReminder: '🔕 Если не ответите, это напоминание будет последним. Вернуться можно в любой момент: /review',
    nothing: 'Пока нечего повторять. Выучите все слова юнита в приложении — потом бот напомнит их повторить.',
    unavailable: 'Повторение пока не работает.',
    xp: (xp: number) => `+${xp} ⭐ опыта`,
    goalMet: '🎯 Цель дня выполнена!',
    level: (level: number) => `⭐ Новый уровень: ${level}!`,
    badge: (title: string) => `🏅 Новый значок: ${title}`,
    secret: (title: string) => `✨ Секретный значок: ${title}!`,
  },
} satisfies Record<Lang, unknown>;

export function unitName(book: number, unit: number): string {
  return `Essential ${book} · Unit ${unit}`;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Состояние повторения: какие слова спрашиваем и где ученик ошибся. */
export interface QuizState {
  lang: Lang;
  book: number;
  unit: number;
  /** Номера слов в списке юнита. */
  ids: number[];
  /** Битовая маска ошибок по номерам вопросов. */
  wrong: number;
}

export interface Answer extends QuizState {
  /** Номер вопроса, на который ответили. */
  pos: number;
  /** Номер выбранного слова в списке юнита. */
  chosen: number;
}

export function answerData(answer: Answer): string {
  const { lang, book, unit, ids, pos, wrong, chosen } = answer;
  return `r:${lang}:${book}:${unit}:${ids.join('.')}:${pos}:${wrong}:${chosen}`;
}

const ANSWER_RE = /^r:(uz|ru):(\d{1,2}):(\d{1,2}):(\d{1,3}(?:\.\d{1,3}){0,9}):(\d{1,2}):(\d{1,4}):(\d{1,3})$/;

/** Разбирает нажатую кнопку. null — кнопка не от повторения. */
export function parseAnswerData(data: string): Answer | null {
  const match = ANSWER_RE.exec(data);
  if (!match) return null;
  const [, lang, book, unit, ids, pos, wrong, chosen] = match;
  const answer: Answer = {
    lang: lang as Lang,
    book: Number(book),
    unit: Number(unit),
    ids: ids.split('.').map(Number),
    pos: Number(pos),
    wrong: Number(wrong),
    chosen: Number(chosen),
  };
  return answer.pos < answer.ids.length ? answer : null;
}

/** Кнопка подходит к нынешним словам юнита (false — учитель с тех пор убрал из юнита слова). */
export function answerFitsWords(answer: Answer, words: Word[]): boolean {
  return answer.ids.every((id) => id < words.length) && answer.chosen < words.length;
}

export function startData(lang: Lang, book: number, unit: number): string {
  return `s:${lang}:${book}:${unit}`;
}

export function parseStartData(data: string): { lang: Lang; book: number; unit: number } | null {
  const match = /^s:(uz|ru):(\d{1,2}):(\d{1,2})$/.exec(data);
  return match ? { lang: match[1] as Lang, book: Number(match[2]), unit: Number(match[3]) } : null;
}

export interface QuizMessage {
  text: string;
  reply_markup?: InlineKeyboard;
}

function answeredLines(state: QuizState, words: Word[], count: number): string[] {
  return state.ids.slice(0, count).map((id, pos) => {
    const word = words[id];
    const mark = state.wrong & (1 << pos) ? '❌' : '✅';
    return `${mark} ${escapeHtml(word.en)} — ${escapeHtml(translation(word, state.lang))}`;
  });
}

/** Чётные вопросы: английское слово → перевод. Нечётные: перевод → английское слово. */
function asksEnglish(pos: number): boolean {
  return pos % 2 === 1;
}

/**
 * Сообщение с вопросом номер `pos`: над ним — уже отвеченные вопросы с ✅/❌.
 * words — слова юнита; notice — строка перед первым вопросом (например, «это последнее напоминание»).
 */
export function questionMessage(
  state: QuizState,
  words: Word[],
  pos: number,
  random: () => number = Math.random,
  notice?: string,
): QuizMessage {
  const t = QUIZ_TEXTS[state.lang];
  const targetId = state.ids[pos];
  const target = words[targetId];
  const toEnglish = asksEnglish(pos);

  const lines = [t.title(unitName(state.book, state.unit)), t.hardWords(state.ids.length), ''];
  if (notice) lines.push(notice, '');
  if (pos > 0) lines.push(...answeredLines(state, words, pos), '');
  const shown = toEnglish ? translation(target, state.lang) : target.en;
  lines.push(`<b>${pos + 1}/${state.ids.length}</b> · <b>${escapeHtml(shown)}</b>`);
  lines.push(toEnglish ? t.chooseEnglish : t.chooseTranslation);

  // Правильный ответ и до трёх неправильных из того же юнита.
  const others = shuffle(
    words.map((_, id) => id).filter((id) => id !== targetId),
    random,
  ).slice(0, 3);
  const options = shuffle([targetId, ...others], random);

  const keyboard = new InlineKeyboard();
  for (const id of options) {
    const label = toEnglish ? words[id].en : translation(words[id], state.lang);
    keyboard.text(label, answerData({ ...state, pos, chosen: id })).row();
  }
  return { text: lines.join('\n'), reply_markup: keyboard };
}

/** Начало повторения юнита: выбирает трудные слова ученика и задаёт первый вопрос. */
export async function firstQuestion(
  sql: Sql,
  studentId: number | string,
  lang: Lang,
  book: number,
  unit: number,
  notice?: string,
): Promise<QuizMessage> {
  const words = (await loadDictionary(sql)).unitWords(book, unit);
  const ids = await pickHardWords(sql, studentId, book, unit);
  return questionMessage({ lang, book, unit, ids, wrong: 0 }, words, 0, Math.random, notice);
}

/** Всплывающая подсказка после ответа. */
export function answerFeedback(state: QuizState, words: Word[], pos: number, correct: boolean): string {
  const t = QUIZ_TEXTS[state.lang];
  if (correct) return t.correct;
  const word = words[state.ids[pos]];
  return t.wrong(asksEnglish(pos) ? word.en : translation(word, state.lang));
}

/**
 * Что ученик получил за повторение — строками в том же сообщении (отдельных сообщений бот не шлёт):
 * опыт, цель дня, новый уровень, значки.
 */
function gainLines(gain: Gain, lang: Lang): string[] {
  const t = QUIZ_TEXTS[lang];
  const lines: string[] = [];
  if (gain.xp > 0) lines.push(t.xp(gain.xp));
  if (gain.goalMet) lines.push(t.goalMet);
  if (gain.level !== null) lines.push(t.level(gain.level));
  for (const badge of gain.badges) {
    const title = badgeTitle(badge.id, badge.tier, lang);
    const count = badgeDef(badge.id).repeatable && badge.count > 1 ? ` ×${badge.count}` : '';
    lines.push(badge.from ? t.secret(title) : t.badge(`${title}${count}`));
  }
  return lines;
}

/** Итог повторения: ответы, результат, награды и, если есть, кнопка следующего юнита, который пора повторить. */
export function summaryMessage(
  state: QuizState,
  words: Word[],
  result: ReviewResult | null,
  nextDue: UnitReview | null,
  gain: Gain | null = null,
): QuizMessage {
  const t = QUIZ_TEXTS[state.lang];
  const total = state.ids.length;
  const mistakes = state.ids.filter((_, pos) => state.wrong & (1 << pos)).length;
  const right = total - mistakes;
  const emoji = mistakes === 0 ? ' 🎉' : right * 2 >= total ? ' 👍' : ' 💪';

  const lines = [t.title(unitName(state.book, state.unit)), '', ...answeredLines(state, words, total), ''];
  lines.push(`<b>${t.score(right, total)}</b>${emoji}`);
  if (result) {
    if (result.closed) lines.push(t.closed(state.unit));
    else if (result.nextOn && result.counted) lines.push(t.passed(result.stage, formatDate(result.nextOn, state.lang)));
    else if (result.nextOn) lines.push(t.extra(formatDate(result.nextOn, state.lang)));
  }
  const rewards = gain ? gainLines(gain, state.lang) : [];
  if (rewards.length > 0) lines.push('', ...rewards.map(escapeHtml));

  if (!nextDue) return { text: lines.join('\n') };
  const name = unitName(nextDue.book, nextDue.unit);
  lines.push('', t.alsoDue(name));
  return {
    text: lines.join('\n'),
    reply_markup: new InlineKeyboard().text(`▶️ ${name}`, startData(state.lang, nextDue.book, nextDue.unit)),
  };
}
