import {AttachmentStorage} from './components/chat/AttachmentStorage';
import { SpaceLibrary } from './components/custom/SpaceLibrary';
import { Collections } from './components/collections/Collections';
import { Inbox } from './components/inbox/Inbox';
import { FocusedItem } from './components/inbox/FocusedItem';
import { useCallback, useEffect, useState } from 'react';

import { useAuth } from './auth/AuthContext';
import { servers, spaceById } from './data/servers';
import { useTheme } from './hooks/useTheme';
import { useStore } from './state/store';
import { activeConversation, activeSpaceId, canViewSpace, visibleSpaces } from './state/selectors';
import type { Member } from './types/domain';
import { AuthGate } from './components/auth/AuthGate';
import { Onboarding } from './components/auth/Onboarding';
import { entryIntentFromUrl, navigate, readEntryIntent, saveEntryIntent } from './auth/navigation';
import { ChatSpace } from './components/chat/ChatSpace';
import { ConversationHeader, DirectSidebar } from './components/direct/DirectSidebar';
import { ConversationSpace } from './components/direct/ConversationSpace';
import { NewConversationModal } from './components/direct/NewConversationModal';
import { InventoryModal } from './components/cosmetics/InventoryModal';
import { ChapterSpace } from './components/events/ChapterSpace';
import { EventSpace } from './components/events/EventSpace';
import { DoorModal } from './components/passport/DoorModal';
import { ProjectSpace } from './components/events/ProjectSpace';
import { AskQuestionModal } from './components/forum/AskQuestionModal';
import { ForumSpace } from './components/forum/ForumSpace';
import { KnowledgeSpace } from './components/forum/KnowledgeSpace';
import { LiveSpace } from './components/live/LiveSpace';
import { ContextMenuProvider } from './components/menu/ContextMenu';
import { ProfileModal } from './components/profile/ProfileModal';
import { LinkRepositoryModal } from './components/repo/LinkRepositoryModal';
import { RepositorySpace } from './components/repo/RepositorySpace';
import {
  BoundariesModal,
  ShortcutsModal,
  SpacePermissionsModal,
} from './components/settings/Dialogs';
import { EventEditor } from './components/events/EventEditor';
import { ServerSettingsModal } from './components/settings/ServerSettingsModal';
import { SpaceEditor } from './components/settings/SpaceEditor';
import { AddServerModal } from './components/shell/AddServerModal';
import { CommandSearch } from './components/shell/CommandSearch';
import { RightPanel } from './components/shell/RightPanel';
import { ServerRail } from './components/shell/ServerRail';
import { SpaceHeader } from './components/shell/SpaceHeader';
import { SpaceSidebar } from './components/shell/SpaceSidebar';
import { Toasts } from './components/shell/Toasts';
import { Button, EmptyState } from './components/ui/primitives';
import { PlatformAdminSpace } from './components/admin/PlatformAdminSpace';
import { PinnedMessagesModal } from './components/chat/PinnedMessagesModal';
import { TeamHome } from './components/home/TeamHome';
import { CommunityHome } from './components/home/CommunityHome';
import { UpdatesSpace } from './components/home/UpdatesSpace';
import { CustomSpace } from './components/custom/CustomSpace';
import { isOrbitServer } from './data/orbitIdentity';
import './components/shell/shell.css';

export default function Workspace() {
  const { session } = useAuth();
  const { state, reload } = useStore();

  if (!session && window.location.pathname !== '/demo') return <AuthGate />;
  if (!state.communityHydrated) {
    return (
      <AuthGate
        statusMessage={state.communityError ? undefined : 'Loading your community…'}
        loadError={state.communityError}
        onRetry={reload}
      />
    );
  }

  return (
    <ContextMenuProvider>
      <WorkspaceEntry />
    </ContextMenuProvider>
  );
}

