import { useEffect, useState } from 'react';
import {
  BADGES,
  badgeDef,
  evolvedFrom,
  tierLabel,
  type BadgeDef,
  type BadgeGroup,
  type BadgeId,
} from '../../../shared/badges.js';
import type { EarnedBadge } from '../backend';
import BadgeIcon from './BadgeIcon';
import type { Lang, Strings } from '../i18n';

const GROUPS: BadgeGroup[] = ['study', 'reviews', 'streak', 'fun', 'secret'];

/** Всё о значке у ученика: ступени, сколько раз получен, когда первый и последний раз. */
interface BadgeState {
  def: BadgeDef;
  tiers: EarnedBadge[];
  total: number;
  firstAt: string | null;
  lastAt: string | null;
}

function badgeState(def: BadgeDef, earned: EarnedBadge[]): BadgeState {
  const tiers = earned.filter((badge) => badge.id === def.id).sort((a, b) => (a.tier ?? 0) - (b.tier ?? 0));
  const firsts = tiers.map((badge) => badge.firstAt).sort();
  const lasts = tiers.map((badge) => badge.lastAt).sort();
  return {
    def,
    tiers,
    total: tiers.reduce((sum, badge) => sum + badge.count, 0),
    firstAt: firsts[0] ?? null,
    lastAt: lasts[lasts.length - 1] ?? null,
  };
}

/** «8 дек». Месяцы свои: не во всех телефонах есть узбекские. */
function formatDay(iso: string, t: Strings): string {
  const date = new Date(iso);
  return `${date.getDate()} ${t.months[date.getMonth()]}`;
}

const isSecretHidden = (state: BadgeState) => state.def.group === 'secret' && state.total === 0;

interface PanelProps {
  t: Strings;
  lang: Lang;
  earned: EarnedBadge[];
  worn: BadgeId | null;
  onWear: (badge: BadgeId | null) => void;
}

/** Значки в профиле: по группам, полученные — цветные, остальные — серые, секретные — медаль с вопросом. */
export function BadgesPanel({ t, lang, earned, worn, onWear }: PanelProps) {
  const [open, setOpen] = useState<BadgeId | null>(null);
  const states = new Map(BADGES.map((def) => [def.id, badgeState(def, earned)]));
  const earnedCount = [...states.values()].filter((state) => state.total > 0).length;

  return (
    <section className="panel">
      <div className="panel-head">
        <span className="panel-title">🏅 {t.badgesTitle}</span>
        <span className="panel-side">
          {earnedCount} / {BADGES.length}
        </span>
      </div>

      {GROUPS.map((group) => (
        <div key={group} className="badge-group">
          <p className="badge-group-title">{t.badgeGroups[group]}</p>
          <div className="badge-grid">
            {BADGES.filter((def) => def.group === group).map((def) => {
              const state = states.get(def.id)!;
              const has = state.total > 0;
              const top = state.tiers[state.tiers.length - 1];
              const hidden = isSecretHidden(state);
              return (
                <button
                  key={def.id}
                  className={['badge-tile', has ? 'earned' : 'locked', worn === def.id ? 'worn' : ''].join(' ').trim()}
                  onClick={() => setOpen(def.id)}
                >
                  <BadgeIcon id={hidden ? 'secret' : def.id} className="badge-emoji" />
                  <span className="badge-name">{hidden ? t.secretBadge : def.name[lang]}</span>
                  {has && top.tier !== null && <span className="badge-tier">{tierLabel(def.id, top.tier, lang)}</span>}
                  {def.repeatable && state.total > 1 && <span className="badge-count">×{state.total}</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {open && (
        <BadgeSheet
          t={t}
          lang={lang}
          state={states.get(open)!}
          evolvedTo={(() => {
            const to = badgeDef(open).evolves?.to;
            return to && states.get(to)!.total > 0 ? badgeDef(to) : null;
          })()}
          worn={worn === open}
          onWear={(wear) => onWear(wear ? open : null)}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}

interface SheetProps {
  t: Strings;
  lang: Lang;
  state: BadgeState;
  /** Секретный значок, в который этот уже превратился. */
  evolvedTo: BadgeDef | null;
  worn: boolean;
  onWear: (wear: boolean) => void;
  onClose: () => void;
}

/** Карточка значка: как получить, ступени, сколько раз и когда получен; «Носить» и «Снять». */
function BadgeSheet({ t, lang, state, evolvedTo, worn, onWear, onClose }: SheetProps) {
  const { def, total } = state;
  const has = total > 0;
  const hidden = isSecretHidden(state);
  const from = def.group === 'secret' ? evolvedFrom(def.id) : undefined;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const title = hidden ? t.secretBadge : def.name[lang];
  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="sheet" onClick={(event) => event.stopPropagation()}>
        <BadgeIcon id={hidden ? 'secret' : def.id} className={has ? 'sheet-emoji' : 'sheet-emoji locked'} />
        <h2>{title}</h2>

        {hidden ? (
          <p className="sheet-text">{t.secretHint}</p>
        ) : from ? (
          <p className="sheet-text">{t.badgeFrom(`${from.emoji} ${from.name[lang]}`)}</p>
        ) : (
          <p className="sheet-text">
            <span className="sheet-label">{t.badgeHow}:</span> {def.hint[lang]}
          </p>
        )}

        {def.tiers && (
          <div className="sheet-tiers">
            {def.tiers.map((tier) => {
              const got = state.tiers.find((badge) => badge.tier === tier);
              return (
                <span key={tier} className={got ? 'sheet-tier got' : 'sheet-tier'}>
                  {tierLabel(def.id, tier, lang)}
                  {got && <b>{def.repeatable ? ` ×${got.count}` : ' ✓'}</b>}
                </span>
              );
            })}
          </div>
        )}

        {has ? (
          <div className="sheet-stats">
            {def.repeatable && <span>{t.badgeTimes(total)}</span>}
            {state.firstAt && (
              <span>
                {def.repeatable ? t.badgeFirst : t.badgeGot}: {formatDay(state.firstAt, t)}
              </span>
            )}
            {def.repeatable && total > 1 && state.lastAt && (
              <span>
                {t.badgeLast}: {formatDay(state.lastAt, t)}
              </span>
            )}
          </div>
        ) : (
          !hidden && <p className="sheet-text dim">{t.badgeNotYet}</p>
        )}

        {/* Сколько раз нужно для секретного значка, не показываем. */}
        {has && def.evolves && (
          <p className="sheet-note">
            {evolvedTo ? t.badgeEvolved(`${evolvedTo.emoji} ${evolvedTo.name[lang]}`) : t.badgeKeepGoing}
          </p>
        )}

        <div className="sheet-buttons">
          {has && (
            <button className={worn ? 'btn ghost' : 'btn primary'} onClick={() => onWear(!worn)}>
              {worn ? t.takeOff : t.wear}
            </button>
          )}
          <button className="btn ghost" onClick={onClose}>
            {t.close}
          </button>
        </div>
        {has && !worn && <p className="sheet-text small">{t.wearHint}</p>}
      </div>
    </div>
  );
}
