import type { CommunityAffiliation as Affiliation } from '../../types/domain';

export function CommunityAffiliation({ affiliation, size = 18 }: { affiliation?: Affiliation; size?: number }) {
  if (!affiliation) return null;
  return (
    <span
      className="community-affiliation"
      style={{
        '--affiliation-size': `${size}px`,
        background: affiliation.iconUrl ? 'transparent' : affiliation.iconColor,
      } as React.CSSProperties}
      title={`Affiliated with ${affiliation.name}`}
      aria-label={`Affiliated with ${affiliation.name}`}
    >
      {affiliation.iconUrl ? <img src={affiliation.iconUrl} alt="" /> : affiliation.tag.slice(0, 2)}
    </span>
  );
}