function WorkspaceEntry() {
  const intent = entryIntentFromUrl(window.location.href) ?? readEntryIntent();
  const { state, dispatch } = useStore();
  const [onboarding, setOnboarding] = useState(
    () => state.currentMemberId !== 'demo-viewer' && (!servers.some((server) => !isOrbitServer(server.id)) || Boolean(intent)),
  );
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (window.location.pathname === '/demo' || params.has('space') || params.has('conversation')) return;
    const requested = params.get('github_server') ?? params.get('server');
    if (!requested || !servers.some((server) => server.id === requested)) return;
    dispatch({ type: 'select-server', serverId: requested });
    if (params.get('github') === 'connected') {
      dispatch({ type: 'set-overlay', overlay: { kind: 'server-settings', tab: 'integrations' } });
      dispatch({ type: 'push-toast', toast: { title: 'GitHub connected to your community', tone: 'success' } });
    }
  }, [dispatch]);
  if (onboarding) {
    return (
      <Onboarding
        initialIntent={intent}
        onDone={(serverId) => {
          saveEntryIntent(null);
          navigate(serverId ? `/app?server=${encodeURIComponent(serverId)}` : '/app', true);
          setOnboarding(false);
        }}
      />
    );
  }
  return <Shell />;
}

function Shell() {
  const { state, dispatch } = useStore();
  useTheme();

  const spaceId = activeSpaceId(state);
  const selected = spaceById(spaceId);
  // Losing a role, or a space being made private, should land the member
  // somewhere they can actually read rather than on an empty panel.
  const space = selected && canViewSpace(state, selected) ? selected : undefined;
  const fallback = visibleSpaces(state, state.activeServerId)[0];

  useEffect(() => {
    if (state.scope !== 'server') return;
    if (space || !fallback) return;
    dispatch({ type: 'select-space', spaceId: fallback.id });
  }, [space, fallback, state.scope, dispatch]);

  const onMention = useCallback(
    (member: Member) => dispatch({ type: 'append-draft', spaceId, value: `@${member.handle} ` }),
    [dispatch, spaceId],
  );

  // Global shortcuts. Everything here has a visible control as well; these are
  // the fast path, never the only path.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const meta = event.metaKey || event.ctrlKey;
      if (meta && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        dispatch({ type: 'set-overlay', overlay: { kind: 'search' } });
      } else if (meta && event.key === '\\') {
        event.preventDefault();
        dispatch({ type: 'toggle-panel' });
      } else if (meta && event.key === '/') {
        event.preventDefault();
        dispatch({ type: 'set-overlay', overlay: { kind: 'shortcuts' } });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dispatch]);

  const closeOverlay = useCallback(
    () => dispatch({ type: 'set-overlay', overlay: null }),
    [dispatch],
  );

  const conversation = activeConversation(state);
  const direct = state.scope === 'direct';

  // Reachable two ways: a fresh account that has not been invited anywhere, and
  // an owner who has just closed their last server. Neither has a server to
  // render a sidebar for, and `serverById` has nothing to fall back to.
  const homeless = !direct && servers.length === 0;

  return (
    <div className="shell" data-mobile-nav={state.mobileNavigationOpen || undefined}>
      <ServerRail />
      {direct ? <DirectSidebar /> : homeless ? null : <SpaceSidebar />}
      {!homeless && (
        <button type="button" className="shell__navbackdrop" aria-label="Close navigation" onClick={() => dispatch({ type: 'close-mobile-navigation' })} />
      )}

      <main className="shell__main" id="main">
        {homeless ? (
          <EmptyState
            title="No communities yet"
            body="Create one of your own, or open an invite somebody has sent you. Your profile, and any stamps in your passport, come with you either way."
            action={
              <Button
                variant="primary"
                onClick={() => dispatch({ type: 'set-overlay', overlay: { kind: 'add-server' } })}
              >
                Add a server
              </Button>
            }
          />
        ) : direct ? (
          conversation ? (
            <>
              <ConversationHeader conversation={conversation} />
              <div className="shell__body">
                <div className="shell__content">
                  <ConversationSpace conversation={conversation} />
                </div>
              </div>
            </>
          ) : (
            <EmptyState
              title="No conversation open"
              body="Start one from the button in the sidebar, or from anybody in a member list. You can message anyone you share a server with."
            />
          )
        ) : space ? (
          <>
            <SpaceHeader space={space} />
            <div className="shell__body">
              <div className="shell__content">
                <SpaceBody spaceId={space.id} />
              </div>
              {state.rightPanelOpen && !['admin', 'home', 'updates'].includes(space.type) && <RightPanel space={space} onMention={onMention} />}
            </div>
          </>
        ) : (
          <EmptyState
            title="Nothing selected"
            body="Pick a space from the sidebar to get started."
          />
        )}
      </main>

      <FocusedItem />
      {state.overlay?.kind === 'attachment-storage' && <AttachmentStorage onClose={closeOverlay} />}
      {state.overlay?.kind === 'space-library' && <SpaceLibrary onClose={closeOverlay} initialMode={state.overlay.initialMode} />}
      {state.overlay?.kind === 'collections' && <Collections onClose={closeOverlay} />}
      {state.overlay?.kind === 'inbox' && <Inbox onClose={closeOverlay} />}
      {state.overlay?.kind === 'profile' && (
        <ProfileModal memberId={state.overlay.memberId} onClose={closeOverlay} />
      )}
      {state.overlay?.kind === 'server-settings' && (
        <ServerSettingsModal tab={state.overlay.tab} onClose={closeOverlay} />
      )}
      {state.overlay?.kind === 'inventory' && <InventoryModal onClose={closeOverlay} />}
      {state.overlay?.kind === 'boundaries' && <BoundariesModal onClose={closeOverlay} />}
      {state.overlay?.kind === 'shortcuts' && <ShortcutsModal onClose={closeOverlay} />}
      {state.overlay?.kind === 'search' && <CommandSearch onClose={closeOverlay} />}
      {state.overlay?.kind === 'pinned-messages' && (
        <PinnedMessagesModal spaceId={state.overlay.spaceId} onClose={closeOverlay} />
      )}
      {state.overlay?.kind === 'space-permissions' && (
        <SpacePermissionsModal spaceId={state.overlay.spaceId} onClose={closeOverlay} />
      )}
      {state.overlay?.kind === 'add-server' && <AddServerModal onClose={closeOverlay} />}
      {state.overlay?.kind === 'space-editor' && (
        <SpaceEditor
          spaceId={state.overlay.spaceId}
          categoryId={state.overlay.categoryId}
          onClose={closeOverlay}
        />
      )}
      {state.overlay?.kind === 'ask-question' && (
        <AskQuestionModal spaceId={state.overlay.spaceId} onClose={closeOverlay} />
      )}
      {state.overlay?.kind === 'event-editor' && (
        <EventEditor eventId={state.overlay.eventId} onClose={closeOverlay} />
      )}
      {state.overlay?.kind === 'event-door' && (
        <DoorModal eventId={state.overlay.eventId} onClose={closeOverlay} />
      )}
      {state.overlay?.kind === 'link-repository' && (
        <LinkRepositoryModal spaceId={state.overlay.spaceId} onClose={closeOverlay} />
      )}
      {state.overlay?.kind === 'new-conversation' && (
        <NewConversationModal onClose={closeOverlay} />
      )}

      <Toasts />
    </div>
  );
}

/**
 * Space types get genuinely different interfaces rather than a different
 * heading over the same list. This switch is the whole routing layer.
 */
function SpaceBody({ spaceId }: { spaceId: string }) {
  const space = spaceById(spaceId);
  if (!space) return null;

  switch (space.type) {
    case 'home':
      return space.audience === 'team' ? <TeamHome space={space} /> : <CommunityHome space={space} />;
    case 'updates':
      return <UpdatesSpace space={space} />;
    case 'chat':
      return <ChatSpace space={space} />;
    case 'forum':
      return <ForumSpace space={space} />;
    case 'knowledge':
      return <KnowledgeSpace />;
    case 'repository':
      return <RepositorySpace space={space} />;
    case 'project':
      return <ProjectSpace space={space} />;
    case 'event':
      return <EventSpace space={space} />;
    case 'chapter':
      return <ChapterSpace space={space} />;
    case 'admin':
      return <PlatformAdminSpace space={space} />;
    case 'audio':
    case 'video':
      return <LiveSpace space={space} />;
    case 'custom':
      return <CustomSpace key={space.id} space={space} />;
  }
}
