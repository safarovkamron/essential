import { readdir, readFile } from 'node:fs/promises';
import { connect } from '../server/db.js';

// Применяет новые файлы из db/migrations по порядку. Уже применённые записаны в schema_migrations.
// На Vercel запускается при каждой сборке основной версии сайта (production).

const migrationsDir = new URL('./migrations/', import.meta.url);

async function main() {
  if (process.env.VERCEL && process.env.VERCEL_ENV !== 'production') {
    console.log('Миграции пропущены: это не основная версия сайта');
    return;
  }

  const sql = connect('direct');
  try {
    await sql`
      create table if not exists schema_migrations (
        name text primary key,
        applied_at timestamptz not null default now()
      )
    `;
    const applied = new Set((await sql<{ name: string }[]>`select name from schema_migrations`).map((r) => r.name));
    const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();

    for (const file of files) {
      if (applied.has(file)) continue;
      const text = await readFile(new URL(file, migrationsDir), 'utf8');
      await sql.begin(async (tx) => {
        await tx.unsafe(text);
        await tx.unsafe('insert into schema_migrations (name) values ($1)', [file]);
      });
      console.log(`Применена миграция ${file}`);
    }
    console.log('База в актуальном состоянии');
  } finally {
    await sql.end();
  }
}

await main();
