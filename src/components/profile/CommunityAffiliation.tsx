import type { CommunityAffiliation as Affiliation } from '../../types/domain';

export function CommunityAffiliation({ affiliation, size = 18 }: { affiliation?: Affiliation; size?: number }) {
  if (!affiliation) return null;
  return (
    <span
      className="community-affiliation"
      style={{ '--affiliation-size': `${size}px`, background: affiliation.iconColor } as React.CSSProperties}
      title={`Founder of ${affiliation.name}`}
      aria-label={`Founder of ${affiliation.name}`}
    >
      {affiliation.iconUrl ? <img src={affiliation.iconUrl} alt="" /> : affiliation.tag.slice(0, 2)}
    </span>
  );
}
