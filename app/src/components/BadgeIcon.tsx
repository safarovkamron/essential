import { badgeDef, type BadgeId } from '../../../shared/badges.js';

// Картинки значков: медали 3D, сделаны в Gemini. Файл называется как значок: sniper.webp.
// secret.webp — медаль с вопросом для секретных значков, которых у ученика ещё нет.
// Vite даёт файлам имена с хешем, поэтому браузер может хранить их долго.
const FILES = import.meta.glob<string>('../assets/badges/*.webp', { eager: true, query: '?url', import: 'default' });
const ICONS = new Map(
  Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.webp'.length), url]),
);

interface Props {
  /** Значок или 'secret' — скрытый секретный значок. */
  id: BadgeId | 'secret';
  className?: string;
}

/** Медаль значка. Если картинки нет, показываем эмодзи — как в боте. */
export default function BadgeIcon({ id, className }: Props) {
  const src = ICONS.get(id);
  const classes = ['badge-icon', className].filter(Boolean).join(' ');
  if (!src) {
    return <span className={`${classes} badge-icon-emoji`}>{id === 'secret' ? '❓' : badgeDef(id).emoji}</span>;
  }
  return <img className={classes} src={src} alt="" draggable={false} decoding="async" />;
}
