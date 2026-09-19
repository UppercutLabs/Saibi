import {
  CalendarCheckIcon,
  CertificateIcon,
  CheckCircleIcon,
  GitBranchIcon,
  MapPinIcon,
  StarIcon,
} from '@phosphor-icons/react';
import type { ReactNode } from 'react';

import { cosmeticById } from '../../data/cosmetics';
import { memberById } from '../../data/members';
import { repositoryById } from '../../data/repositories';
import { serverById, servers } from '../../data/servers';
import { useMemberStanding } from '../../hooks/usePermissions';
import { formatRelative } from '../../lib/time';
import { useStore } from '../../state/store';
import { membershipOf, reputationOf } from '../../state/selectors';
import type { AchievementIcon, ID } from '../../types/domain';
import { REPUTATION_REASON_LABELS } from '../../types/domain';
import { CosmeticBanner } from '../cosmetics/CosmeticBanner';
import { PassportSection } from '../passport/PassportSection';
import { ServerMark } from '../shell/ServerMark';
import { Avatar } from '../ui/Avatar';
import { EditProfile } from './EditProfile';
import { CommunityAffiliation } from './CommunityAffiliation';
import { Button, Chip, Modal, ReputationBadge, RoleBadge } from '../ui/primitives';
import './profile.css';

const ACHIEVEMENT_ICON: Record<AchievementIcon, ReactNode> = {
  solution: <CheckCircleIcon size={16} weight="fill" />,
  event: <CalendarCheckIcon size={16} weight="fill" />,
  repo: <GitBranchIcon size={16} weight="bold" />,
  chapter: <MapPinIcon size={16} weight="fill" />,
  founder: <StarIcon size={16} weight="fill" />,
};

/**
 * The full profile.
 *
 * Identity is global: one person, one profile, visible across Saibi. What is
 * per-server is the reputation column beside each membership, and the roles
 * shown for the server currently being viewed. Achievements stay global,
 * because a thing you did somewhere still happened.
 */
