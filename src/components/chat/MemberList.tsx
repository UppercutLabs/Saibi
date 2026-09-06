import { useMemo, useState } from 'react';

import { members as allMembers } from '../../data/members';
import { serverById } from '../../data/servers';
import { usePermissions } from '../../hooks/usePermissions';
import { effectiveRoleIds, hoistedRole } from '../../state/permissions';
import { useStore } from '../../state/store';
import { membershipOf, presenceOf, reputationOf, rolesForServer } from '../../state/selectors';
import type { ID, Member, Role } from '../../types/domain';
import { startDirectConversation } from '../direct/openConversation';
import { useContextMenu } from '../menu/ContextMenu';
import { memberMenu } from '../menu/menus';
import { MemberPopover } from '../profile/MemberPopover';
import { CommunityAffiliation } from '../profile/CommunityAffiliation';
import { Avatar } from '../ui/Avatar';
import { RoleName, SectionLabel, roleStyleVars } from '../ui/primitives';

interface Group {
  key: string;
  label: string;
  color: string | null;
  members: Member[];
}

/**
 * The member list.
 *
 * Members are grouped by their highest hoisted role, exactly as the roles panel
 * orders them, and offline members fall to their own group at the bottom. The
 * name is coloured by the highest role held, which is the only place role
 * colour appears in the list; reputation is never shown here, so the two
 * systems stay visibly separate.
 */
export function MemberList({ onMention }: { onMention: (member: Member) => void }) {
  const { state, dispatch, reload, reloadDirect } = useStore();
  const { handler } = useContextMenu();
  const permissions = usePermissions();
  const [popover, setPopover] = useState<{ memberId: ID; anchor: DOMRect } | null>(null);

  const server = serverById(state.activeServerId);
  const roles = rolesForServer(server.id);

  const groups = useMemo<Group[]>(() => {
    const serverMembers = allMembers.filter((m) => membershipOf(m.id, server.id));
    const byKey = new Map<string, Group>();

    const online = serverMembers.filter((m) => presenceOf(state, m.id) !== 'offline');
    const offline = serverMembers.filter((m) => presenceOf(state, m.id) === 'offline');

    for (const member of online) {
      const membership = membershipOf(member.id, server.id);
      const held = effectiveRoleIds(membership, roles, reputationOf(state, member.id, server.id));
      const isOwner = server.ownerId === member.id;
      const role: Role | undefined = hoistedRole(held, roles);
      const key = isOwner ? '__owner' : (role?.id ?? '__member');
      const label = isOwner ? 'Owner' : (role?.name ?? server.terminology.memberPlural);
      const color = isOwner ? null : (role?.color ?? null);

      if (!byKey.has(key)) byKey.set(key, { key, label, color, members: [] });
      byKey.get(key)?.members.push(member);
    }

    const rankOf = (key: string) =>
      key === '__owner' ? -1 : (roles.find((r) => r.id === key)?.rank ?? 99);

    const ordered = [...byKey.values()].sort((a, b) => rankOf(a.key) - rankOf(b.key));
    for (const group of ordered) {
      group.members.sort((a, b) => a.displayName.localeCompare(b.displayName));
    }

    if (offline.length > 0) {
      ordered.push({
        key: '__offline',
        label: 'Offline',
        color: null,
        members: offline.sort((a, b) => a.displayName.localeCompare(b.displayName)),
      });
    }

    return ordered;
  }, [server, roles, state]);

  return (
    <>
      {groups.map((group) => (
        <section key={group.key}>
          <SectionLabel>
            {group.label} <span className="memberlist__count">{group.members.length}</span>
          </SectionLabel>
          <ul className="panel__block">
            {group.members.map((member) => {
              const membership = membershipOf(member.id, server.id);
              const held = effectiveRoleIds(
                membership,
                roles,
                reputationOf(state, member.id, server.id),
              );
              const highest = roles
                .filter((r) => held.includes(r.id))
                .sort((a, b) => a.rank - b.rank)[0];

              return (
                <li key={member.id}>
                  <button
                    type="button"
                    className="memberrow"
                    data-offline={presenceOf(state, member.id) === 'offline' || undefined}
                    style={roleStyleVars(
                      highest?.color ?? 'var(--text-secondary)',
                      highest?.colorSecondary,
                    )}
                    aria-haspopup="dialog"
                    onClick={(event) =>
                      setPopover({
                        memberId: member.id,
                        anchor: event.currentTarget.getBoundingClientRect(),
                      })
                    }
                    onContextMenu={handler(() =>
                      memberMenu(member, dispatch, permissions, {
                        onMention: () => onMention(member),
                        isSelf: member.id === state.currentMemberId,
                        serverId: state.activeServerId,
                        currentMemberId: state.currentMemberId,
                        reload,
                        onMessage: () =>
                          void startDirectConversation(member.id, dispatch, reloadDirect),
                      }),
                    )}
                  >
                    <Avatar member={member} size={30} presence={presenceOf(state, member.id)} />
                    <span className="memberrow__text">
                      <span className="memberrow__identity">
                        <RoleName
                          className="memberrow__name"
                          name={member.displayName}
                          color={highest?.color ?? 'var(--text-secondary)'}
                          colorSecondary={highest?.colorSecondary}
                          style={highest?.style ?? 'flat'}
                        />
                        <CommunityAffiliation affiliation={member.affiliation} size={15} />
                      </span>
                      {member.statusText && (
                        <span className="memberrow__status">{member.statusText}</span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {popover && (
        <MemberPopover
          memberId={popover.memberId}
          anchor={popover.anchor}
          onClose={() => setPopover(null)}
        />
      )}
    </>
  );
}
