import { useEffect, useMemo } from 'react';
import { badgeDef, tierLabel, type BadgeId, type NewBadge } from '../../../shared/badges.js';
import type { Lang, Strings } from '../i18n';
import { haptic } from '../tg';
import BadgeIcon from './BadgeIcon';

/** Чему радуемся: цели дня, новому уровню, новым значкам или превращению значка в секретный. */
export type Celebration =
  | { kind: 'goal'; bonus: number }
  | { kind: 'level'; level: number }
  | { kind: 'badges'; badges: NewBadge[] }
  | { kind: 'evolve'; from: BadgeId; to: BadgeId };

const COLORS = ['#ff5a5f', '#ffb400', '#2fa84f', '#2a7de1', '#a259ff', '#ff7ac6'];
const PIECES = 48;

interface Props {
  t: Strings;
  lang: Lang;
  celebration: Celebration;
  onClose: () => void;
}

/** Окошко с конфетти. Закрывается кнопкой или нажатием мимо окошка. */
export default function CelebrationPopup({ t, lang, celebration, onClose }: Props) {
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

  const title = celebrationTitle(t, celebration);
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
        <CelebrationBody t={t} lang={lang} celebration={celebration} title={title} />
        <button className="btn primary" onClick={onClose} autoFocus>
          {t.great}
        </button>
      </div>
    </div>
  );
}

function celebrationTitle(t: Strings, celebration: Celebration): string {
  switch (celebration.kind) {
    case 'goal':
      return t.celebrateGoal;
    case 'level':
      return t.celebrateLevel(celebration.level);
    case 'badges':
      return celebration.badges.length > 1 ? t.celebrateBadges : t.celebrateBadge;
    case 'evolve':
      return t.celebrateSecret;
  }
}

/** «Грамотей · 🥉 10 ×3» */
function badgeLine(badge: NewBadge, lang: Lang) {
  const def = badgeDef(badge.id);
  const tier = badge.tier === null ? '' : ` · ${tierLabel(badge.id, badge.tier, lang)}`;
  return { id: badge.id, text: `${def.name[lang]}${tier}`, count: def.repeatable && badge.count > 1 ? badge.count : null };
}

function CelebrationBody({ t, lang, celebration, title }: Omit<Props, 'onClose'> & { title: string }) {
  switch (celebration.kind) {
    case 'goal':
    case 'level':
      return (
        <>
          <div className="emoji">{celebration.kind === 'goal' ? '🎯' : '⭐'}</div>
          <h2>{title}</h2>
          <p className="hint">
            {celebration.kind === 'goal' ? t.celebrateBonus(celebration.bonus) : t.celebrateLevelSub}
          </p>
        </>
      );
    case 'badges': {
      const lines = celebration.badges.map((badge) => badgeLine(badge, lang));
      if (lines.length === 1) {
        const [line] = lines;
        return (
          <>
            <BadgeIcon id={line.id} className="celebrate-badge badge-pop" />
            <h2>{title}</h2>
            <p className="hint">
              <b>{line.text}</b>
              {line.count && <span className="badge-times"> ×{line.count}</span>}
            </p>
          </>
        );
      }
      return (
        <>
          <div className="emoji">🏅</div>
          <h2>{title}</h2>
          <ul className="badge-list">
            {lines.map((line, i) => (
              <li key={i} style={{ animationDelay: `${0.15 + i * 0.12}s` }}>
                <BadgeIcon id={line.id} className="badge-list-emoji" />
                <span>{line.text}</span>
                {line.count && <span className="badge-times">×{line.count}</span>}
              </li>
            ))}
          </ul>
        </>
      );
    }
    case 'evolve': {
      const from = badgeDef(celebration.from);
      const to = badgeDef(celebration.to);
      return (
        <>
          {/* Старый значок вздрагивает и исчезает, на его месте появляется секретный. */}
          <div className="evolve" aria-hidden="true">
            <span className="evolve-from">
              <BadgeIcon id={from.id} />
            </span>
            <span className="evolve-arrow">→</span>
            <span className="evolve-to">
              <BadgeIcon id={to.id} />
            </span>
          </div>
          <h2>{title}</h2>
          <p className="hint">
            <b>{to.name[lang]}</b>
            <br />
            {t.celebrateEvolve(`${from.emoji} ${from.name[lang]}`)}
          </p>
        </>
      );
    }
  }
}
