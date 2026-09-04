import type { CSSProperties } from 'react';

import type { Server } from '../../types/domain';

/**
 * A server's icon, wherever a server is represented.
 *
 * One component rather than the same conditional written out at each call site,
 * because that is how the rail ended up showing an owner's uploaded image while
 * the profile card still showed their two-letter tag. The rule is here once: an
 * uploaded image if there is one, otherwise the tag on the server's colour.
 */
export function ServerMark({
  server,
  size = 44,
  radius = 'lg',
  className,
}: {
  server: Pick<Server, 'name' | 'tag' | 'iconColor' | 'iconUrl'>;
  size?: number;
  /** the rail squircles on hover; everywhere else is a fixed corner */
  radius?: 'sm' | 'md' | 'lg' | 'full';
  className?: string;
}) {
  const style = {
    '--mark-size': `${size}px`,
    '--mark-color': server.iconColor,
    // The tag has to stay legible as the mark shrinks, so it is a ratio of the
    // size rather than a fixed step.
    '--mark-text': `${Math.max(10, Math.round(size * 0.36))}px`,
  } as CSSProperties;

  return (
    <span className={`servermark${className ? ` ${className}` : ''}`} data-radius={radius} style={style}>
      {server.iconUrl ? (
        <img className="servermark__image" src={server.iconUrl} alt="" />
      ) : (
        <span className="servermark__tag" aria-hidden="true">
          {server.tag}
        </span>
      )}
    </span>
  );
}
