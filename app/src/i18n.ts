export type Lang = 'uz' | 'ru';

export const LANGS: Lang[] = ['uz', 'ru'];

export function isLang(value: unknown): value is Lang {
  return value === 'uz' || value === 'ru';
}

const uz = {
  chooseBook: 'Kitobni tanlang',
  chooseUnit: 'Unitni tanlang',
  soon: 'Tez orada',
  learned: "O'rganildi",
  back: 'Orqaga',
  close: 'Yopish',
  listen: 'Tinglash',
  newWord: "Yangi so'z",
  next: 'Keyingi',
  startPractice: 'Mashqni boshlash',
  chooseTranslation: 'Tarjimasini tanlang',
  chooseEnglish: 'Inglizchasini tanlang',
  typeEnglish: 'Inglizcha yozing',
  typeHere: "So'zni yozing",
  check: 'Tekshirish',
  dontKnow: 'Bilmayman',
  continue: 'Davom etish',
  correct: "To'g'ri! 👍",
  correctAnswer: "To'g'ri javob:",
  wellDone: 'Barakalla!',
  unitDone: (unit: number) => `Unit ${unit} so'zlari o'rganildi`,
  backToUnits: 'Unitlarga qaytish',
  learnAgain: "Qaytadan o'rganish",
  students: "O'quvchilar",
  studentsHint: "O'quvchilarning natijalari",
  studentsCount: (count: number) => `Jami: ${count} ta o'quvchi`,
  noStudents: "Hali o'quvchilar yo'q",
  wordsLearned: "O'rganilgan so'zlar",
  mistakes: 'Xatolar',
  lastSeen: 'Oxirgi kirish',
  today: 'bugun',
  months: ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek'],
  loadError: "Yuklab bo'lmadi",
  retry: 'Qayta urinish',
};

export type Strings = typeof uz;

const ru: Strings = {
  chooseBook: 'Выберите книгу',
  chooseUnit: 'Выберите юнит',
  soon: 'Скоро',
  learned: 'Выучено',
  back: 'Назад',
  close: 'Закрыть',
  listen: 'Послушать',
  newWord: 'Новое слово',
  next: 'Далее',
  startPractice: 'Начать упражнения',
  chooseTranslation: 'Выберите перевод',
  chooseEnglish: 'Выберите английское слово',
  typeEnglish: 'Напишите по-английски',
  typeHere: 'Введите слово',
  check: 'Проверить',
  dontKnow: 'Не знаю',
  continue: 'Продолжить',
  correct: 'Правильно! 👍',
  correctAnswer: 'Правильный ответ:',
  wellDone: 'Отлично!',
  unitDone: (unit: number) => `Все слова Unit ${unit} выучены`,
  backToUnits: 'К юнитам',
  learnAgain: 'Учить заново',
  students: 'Ученики',
  studentsHint: 'Прогресс учеников',
  studentsCount: (count: number) => `Всего учеников: ${count}`,
  noStudents: 'Пока нет учеников',
  wordsLearned: 'Выучено слов',
  mistakes: 'Ошибок',
  lastSeen: 'Последний вход',
  today: 'сегодня',
  months: ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'],
  loadError: 'Не удалось загрузить',
  retry: 'Повторить',
};

export const STRINGS: Record<Lang, Strings> = { uz, ru };
