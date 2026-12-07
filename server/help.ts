// Приветствие после выбора языка и инструкция /help. Тексты в HTML (Telegram parse_mode: 'HTML').

type Lang = 'uz' | 'ru';

/** Приветствие: что это за бот и с чего начать. Показывается после выбора языка. */
export const WELCOME_TEXTS: Record<Lang, string> = {
  uz: [
    '👋 <b>Xush kelibsiz!</b>',
    "Bu yerda Essential kitoblaridagi inglizcha so'zlarni o'rganasiz — unitma-unit, har bir unitda 20 ta so'z.",
    '',
    "📚 «Ochish» tugmasini bosing, kitob va unitni tanlang va so'zlarni o'rganing.",
    "🔔 Bot o'rganilgan unitlarni takrorlashni o'zi eslatadi, so'zlar esdan chiqmaydi.",
    "🔥 Har kuni shug'ullaning: seriya, daraja va nishonlar to'plami o'sib boradi.",
    '',
    "📖 Batafsil yo'riqnoma — /help",
  ].join('\n'),
  ru: [
    '👋 <b>Добро пожаловать!</b>',
    'Здесь вы выучите английские слова из книг Essential — юнит за юнитом, по 20 слов в каждом.',
    '',
    '📚 Нажмите «Открыть», выберите книгу и юнит и учите слова.',
    '🔔 Бот сам напомнит повторить выученные юниты, чтобы слова не забылись.',
    '🔥 Занимайтесь каждый день: растут серия, уровень и коллекция значков.',
    '',
    '📖 Подробная инструкция — /help',
  ].join('\n'),
};

const HELP_TEXTS: Record<Lang, { student: string; teacher: string }> = {
  uz: {
    student: [
      "📖 <b>Botdan qanday foydalanish</b>",
      '',
      "<b>1. Yangi so'zlarni o'rganamiz</b>",
      "«📚 Ochish» tugmasini bosing — u pastda chapda, xabar yozish joyi yonida. Kitob va unitni tanlang. " +
        "So'zlar 5 tadan beriladi: avval kartochkalar, keyin tarjimasini tanlash, inglizchasini tanlash va uni yozish. " +
        "Xato qilingan so'zlar yana qaytadi.",
      '',
      '<b>2. Takrorlaymiz</b>',
      "Unitning hamma so'zlari o'rganilgach, bot uni siz bilan 1, 3, 7, 14 va 30 kundan keyin takrorlaydi. " +
        "Kechqurun, soat 21:00 atrofida, u unitning 5 ta eng qiyin so'zini yuboradi — tugmalar bilan javob bering. " +
        '5-takrorlashdan keyin unit yopiladi 🏆.',
      'Istalgan vaqtda takrorlash — /review',
      '',
      '<b>3. Seriya, kunlik maqsad va nishonlar</b>',
      "🔥 Seriya — necha kun ketma-ket shug'ullanayotganingiz. Buning uchun kuniga 5 ta yangi so'z yoki bitta takrorlash yetarli. " +
        "Haftada bir kun o'tkazib yuborish kechiriladi ❄️.",
      "🎯 Kunlik maqsad — bir kunda nechta ⭐ yig'ish. Uni profilda tanlang.",
      "🏅 Yutuqlar uchun nishonlar beriladi, ba'zilari — maxfiy.",
      "Profil kitoblar ro'yxati ustidagi 🔥 ⭐ 🎯 qatorini bosganda ochiladi.",
      '',
      '<b>Buyruqlar</b>',
      '/review — unitlarni takrorlash',
      "/language — tilni o'zgartirish",
      "/help — shu yo'riqnoma",
      '',
      "🔕 Bot kuniga bir martadan ko'p yozmaydi. Ketma-ket 3 marta javob bermasangiz, eslatishni to'xtatadi. " +
        'Eslatmalar qaytishi uchun /start yozing yoki ilovani oching.',
    ].join('\n'),
    teacher: [
      "<b>O'qituvchi uchun</b>",
      "/words — so'zlarni yuklash yoki tuzatish (Excel fayl)",
      '/id — Telegram ID raqamingiz',
      "O'quvchilar natijalari — ilovadagi «O'quvchilar» tugmasi.",
    ].join('\n'),
  },
  ru: {
    student: [
      '📖 <b>Как пользоваться ботом</b>',
      '',
      '<b>1. Учим новые слова</b>',
      'Нажмите «📚 Открыть» — кнопка внизу слева, рядом с полем для сообщения. Выберите книгу и юнит. ' +
        'Слова идут по 5: сначала карточки, потом выбрать перевод, выбрать английское слово и написать его. ' +
        'Слова с ошибками вернутся ещё раз.',
      '',
      '<b>2. Повторяем</b>',
      'Когда весь юнит выучен, бот повторит его с вами через 1, 3, 7, 14 и 30 дней. ' +
        'Вечером, около 21:00, он пришлёт 5 самых трудных слов юнита — отвечайте кнопками. ' +
        'После 5-го повторения юнит закрыт 🏆.',
      'Повторить в любое время — /review',
      '',
      '<b>3. Серия, цель дня и значки</b>',
      '🔥 Серия — сколько дней подряд вы занимаетесь. Для этого хватит 5 новых слов или одного повторения в день. ' +
        'Один пропущенный день в неделю прощается ❄️.',
      '🎯 Цель дня — сколько ⭐ набрать за день. Выберите её в профиле.',
      '🏅 За успехи даются значки, некоторые — секретные.',
      'Профиль открывается нажатием на строку 🔥 ⭐ 🎯 над списком книг.',
      '',
      '<b>Команды</b>',
      '/review — повторить юниты',
      '/language — сменить язык',
      '/help — эта инструкция',
      '',
      '🔕 Бот пишет не больше одного раза в день. Если 3 раза подряд не ответить, он перестанет напоминать. ' +
        'Чтобы напоминания вернулись, напишите /start или откройте приложение.',
    ].join('\n'),
    teacher: [
      '<b>Для учителя</b>',
      '/words — загрузить или исправить слова (Excel-файл)',
      '/id — ваш Telegram ID',
      'Успехи учеников — кнопка «Ученики» в приложении.',
    ].join('\n'),
  },
};

/**
 * Меню команд, которое Telegram показывает, когда ученик набирает «/».
 * Ставится командой npm run webhook:set (bot/src/webhook.ts). Язык меню — язык самого Telegram у ученика.
 */
export const BOT_COMMANDS: Record<Lang, { command: string; description: string }[]> = {
  uz: [
    { command: 'start', description: 'Boshlash' },
    { command: 'review', description: 'Unitlarni takrorlash' },
    { command: 'help', description: "Yo'riqnoma" },
    { command: 'language', description: "Tilni o'zgartirish" },
  ],
  ru: [
    { command: 'start', description: 'Начать' },
    { command: 'review', description: 'Повторить юниты' },
    { command: 'help', description: 'Инструкция' },
    { command: 'language', description: 'Сменить язык' },
  ],
};

/** Инструкция /help. Учитель видит ещё и свои команды. */
export function helpMessage(lang: Lang, teacher: boolean): string {
  const t = HELP_TEXTS[lang];
  return teacher ? `${t.student}\n\n${t.teacher}` : t.student;
}
