import type { BannerTemplate, Cosmetic } from '../../types/domain';
import './cosmetic.css';

/**
 * Renders a username banner from a cosmetic.
 *
 * As with frames, a banner is a template name plus at most two palette colours.
 * The recipes below are the only shapes that exist, so a banner cannot be a
 * screenshot, an animation, or anything that could pass for a system message.
 */
export function CosmeticBanner({
  cosmetic,
  height = 64,
  fallback,
}: {
  cosmetic?: Cosmetic;
  height?: number;
  /** used when the member has no banner equipped */
  fallback?: [string, string];
}) {
  const colors = cosmetic?.style.colors ?? fallback ?? ['#2a2f42', '#171a25'];
  const template = (cosmetic?.style.template ?? 'linear') as BannerTemplate;

  return (
    <div
      className="cosbanner"
      data-template={template}
      aria-hidden="true"
      style={
        {
          height,
          '--cb-1': colors[0],
          '--cb-2': colors[1] ?? colors[0],
        } as React.CSSProperties
      }
    />
  );
}
