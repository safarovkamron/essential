import postgres from 'postgres';

// Обычный PostgreSQL: чтобы переехать на другой сервер, достаточно поменять DATABASE_URL.

type Kind = 'pooled' | 'direct';

function rawUrl(kind: Kind): string | undefined {
  const env = process.env;
  const direct = kind === 'direct' ? env.DATABASE_URL_UNPOOLED || env.POSTGRES_URL_NON_POOLING : undefined;
  return direct || env.DATABASE_URL || env.POSTGRES_URL;
}

export function hasDatabaseUrl(): boolean {
  return Boolean(rawUrl('pooled'));
}

/** pooled — для запросов из приложения, direct — для изменения структуры таблиц. */
export function connect(kind: Kind = 'pooled') {
  const url = rawUrl(kind);
  if (!url) throw new Error('DATABASE_URL не задан');

  // Шифрование задаётся в самом адресе (?sslmode=require), как в любом PostgreSQL.
  return postgres(url, {
    onnotice: false,
    max: 1,
    prepare: false,
    idle_timeout: 20,
    connect_timeout: 10,
  });
}

export type Sql = ReturnType<typeof connect>;

let shared: Sql | undefined;

/** Одно подключение на всю работу серверной функции. */
export function db(): Sql {
  shared ??= connect('pooled');
  return shared;
}
