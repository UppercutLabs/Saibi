import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUpRightIcon, GitBranchIcon, MapPinIcon } from '@phosphor-icons/react';

import { cosmeticById } from '../../data/cosmetics';
import { memberById } from '../../data/members';
import { repositoryById } from '../../data/repositories';
import { serverById } from '../../data/servers';
import { useMemberStanding } from '../../hooks/usePermissions';
import { nextRoleUnlock } from '../../state/permissions';
import { useStore } from '../../state/store';
import { rolesForServer } from '../../state/selectors';
import type { ID } from '../../types/domain';
import { Avatar } from '../ui/Avatar';
import { Button, Chip, ReputationBadge, RoleBadge } from '../ui/primitives';
import { CosmeticBanner } from '../cosmetics/CosmeticBanner';
import './profile.css';

/**
 * The compact profile card.
 *
 * Clicking a member opens this first; the full profile is one deliberate step
 * further. It shows every role the member holds in this server, their server
 * reputation, and the achievements they carry globally, keeping the distinction
 * between "granted by the team" and "earned here" legible at a glance.
 */
export function MemberPopover({
  memberId,
  anchor,
  onClose,
}: {
  memberId: ID;
  anchor: DOMRect;
  onClose: () => void;
}) {
  const { state, dispatch } = useStore();
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: -9999, top: -9999 });

  const member = memberById(memberId);
  const server = serverById(state.activeServerId);
  const standing = useMemberStanding(memberId);
  const unlock = nextRoleUnlock(rolesForServer(server.id), server.id, standing.reputation);
  const banner = cosmeticById(
    memberId === state.currentMemberId ? state.equipped.bannerId : member.cosmetics.bannerId,
  );
  const frameId = memberId === state.currentMemberId ? state.equipped.frameId : member.cosmetics.frameId;

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const margin = 12;
    let left = anchor.left - rect.width - 10;
    if (left < margin) left = anchor.right + 10;
    let top = anchor.top - 8;
    if (top + rect.height + margin > window.innerHeight) {
      top = Math.max(margin, window.innerHeight - rect.height - margin);
    }
    setPosition({ left, top });
  }, [anchor]);

  useEffect(() => {
    ref.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [onClose]);

  const pinned = member.pinnedRepositoryIds.map(repositoryById).filter(Boolean);

  return (
    <div
      ref={ref}
      className="profilecard"
      role="dialog"
      aria-label={`${member.displayName}, compact profile`}
      tabIndex={-1}
      style={{ left: position.left, top: position.top }}
    >
      <CosmeticBanner cosmetic={banner} height={64} />

      <div className="profilecard__head">
        <Avatar member={member} size={62} frameId={frameId} className="profilecard__avatar" />
        <div className="profilecard__badges">
          {member.cosmetics.badgeIds.map((id) => {
            const badge = cosmeticById(id);
            if (!badge) return null;
            return (
              <span
                key={id}
                className="profilecard__badge"
                title={`${badge.name}, earned in ${badge.serverId ? serverById(badge.serverId).name : 'Saibi'}`}
                style={{ '--badge-color': badge.style.colors[0] } as React.CSSProperties}
              >
                {badge.glyph}
              </span>
            );
          })}
        </div>
      </div>

      <div className="profilecard__body">
        <p className="profilecard__name">{member.displayName}</p>
        <p className="profilecard__handle">
          @{member.handle}
          {member.pronouns && <span> · {member.pronouns}</span>}
        </p>

        {member.statusText && <p className="profilecard__status">{member.statusText}</p>}

        <div className="profilecard__section">
          <p className="profilecard__label">Roles in {server.name}</p>
          <div className="profilecard__roles">
            {standing.isOwner && <Chip tone="accent">Owner</Chip>}
            {standing.roles.length > 0 ? (
              standing.roles.map((role) => <RoleBadge key={role.id} role={role} />)
            ) : (
              <span className="profilecard__muted">No roles yet</span>
            )}
          </div>
        </div>

        <div className="profilecard__section">
          <p className="profilecard__label">
            {server.terminology.reputation} in {server.name}
          </p>
          <div className="profilecard__rep">
            <ReputationBadge value={standing.reputation} label={server.terminology.reputation} />
            {unlock && (
              <span className="profilecard__muted">
                {unlock.remaining} to {unlock.role.name}
              </span>
            )}
          </div>
          <p className="profilecard__note">Earned here. It does not carry to another server.</p>
        </div>

        {pinned.length > 0 && (
          <div className="profilecard__section">
            <p className="profilecard__label">Repositories</p>
            {pinned.map(
              (repo) =>
                repo && (
                  <p key={repo.id} className="profilecard__repo">
                    <GitBranchIcon size={13} />
                    <span>
                      {repo.owner}/{repo.name}
                    </span>
                    <span className="profilecard__stars">{repo.stars.toLocaleString('en-GB')}</span>
                  </p>
                ),
            )}
          </div>
        )}

        {member.location && (
          <p className="profilecard__meta">
            <MapPinIcon size={13} /> {member.location}
          </p>
        )}

        <Button
          variant="secondary"
          className="profilecard__full"
          icon={<ArrowUpRightIcon size={14} />}
          onClick={() => {
            onClose();
            dispatch({ type: 'set-overlay', overlay: { kind: 'profile', memberId } });
          }}
        >
          View full profile
        </Button>
      </div>
    </div>
  );
}
