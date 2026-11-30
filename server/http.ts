import { verifyInitData, type TelegramUser } from './telegram.js';

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const value: unknown = await request.json();
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function isInt(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

export function isLang(value: unknown): value is 'uz' | 'ru' {
  return value === 'uz' || value === 'ru';
}

/** Приложение присылает данные Telegram в заголовке: Authorization: tma <initData> */
function authenticate(request: Request): TelegramUser | Response {
  const token = process.env.BOT_TOKEN;
  if (!token) return json({ error: 'server_not_configured' }, 500);

  const header = request.headers.get('authorization') ?? '';
  const initData = header.startsWith('tma ') ? header.slice(4) : '';
  const user = initData ? verifyInitData(initData, token) : null;
  return user ?? json({ error: 'unauthorized' }, 401);
}

/** Обработчик запроса только для учеников, которых подтвердил Telegram. */
export function route(handler: (request: Request, user: TelegramUser) => Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    const user = authenticate(request);
    if (user instanceof Response) return user;
    try {
      return await handler(request, user);
    } catch (error) {
      console.error(error);
      return json({ error: 'server_error' }, 500);
    }
  };
}
