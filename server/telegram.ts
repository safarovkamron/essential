import { createHmac, timingSafeEqual } from 'node:crypto';

export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
}

/** Сколько живут данные, которые Telegram выдал приложению при открытии. */
const MAX_AGE_SECONDS = 24 * 60 * 60;

function sign(secret: Buffer, pairs: [string, string][]): Buffer {
  const dataCheckString = pairs.map(([key, value]) => `${key}=${value}`).join('\n');
  return createHmac('sha256', secret).update(dataCheckString).digest();
}

/**
 * Проверяет, что данные пришли от Telegram и не подделаны.
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 * Возвращает ученика или null, если подпись неверна или данные устарели.
 */
export function verifyInitData(initData: string, botToken: string, nowMs = Date.now()): TelegramUser | null {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return null;

  const pairs = [...params.entries()]
    .filter(([key]) => key !== 'hash')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = Buffer.from(hash, 'hex');
  // Новые версии Telegram добавляют поле signature; проверяем подпись и с ним, и без него.
  const variants = [pairs, pairs.filter(([key]) => key !== 'signature')];
  if (!variants.some((variant) => timingSafeEqual(sign(secret, variant), expected))) return null;

  const authDate = Number(params.get('auth_date'));
  if (!Number.isFinite(authDate) || nowMs / 1000 - authDate > MAX_AGE_SECONDS) return null;

  try {
    const user: unknown = JSON.parse(params.get('user') ?? '');
    if (typeof user !== 'object' || user === null) return null;
    const { id, first_name, last_name, username } = user as Record<string, unknown>;
    if (typeof id !== 'number' || typeof first_name !== 'string') return null;
    return {
      id,
      first_name,
      last_name: typeof last_name === 'string' ? last_name : undefined,
      username: typeof username === 'string' ? username : undefined,
    };
  } catch {
    return null;
  }
}
