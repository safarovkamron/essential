-- Слова юнитов. Учитель загружает их Excel-файлом через бота (команда /words).
create table words (
  book       smallint not null,
  unit       smallint not null,
  position   smallint not null,   -- порядок слова в юните: 0, 1, 2…
  en         text not null,
  uz         text[] not null,     -- варианты перевода
  ru         text[] not null,
  updated_at timestamptz not null default now(),
  primary key (book, unit, position),
  unique (book, unit, en)
);

-- Файлы со словами, которые учитель прислал, но ещё не подтвердил кнопкой «Сохранить».
create table word_uploads (
  id         serial primary key,
  teacher_id bigint not null,
  units      jsonb not null,      -- [{book, unit, words: [{en, uz, ru}]}]
  created_at timestamptz not null default now()
);

-- Essential 1, Unit 1 — слова, которые раньше были записаны прямо в коде.
insert into words (book, unit, position, en, uz, ru) values
  (1, 1, 0, 'afraid', array['qo''rqqan', 'cho''chigan'], array['испуганный']),
  (1, 1, 1, 'agree', array['fikriga qo''shilmoq', 'rozi bo''lmoq'], array['согласен']),
  (1, 1, 2, 'angry', array['jahli chiqqan', 'badjahl'], array['сердитый']),
  (1, 1, 3, 'arrive', array['yetib kelmoq', 'kelmoq'], array['прибывать']),
  (1, 1, 4, 'attack', array['hujum qilmoq', 'hujum uyushtirmoq'], array['атака']),
  (1, 1, 5, 'bottom', array['tag', 'pastki qism'], array['дно']),
  (1, 1, 6, 'clever', array['aqlli', 'ziyrak'], array['умный']),
  (1, 1, 7, 'cruel', array['shafqatsiz', 'berahm'], array['жестокий']),
  (1, 1, 8, 'finally', array['axiyri', 'vanihoyat'], array['наконец']),
  (1, 1, 9, 'hide', array['yashirinmoq', 'bekinmoq'], array['прятать']),
  (1, 1, 10, 'hunt', array['ov qilmoq', 'ovlamoq'], array['охота']),
  (1, 1, 11, 'lot', array['juda ko''p'], array['много']),
  (1, 1, 12, 'middle', array['o''rta'], array['средний']),
  (1, 1, 13, 'moment', array['sekund', 'on', 'zum'], array['момент']),
  (1, 1, 14, 'pleased', array['hursand', 'mamnun'], array['довольный']),
  (1, 1, 15, 'promise', array['va''da bermoq'], array['обещать']),
  (1, 1, 16, 'reply', array['javob bermoq'], array['отвечать']),
  (1, 1, 17, 'safe', array['xavfsiz', 'bexatar'], array['безопасный']),
  (1, 1, 18, 'trick', array['xiyla', 'nayrang', 'fokus'], array['уловка']),
  (1, 1, 19, 'well', array['yaxshi'], array['хорошо']);
