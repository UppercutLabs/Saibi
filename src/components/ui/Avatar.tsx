import { cosmeticById } from '../../data/cosmetics';
import type { Member, PresenceState } from '../../types/domain';
import './avatar.css';

/** Pick a legible label colour for an arbitrary avatar fill. */
export function readableOn(hex: string): string {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  const channel = (i: number) => {
    const srgb = parseInt(full.slice(i * 2, i * 2 + 2), 16) / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
  return luminance > 0.42 ? '#10131a' : '#ffffff';
}

const ACCENT_GLYPH: Record<string, string> = {
  star: '★',
  spark: '✦',
  orbit: '●',
  wave: '≈',
};

interface AvatarProps {
  member: Member;
  size?: number;
  /** overrides the member's own equipped frame, used for live previews */
  frameId?: string | null;
  presence?: PresenceState | false;
  className?: string;
}

/**
 * Circular avatar with an optional cosmetic frame.
 *
 * The frame is drawn from the cosmetic's template and palette colours only.
 * There is no path from cosmetic data to a size, a position or a stylesheet, so
 * a frame can never grow to cover anything around it.
 */
export function Avatar({ member, size = 40, frameId, presence, className }: AvatarProps) {
  const cosmetic = cosmeticById(frameId === undefined ? member.cosmetics.frameId : frameId);
  const colors = cosmetic?.style.colors ?? [];
  const shown = presence === false ? undefined : (presence ?? member.presence);

  return (
    <span
      className={`avatar${className ? ` ${className}` : ''}`}
      style={
        {
          '--av-size': `${size}px`,
          '--av-f1': colors[0] ?? 'transparent',
          '--av-f2': colors[1] ?? colors[0] ?? 'transparent',
        } as React.CSSProperties
      }
    >
      {cosmetic && (
        <span className="avatar__frame" data-frame={cosmetic.style.template} aria-hidden="true" />
      )}
      <span
        className="avatar__disc"
        style={{ background: member.avatarColor, color: readableOn(member.avatarColor) }}
        aria-hidden="true"
      >
        {member.avatarUrl ? <img src={member.avatarUrl} alt="" /> : member.initials}
      </span>
      {cosmetic?.style.accent && cosmetic.style.accent !== 'none' && size >= 32 && (
        <span className="avatar__accent" aria-hidden="true">
          {ACCENT_GLYPH[cosmetic.style.accent]}
        </span>
      )}
      {shown && (
        <span className="avatar__presence" data-presence={shown} title={PRESENCE_LABEL[shown]}>
          <span className="sr-only">{PRESENCE_LABEL[shown]}</span>
        </span>
      )}
    </span>
  );
}

export const PRESENCE_LABEL: Record<PresenceState, string> = {
  online: 'Online',
  idle: 'Idle',
  busy: 'Do not disturb',
  offline: 'Offline',
};
