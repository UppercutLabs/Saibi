import { useState } from 'react';
import { CheckIcon, LockSimpleIcon, ShieldCheckIcon } from '@phosphor-icons/react';

import { themes } from '../../data/themes';
import { memberById } from '../../data/members';
import { serverById } from '../../data/servers';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../state/store';
import { rolesForServer } from '../../state/selectors';
import { PERMISSION_LABELS, type PermissionKey } from '../../types/domain';
import { Avatar } from '../ui/Avatar';
import { Button, Chip, Modal, RoleBadge, Tabs } from '../ui/primitives';
import './settings.css';

type Tab = 'overview' | 'themes' | 'roles' | 'cosmetics';

export function ServerSettingsModal({ tab, onClose }: { tab: Tab; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const [active, setActive] = useState<Tab>(tab);
  const server = serverById(state.activeServerId);
  const permissions = usePermissions();

  return (
    <Modal
      title={`${server.name} settings`}
      description={server.description}
      onClose={onClose}
      width={860}
    >
      <Tabs
        label="Server settings"
        value={active}
        onChange={setActive}
        tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'themes', label: 'Themes', count: server.themeIds.length },
          { id: 'roles', label: 'Roles', count: rolesForServer(server.id).length },
          { id: 'cosmetics', label: 'Cosmetics' },
        ]}
      />

      <div style={{ paddingTop: 'var(--space-7)' }}>
        {active === 'overview' && (
          <div className="settings__grid">
            <section>
              <h3>Identity</h3>
              <div className="settings__identity">
                <span
                  className="settings__logo"
                  style={{ background: server.iconColor }}
                  aria-hidden="true"
                >
                  {server.tag}
                </span>
                <div
                  className="settings__bannerpreview"
                  style={{
                    backgroundImage: `linear-gradient(150deg, ${server.bannerGradient[0]}, ${server.bannerGradient[1]})`,
                  }}
                  aria-hidden="true"
                />
              </div>
              <p className="settings__hint">
                The logo appears in the server rail, the banner behind the server name. Both are
                owner-controlled.
              </p>
            </section>

            <section>
              <h3>Primary action</h3>
              <p className="settings__value">{server.primaryAction.label}</p>
              <p className="settings__hint">
                One action pinned under the server name. Owners choose what it is and where it goes;
                here it opens the help forum.
              </p>
            </section>

            <section>
              <h3>Terminology</h3>
              <dl className="settings__terms">
                <div>
                  <dt>Space</dt>
                  <dd>{server.terminology.space}</dd>
                </div>
                <div>
                  <dt>Member</dt>
                  <dd>{server.terminology.member}</dd>
                </div>
                <div>
                  <dt>Reputation</dt>
                  <dd>{server.terminology.reputation}</dd>
                </div>
              </dl>
              <p className="settings__hint">
                Owners rename the platform's concepts. Halyard calls spaces rooms and reputation
                standing, and the whole interface follows.
              </p>
            </section>

            <section>
              <h3>Owner</h3>
              <div className="settings__owner">
                <Avatar member={memberById(server.ownerId)} size={32} />
                <span>{memberById(server.ownerId).displayName}</span>
              </div>
            </section>
          </div>
        )}

        {active === 'themes' && <ThemePicker />}

        {active === 'roles' && <RolesPanel />}

        {active === 'cosmetics' && (
          <div>
            <p className="settings__hint" style={{ marginBottom: 'var(--space-6)' }}>
              Servers can create and distribute their own cosmetics. Members keep them on their
              global profile and can wear them anywhere, alongside items from other communities.
            </p>
            <div className="cosgrid">
              {state.cosmetics
                .filter((c) => c.serverId === server.id)
                .map((cosmetic) => (
                  <article key={cosmetic.id} className="coscard">
                    <div className="coscard__preview">
                      <span className="coscard__glyph" aria-hidden="true">
                        {cosmetic.glyph ?? '◍'}
                      </span>
                    </div>
                    <p className="coscard__name">{cosmetic.name}</p>
                    <p className="coscard__source">{cosmetic.kind}</p>
                  </article>
                ))}
            </div>
            <Button
              variant="secondary"
              style={{ marginTop: 'var(--space-6)' }}
              disabled={!permissions.can('manage.cosmetics')}
              title={
                permissions.can('manage.cosmetics')
                  ? undefined
                  : 'Creating cosmetics needs the Create cosmetics permission.'
              }
              onClick={() => dispatch({ type: 'set-overlay', overlay: { kind: 'inventory' } })}
            >
              Open the cosmetic studio
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
}

/**
 * Theme selection.
 *
 * The owner picks one theme and it applies across the whole application, not
 * just this server's spaces. Members cannot override it in this prototype,
 * which is the decision the canvas records.
 */
function ThemePicker() {
  const { state, dispatch } = useStore();
  const permissions = usePermissions();
  const server = serverById(state.activeServerId);
  const activeId = state.activeThemeByServer[server.id];
  const mayChange = permissions.can('manage.theme');

  const available = themes.filter(
    (theme) => server.themeIds.includes(theme.id) || theme.serverId === server.id,
  );

  return (
    <div>
      <p className="settings__hint" style={{ marginBottom: 'var(--space-6)' }}>
        A theme is a fixed set of colour tokens. It cannot move, resize or hide anything, which is
        why safety, account and moderation controls stay reachable under every theme in the library.
      </p>

      <div className="themegrid">
        {available.map((theme) => (
          <article key={theme.id} className="themecard" data-active={theme.id === activeId || undefined}>
            <div className="themecard__preview" aria-hidden="true">
              <span style={{ background: theme.tokens['surface-rail'] }} />
              <span style={{ background: theme.tokens['surface-sidebar'] }} />
              <span style={{ background: theme.tokens['surface-content'] }}>
                <em style={{ background: theme.tokens.accent }} />
                <em style={{ background: theme.tokens['text-muted'], width: '60%' }} />
                <em style={{ background: theme.tokens['border-strong'], width: '40%' }} />
              </span>
              <span style={{ background: theme.tokens['surface-panel'] }} />
            </div>
            <div className="themecard__body">
              <p className="themecard__name">
                {theme.name}
                {theme.id === activeId && (
                  <Chip tone="positive">
                    <CheckIcon size={10} weight="bold" /> Active
                  </Chip>
                )}
              </p>
              <p className="themecard__author">
                {theme.appearance} · by {theme.author}
              </p>
              <Button
                size="sm"
                variant={theme.id === activeId ? 'secondary' : 'primary'}
                disabled={!mayChange || theme.id === activeId}
                title={mayChange ? undefined : 'Changing the theme needs the Manage theme permission.'}
                onClick={() => {
                  dispatch({ type: 'set-theme', serverId: server.id, themeId: theme.id });
                  dispatch({
                    type: 'push-toast',
                    toast: {
                      title: `${theme.name} applied`,
                      detail: 'The theme applies across the whole application while you are in this server.',
                      tone: 'success',
                    },
                  });
                }}
              >
                {theme.id === activeId ? 'In use' : 'Apply'}
              </Button>
            </div>
          </article>
        ))}
      </div>

      <div className="settings__guard">
        <ShieldCheckIcon size={18} />
        <div>
          <p className="settings__guardtitle">What a theme cannot do</p>
          <p className="settings__hint">
            Theme authors supply colour values for a fixed list of tokens, and every value is
            checked before it reaches the document. There is no route to a selector, a size, a
            position or a URL, so no theme can conceal a report button, a moderation action or an
            account control.
          </p>
        </div>
      </div>
    </div>
  );
}

/** Roles: ordered, permission-bearing, and kept visually apart from reputation. */
function RolesPanel() {
  const { state } = useStore();
  const server = serverById(state.activeServerId);
  const roles = rolesForServer(server.id).sort((a, b) => a.rank - b.rank);

  return (
    <div>
      <p className="settings__hint" style={{ marginBottom: 'var(--space-6)' }}>
        Roles are ordered. Only the highest one a member holds appears beside their name, and a
        higher role wins any space-level permission conflict. Two of these are granted automatically
        by reputation; the rest are handed out by the team.
      </p>

      <ul className="rolelist">
        {roles.map((role) => (
          <li key={role.id} className="rolelist__row">
            <span className="rolelist__rank">{role.rank}</span>
            <div className="rolelist__main">
              <div className="rolelist__head">
                <RoleBadge role={role} />
                {role.hoisted && <Chip>Shown separately in the member list</Chip>}
                {role.reputationThreshold !== undefined && (
                  <Chip tone="accent">Unlocks at {role.reputationThreshold} reputation</Chip>
                )}
              </div>
              {role.earnedBy && <p className="settings__hint">{role.earnedBy}</p>}
              <ul className="rolelist__perms">
                {role.permissions.map((permission: PermissionKey) => (
                  <li key={permission}>{PERMISSION_LABELS[permission]}</li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ul>

      <div className="settings__guard">
        <LockSimpleIcon size={18} />
        <div>
          <p className="settings__guardtitle">Roles and reputation stay separate</p>
          <p className="settings__hint">
            Reputation is a number earned in {server.name} and it never leaves. A role is a grant of
            permission. The only bridge between them is a threshold an owner sets deliberately, and
            it is written on the role above.
          </p>
        </div>
      </div>
    </div>
  );
}
