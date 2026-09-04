import {
  CoffeeIcon,
  HammerIcon,
  LaptopIcon,
  MicrophoneStageIcon,
  PersonSimpleRunIcon,
  StarFourIcon,
} from '@phosphor-icons/react';
import { useId, type ReactNode } from 'react';

import type { Stamp as StampModel, StampMark, StampShape } from '../../types/domain';
import './passport.css';

/**
 * A stamp.
 *
 * Drawn rather than composed, because the thing being imitated is ink pressed
 * into paper and nothing made of divs looks like that. Three details do most of
 * the work:
 *
 *   - the ink wobbles. A displacement map fed by fractal noise breaks every
 *     line by a fraction of a unit, which is what stops the rings reading as
 *     vector art;
 *   - the ink is worn. A second noise layer masks it unevenly, so the
 *     impression is heavier in some places than others;
 *   - the impression is crooked. A stamp is pressed by a hand, so each one
 *     takes a fixed tilt derived from its id — the same stamp always lands the
 *     same way, but no two designs line up.
 *
 * Everything is one SVG in a 100×100 space, so a stamp is the same object at
 * 44px in a mini profile and 128px on a passport page.
 */

const MARK_ICON: Record<StampMark, (props: { size: number }) => ReactNode> = {
  'run-club': ({ size }) => <PersonSimpleRunIcon width={size} height={size} weight="fill" />,
  'build-night': ({ size }) => <HammerIcon width={size} height={size} weight="fill" />,
  breakfast: ({ size }) => <CoffeeIcon width={size} height={size} weight="fill" />,
  coworking: ({ size }) => <LaptopIcon width={size} height={size} weight="fill" />,
  talk: ({ size }) => <MicrophoneStageIcon width={size} height={size} weight="fill" />,
  seal: ({ size }) => <StarFourIcon width={size} height={size} weight="fill" />,
};

/** Outer and inner rules for each silhouette, in the shared 100×100 space. */
const BORDER: Record<StampShape, { outer: ReactNode; inner: ReactNode }> = {
  round: {
    outer: <circle cx="50" cy="50" r="46.5" />,
    inner: <circle cx="50" cy="50" r="41" />,
  },
  oval: {
    outer: <ellipse cx="50" cy="50" rx="48" ry="37.5" />,
    inner: <ellipse cx="50" cy="50" rx="43" ry="32.5" />,
  },
  shield: {
    outer: <path d="M7 9 H93 V50 C93 73 76 86 50 95 C24 86 7 73 7 50 Z" />,
    inner: <path d="M13 15 H87 V49 C87 68 73 79 50 87 C27 79 13 68 13 49 Z" />,
  },
  hex: {
    outer: <path d="M27 6 H73 L96 50 L73 94 H27 L4 50 Z" />,
    inner: <path d="M31 13 H69 L88 50 L69 87 H31 L12 50 Z" />,
  },
  diamond: {
    outer: <path d="M50 2 L98 50 L50 98 L2 50 Z" />,
    inner: <path d="M50 10 L90 50 L50 90 L10 50 Z" />,
  },
};

/**
 * Where the type sits inside each silhouette.
 *
 * The interior is otherwise identical across shapes, but the top of a diamond
 * is a point and the top of a circle is not: one arc radius for all five would
 * either waste a circle or run the name straight through a diamond's edge. So
 * each shape says how much room it actually has, and the type is fitted to it.
 */
const LAYOUT: Record<StampShape, { arcRadius: number; arcCentre: number; placeWidth: number; nameMax: number }> = {
  round: { arcRadius: 32, arcCentre: 50, placeWidth: 54, nameMax: 7.4 },
  oval: { arcRadius: 27, arcCentre: 50, placeWidth: 58, nameMax: 6.6 },
  shield: { arcRadius: 27, arcCentre: 52, placeWidth: 50, nameMax: 7 },
  hex: { arcRadius: 25, arcCentre: 51, placeWidth: 52, nameMax: 6.8 },
  diamond: { arcRadius: 23, arcCentre: 53, placeWidth: 36, nameMax: 6 },
};

/** Stable per-stamp tilt: pressed by a hand, so never quite square. */
function tiltOf(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) % 1000;
  return ((hash % 13) - 6) * 0.9;
}

/** Shrinks type until it fits the width it has, rather than spilling out of the ink. */
function fitted(text: string, budget: number, max: number, min: number, ratio = 0.66): number {
  if (!text) return max;
  return Math.max(min, Math.min(max, budget / (text.length * ratio)));
}

function stampDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date
    .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    .toUpperCase();
}

