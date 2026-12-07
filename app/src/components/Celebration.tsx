import { useEffect, useMemo } from 'react';
import type { Strings } from '../i18n';
import { haptic } from '../tg';

/** Чему радуемся: выполненной цели дня или новому уровню. */
export type Celebration = { kind: 'goal'; bonus: number } | { kind: 'level'; level: number };

const COLORS = ['#ff5a5f', '#ffb400', '#2fa84f', '#2a7de1', '#a259ff', '#ff7ac6'];
const PIECES = 48;

interface Props {
  t: Strings;
  celebration: Celebration;
  onClose: () => void;
}

/** Окошко с конфетти. Закрывается кнопкой или нажатием мимо окошка. */
export default function CelebrationPopup({ t, celebration, onClose }: Props) {
  useEffect(() => haptic('success'), [celebration]);

  // Конфетти раскладываются один раз на окошко, а не при каждой перерисовке.
  const pieces = useMemo(
    () =>
      Array.from({ length: PIECES }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.5,
        duration: 1.6 + Math.random() * 1.4,
        color: COLORS[i % COLORS.length],
        tilt: Math.round(Math.random() * 180),
      })),
    [celebration],
  );

  const [emoji, title, sub] =
    celebration.kind === 'goal'
      ? ['🎯', t.celebrateGoal, t.celebrateBonus(celebration.bonus)]
      : ['⭐', t.celebrateLevel(celebration.level), t.celebrateLevelSub];

  return (
    <div className="celebrate" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="confetti" aria-hidden="true">
        {pieces.map((p, i) => (
          <i
            key={i}
            style={{
              left: `${p.left}%`,
              background: p.color,
              rotate: `${p.tilt}deg`,
              animationDelay: `${p.delay}s`,
              animationDuration: `${p.duration}s`,
            }}
          />
        ))}
      </div>
      <div className="celebrate-card" onClick={(event) => event.stopPropagation()}>
        <div className="emoji">{emoji}</div>
        <h2>{title}</h2>
        <p className="hint">{sub}</p>
        <button className="btn primary" onClick={onClose} autoFocus>
          {t.great}
        </button>
      </div>
    </div>
  );
}