export function ProfileModal({ memberId, onClose }: { memberId: ID; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const member = memberById(memberId);
  const isSelf = memberId === state.currentMemberId;
  const standing = useMemberStanding(memberId);
  const activeServer = serverById(state.activeServerId);

  const banner = cosmeticById(isSelf ? state.equipped.bannerId : member.cosmetics.bannerId);
  const frameId = isSelf ? state.equipped.frameId : member.cosmetics.frameId;
  const badgeIds = isSelf ? state.equipped.badgeIds : member.cosmetics.badgeIds;

  const visibleServers = member.visibleServerIds
    .map((id) => servers.find((s) => s.id === id))
    .filter(Boolean);

  const ledger = state.ledger
    .filter((entry) => entry.memberId === memberId && entry.serverId === state.activeServerId)
    .slice(0, 6);

  const badges = (
    <div className="profile__badges">
      {badgeIds.map((id) => {
        const badge = cosmeticById(id);
        return badge ? (
          <span
            key={id}
            className="profilecard__badge"
            title={`${badge.name}${badge.serverId ? `, from ${serverById(badge.serverId).name}` : ''}`}
            style={{ '--badge-color': badge.style.colors[0] } as React.CSSProperties}
          >
            {badge.glyph}
          </span>
        ) : null;
      })}
    </div>
  );

  return (
    <Modal title={member.displayName} onClose={onClose} width={760}>
      <CosmeticBanner cosmetic={banner} height={96} />

      {isSelf ? (
        <EditProfile member={member} frameId={frameId}>
          {badges}
        </EditProfile>
      ) : (
        <>
          <div className="profile__head">
            <Avatar member={member} size={84} frameId={frameId} />
            <div className="profile__identity">
              <p className="profile__name">
                {member.displayName}<CommunityAffiliation affiliation={member.affiliation} size={21} />
              </p>
              <p className="profile__handle">
                @{member.handle}
                {member.pronouns && ` · ${member.pronouns}`}
                {member.location && ` · ${member.location}`}
              </p>
            </div>
            {badges}
          </div>
          <p className="profile__bio">{member.bio}</p>
        </>
      )}

      {isSelf && <Button size="sm" onClick={()=>dispatch({type:'set-overlay',overlay:{kind:'attachment-storage'}})}>Your files and storage</Button>}

      <div className="profile__grid">
        <section className="profile__section">
          <h3>Roles in {activeServer.name}</h3>
          <div className="profilecard__roles">
            {standing.isOwner && <Chip tone="accent">Owner</Chip>}
            {standing.roles.length > 0 ? (
              standing.roles.map((role) => <RoleBadge key={role.id} role={role} />)
            ) : (
              <span className="profilecard__muted">No roles in this server</span>
            )}
          </div>
          <p className="profilecard__note">
            Roles are granted by this server's team and carry permissions. They are not the same
            thing as reputation and never convert into it.
          </p>
        </section>

        <section className="profile__section">
          <h3>Communities</h3>
          <ul className="profile__servers">
            {visibleServers.map(
              (server) =>
                server && (
                  <li key={server.id}>
                    <ServerMark server={server} size={32} radius="md" />
                    <span className="profile__server-text">
                      <span className="profile__server-name">{server.name}</span>
                      <span className="profile__server-sub">
                        Joined{' '}
                        {membershipOf(member.id, server.id)?.joinedOn
                          ? new Date(
                              membershipOf(member.id, server.id)?.joinedOn as string,
                            ).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
                          : 'recently'}
                      </span>
                    </span>
                    <span className="profile__server-rep">
                      <ReputationBadge
                        value={reputationOf(state, member.id, server.id)}
                        label={server.terminology.reputation}
                        size="sm"
                      />
                    </span>
                  </li>
                ),
            )}
          </ul>
          <p className="profilecard__note">
            One identity across Saibi. The score beside each community belongs to that community
            alone.
          </p>
        </section>

        <PassportSection memberId={memberId} />

        <section className="profile__section">
          <h3>Achievements</h3>
          {member.achievements.length === 0 ? (
            <p className="profilecard__muted">Nothing yet.</p>
          ) : (
            <ul className="profile__achievements">
              {member.achievements.map((achievement) => (
                <li key={achievement.id}>
                  <span className="profile__achievement-icon" aria-hidden="true">
                    {ACHIEVEMENT_ICON[achievement.icon]}
                  </span>
                  <span className="profile__achievement-text">
                    <strong>{achievement.label}</strong>
                    <span>
                      {serverById(achievement.serverId).name} ·{' '}
                      {new Date(achievement.awardedOn).toLocaleDateString('en-GB', {
                        month: 'long',
                        year: 'numeric',
                      })}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="profilecard__note">
            Achievements stay visible on the global profile even though the reputation that earned
            them does not travel.
          </p>
        </section>

        <section className="profile__section">
          <h3>
            {activeServer.terminology.reputation} in {activeServer.name}
          </h3>
          <ReputationBadge
            value={standing.reputation}
            label={activeServer.terminology.reputation}
          />
          {ledger.length > 0 ? (
            <ul className="profile__ledger" style={{ marginTop: 'var(--space-5)' }}>
              {ledger.map((entry) => (
                <li key={entry.id}>
                  <span className="profile__ledger-amount">+{entry.amount}</span>
                  <span className="profile__ledger-detail">
                    {REPUTATION_REASON_LABELS[entry.reason]}. {entry.detail}
                  </span>
                  <span className="profile__ledger-when">{formatRelative(entry.at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="profilecard__note">
              No recent awards recorded in this server. Reputation can fall as well as rise, but
              there is no public downvote anywhere in Saibi.
            </p>
          )}
        </section>

        {member.pinnedRepositoryIds.length > 0 && (
          <section className="profile__section">
            <h3>Repositories</h3>
            <ul className="panel__links">
              {member.pinnedRepositoryIds.map((id) => {
                const repo = repositoryById(id);
                return repo ? (
                  <li key={id}>
                    <GitBranchIcon size={13} />
                    <span style={{ fontFamily: 'var(--font-mono)' }}>
                      {repo.owner}/{repo.name}
                    </span>
                    <span style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>
                      {repo.stars.toLocaleString('en-GB')}
                    </span>
                  </li>
                ) : null;
              })}
            </ul>
          </section>
        )}

        {member.githubHandle && (
          <section className="profile__section">
            <h3>Elsewhere</h3>
            <p className="profilecard__repo">
              <CertificateIcon size={13} /> github.com/{member.githubHandle}
            </p>
            <p className="profilecard__note">
              Linked repository data is read from GitHub using the member’s existing access.
            </p>
          </section>
        )}
      </div>
    </Modal>
  );
}
