import { GithubLogoIcon, SignOutIcon, SparkleIcon } from '@phosphor-icons/react';

import { useAuth } from '../../auth/AuthContext';
import { memberById } from '../../data/members';
import { useStore } from '../../state/store';
import { useContextMenu } from '../menu/ContextMenu';
import { Avatar } from '../ui/Avatar';
import { IconButton } from '../ui/primitives';

/**
 * The signed-in member's block at the bottom of the left column.
 *
 * It is the same in a server and in the inbox, because the account is the one
 * thing that does not change when the scope does.
 */
export function AccountFooter() {
  const { state, dispatch } = useStore();
  const { user, pending: authPending, signOut } = useAuth();
  const { handler } = useContextMenu();

  const me = memberById(state.currentMemberId);
  const accountName = me.displayName;
  const githubHandle = (user?.user_metadata.user_name as string | undefined) ?? me.githubHandle;
  const avatarUrl = me.avatarUrl ?? (user?.user_metadata.avatar_url as string | undefined);

  const openProfile = () =>
    dispatch({ type: 'set-overlay', overlay: { kind: 'profile', memberId: state.currentMemberId } });

  return (
    <footer className="sidebar__me">
      <div
        className="sidebar__me-identity"
        role="button"
        tabIndex={0}
        aria-label={`Edit profile, ${accountName}`}
        title="Edit your profile"
        onClick={openProfile}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            openProfile();
          }
        }}
        onContextMenu={handler(() => ({
          title: accountName,
          items: [
            {id:'files',label:'Your files and storage',onSelect:()=>dispatch({type:'set-overlay',overlay:{kind:'attachment-storage'}})},
            {
              id: 'inventory',
              label: 'Cosmetic inventory',
              onSelect: () => dispatch({ type: 'set-overlay', overlay: { kind: 'inventory' } }),
            },
            { kind: 'separator', id: 'sep' },
            {
              id: 'shortcuts',
              label: 'Keyboard shortcuts',
              shortcut: '⌘/',
              onSelect: () => dispatch({ type: 'set-overlay', overlay: { kind: 'shortcuts' } }),
            },
            {
              id: 'boundaries',
              label: 'Product status',
              onSelect: () => dispatch({ type: 'set-overlay', overlay: { kind: 'boundaries' } }),
            },
          ],
        }))}
      >
        {avatarUrl ? (
          <img className="sidebar__account-avatar" src={avatarUrl} alt="" />
        ) : (
          <Avatar member={me} size={30} frameId={state.equipped.frameId} />
        )}
        <span className="sidebar__me-text">
          <span className="sidebar__me-name">{accountName}</span>
          <span className="sidebar__me-sub">
            <span className="sidebar__github-handle">
              <GithubLogoIcon size={12} weight="fill" />
              {githubHandle ? `@${githubHandle}` : 'GitHub'}
            </span>
          </span>
        </span>
      </div>
      <IconButton label="Sign out" disabled={authPending} onClick={() => void signOut()}>
        <SignOutIcon size={16} />
      </IconButton>
      <IconButton
        label="Cosmetics and inventory"
        onClick={() => dispatch({ type: 'set-overlay', overlay: { kind: 'inventory' } })}
      >
        <SparkleIcon size={16} />
      </IconButton>
    </footer>
  );
}