export function Stamp({
  stamp,
  size = 96,
  earned = true,
  /** second line of the hover label: usually the community and the month */
  detail,
  selected = false,
  onClick,
  label,
}: {
  stamp: StampModel;
  size?: number;
  earned?: boolean;
  detail?: string;
  selected?: boolean;
  onClick?: () => void;
  /** overrides the accessible name; the visible label is always the stamp name */
  label?: string;
}) {
  // Ids are per instance: the filters are defined inside each stamp so one
  // never depends on another having been rendered first.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const wobble = `wobble-${uid}`;
  const fleck = `fleck-${uid}`;
  const worn = `worn-${uid}`;
  const arc = `arc-${uid}`;

  const border = BORDER[stamp.shape] ?? BORDER.round;
  const layout = LAYOUT[stamp.shape] ?? LAYOUT.round;
  const { arcRadius: r, arcCentre: cy } = layout;
  const name = stamp.name.toUpperCase();
  const place = stamp.place.toUpperCase();
  const date = stampDate(stamp.issuedOn);

  const body = (
    <svg
      className="stamp__ink"
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role="img"
      aria-label={label ?? stamp.name}
    >
      <defs>
        <filter id={wobble} x="-15%" y="-15%" width="130%" height="130%">
          <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="9" result="t" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="t"
            scale="1.15"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
        <filter id={fleck} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="4" seed="4" />
        </filter>
        <mask id={worn} maskUnits="userSpaceOnUse" x="-10" y="-10" width="120" height="120">
          <rect x="-10" y="-10" width="120" height="120" fill="#fff" />
          <rect x="-10" y="-10" width="120" height="120" filter={`url(#${fleck})`} opacity="0.5" />
        </mask>
        <path id={arc} d={`M ${50 - r},${cy} A ${r},${r} 0 0 1 ${50 + r},${cy}`} fill="none" />
      </defs>

      <g mask={`url(#${worn})`} filter={`url(#${wobble})`}>
        <g className="stamp__rules" fill="none" stroke="currentColor">
          <g strokeWidth="2.6">{border.outer}</g>
          <g strokeWidth="0.9" opacity="0.85">{border.inner}</g>
        </g>

        <text
          className="stamp__name"
          fill="currentColor"
          fontSize={fitted(name, Math.PI * r * 0.9, layout.nameMax, 3.8, 0.74)}
          letterSpacing="0.5"
        >
          <textPath href={`#${arc}`} startOffset="50%" textAnchor="middle">
            {name}
          </textPath>
        </text>

        {stamp.glyph ? (
          <text
            className="stamp__glyph"
            x="50"
            y="49"
            fill="currentColor"
            textAnchor="middle"
            fontSize={fitted(stamp.glyph, 40, 17, 8, 0.72)}
          >
            {stamp.glyph}
          </text>
        ) : (
          <g transform="translate(38 30)" fill="currentColor">
            {MARK_ICON[stamp.mark]?.({ size: 24 }) ?? MARK_ICON.seal({ size: 24 })}
          </g>
        )}

        <path d="M35 58 H65" stroke="currentColor" strokeWidth="0.7" opacity="0.7" />

        {place && (
          <text
            className="stamp__place"
            x="50"
            y="66"
            fill="currentColor"
            textAnchor="middle"
            fontSize={fitted(place, layout.placeWidth, 5.2, 3.2)}
            letterSpacing="0.4"
          >
            {place}
          </text>
        )}
        {date && (
          <text
            className="stamp__date"
            x="50"
            y="74.5"
            fill="currentColor"
            textAnchor="middle"
            fontSize="4.6"
            letterSpacing="0.3"
          >
            {date}
          </text>
        )}
      </g>
    </svg>
  );

  const shell = (
    <>
      {body}
      <span className="stamp__tip" aria-hidden="true">
        <span className="stamp__tipname">{stamp.name}</span>
        {detail && <span className="stamp__tipdetail">{detail}</span>}
      </span>
    </>
  );

  const style = {
    '--stamp-ink': stamp.ink,
    '--stamp-ink-soft': stamp.inkSoft,
    '--stamp-tilt': `${tiltOf(stamp.id)}deg`,
    '--stamp-size': `${size}px`,
  } as React.CSSProperties;

  if (!onClick) {
    return (
      <span
        className="stamp"
        data-earned={earned || undefined}
        data-selected={selected || undefined}
        style={style}
      >
        {shell}
      </span>
    );
  }

  return (
    <button
      type="button"
      className="stamp stamp--button"
      data-earned={earned || undefined}
      data-selected={selected || undefined}
      style={style}
      onClick={onClick}
      aria-pressed={selected}
      title={stamp.name}
    >
      {shell}
    </button>
  );
}

/** The wordmark, so "Pass[port]" is typeset the same way everywhere it appears. */
export function PassportWord({ suffix }: { suffix?: string }) {
  return (
    <span className="passportword">
      Pass<span className="passportword__bracket">[</span>port
      <span className="passportword__bracket">]</span>
      {suffix && <span className="passportword__suffix"> {suffix}</span>}
    </span>
  );
}
