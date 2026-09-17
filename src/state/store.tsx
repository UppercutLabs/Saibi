import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
} from 'react';

import {
  loadCommunity,
  subscribeCommunityStructure,
  subscribeMessages,
} from '../adapters/community';
import { loadDirect, markConversationRead, subscribeConversations } from '../adapters/direct';
import { markRead, subscribePresence } from '../adapters/presence';
import { useAuth } from '../auth/AuthContext';
import { replaceCosmetics } from '../data/cosmetics';
import { replaceChapters, replaceEvents, replaceProjects } from '../data/events';
import { replaceStamps } from '../data/passport';
import { mergeMembers, replaceMembers } from '../data/members';
import { replaceRepositories } from '../data/repositories';
import { replaceMemberships, replaceRoles } from '../data/roles';
import { replaceServersAndSpaces } from '../data/servers';
import { replaceSupport } from '../data/support';
import { replaceThemes } from '../data/themes';
import { registerMentionHandle } from '../lib/richText';
import { spaceById } from '../data/servers';
import { initialState, reducer, type Action, type AppState } from './appState';
import { persistAction } from './persist';

interface StoreValue {
  state: AppState;
  dispatch: Dispatch<Action>;
  /**
   * Reconciles community data in the background after the first hydrate.
   * Multi-table writes still get an authoritative refetch without replacing
   * the workspace with its loading screen.
   */
  reload: () => void;
  /** re-reads private conversations only, which no server reload touches */
  reloadDirect: () => void;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [state, rawDispatch] = useReducer(reducer, { ...initialState, communityHydrated: false });
  const [nonce, setNonce] = useState(0);
  const [directNonce, setDirectNonce] = useState(0);
  const reload = useCallback(() => setNonce((value) => value + 1), []);
  const reloadDirect = useCallback(() => setDirectNonce((value) => value + 1), []);

  // `state` is captured in a ref so the persist layer can read the pre-action
  // snapshot without `dispatch` changing identity on every render — a changing
  // dispatch would re-run every effect and re-render every memoised child. The
  // ref is written after commit, which is safe because every dispatch comes
  // from an event handler or an effect, both of which run later.
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const dispatch = useCallback<Dispatch<Action>>((action) => {
    rawDispatch(action);
    persistAction(action, {
      before: stateRef.current,
      serverIdForSpace: (spaceId) => spaceById(spaceId)?.serverId,
      onError: (title, error) =>
        rawDispatch({
          type: 'push-toast',
          toast: {
            title,
            detail: error instanceof Error ? error.message : undefined,
            tone: 'warning',
          },
        }),
      reload: () => setNonce((value) => value + 1),
    });
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    // Only the first request owns the full-screen loading gate. Later reloads
    // are background reconciliations: the current community stays usable while
    // fresh data is fetched, just as a realtime client should behave.
    const isInitialHydrate = !stateRef.current.communityHydrated;
    if (isInitialHydrate) dispatch({ type: 'begin-hydrate' });

    void loadCommunity(user)
      .then((snapshot) => {
        if (cancelled) return;
        // The module-level fixtures are the lookup tables the components read
        // by id. Replacing their contents (rather than the arrays) keeps every
        // existing import valid while the data underneath becomes live.
        replaceMembers(snapshot.members, snapshot.currentMemberId);
        replaceServersAndSpaces(snapshot.servers, snapshot.spaces);
        replaceRoles(snapshot.roles);
        replaceMemberships(snapshot.memberships);
        replaceChapters(snapshot.chapters);
        replaceEvents(snapshot.events);
        replaceProjects(snapshot.projects);
        replaceStamps(snapshot.stamps ?? []);
        replaceRepositories(snapshot.repositories);
        replaceCosmetics(snapshot.cosmetics);
        replaceThemes(snapshot.themes);
        replaceSupport(snapshot.questions, snapshot.articles ?? []);
        // Agent handles are not member handles, so the message renderer is told
        // about them or "@hermes" would paint as plain text after the agent has
        // already answered to it.
        for (const agent of Object.values(snapshot.agents ?? {})) {
          registerMentionHandle(agent.handle, agent.name);
        }
        dispatch({ type: 'hydrate-community', snapshot });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const detail = error instanceof Error ? error.message : 'Could not load your community.';
        if (isInitialHydrate) {
          dispatch({ type: 'hydrate-failed', error: detail });
          return;
        }
        dispatch({
          type: 'push-toast',
          toast: {
            title: 'Community changes could not be synced',
            detail,
            tone: 'warning',
          },
        });
      });

    const unsubscribe = subscribeMessages((message) => {
      dispatch({ type: 'send-message', message });
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [user, nonce, dispatch]);

  // Server structure changes are low-volume control-plane events. Realtime
  // tells every open client that something changed, then one debounced
  // background hydrate reconciles the related rows without blanking the UI.
  useEffect(() => {
    if (!user || !state.communityHydrated) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeCommunityStructure(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(reload, 120);
    });

    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [user, state.communityHydrated, reload]);

  // Private conversations load on their own track. They belong to no server, so
  // nothing about them changes when the member switches server, joins one or
  // leaves one — and a failed community hydrate should not take the inbox down
  // with it.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    void loadDirect(user.id)
      .then((snapshot) => {
        if (cancelled) return;
        // Somebody you share no server with can still be in a conversation with
        // you, so their profile is merged in rather than assumed present.
        mergeMembers(snapshot.participants);
        dispatch({ type: 'hydrate-direct', snapshot });
      })
      .catch((error: unknown) => {
        // Between shipping this client and applying the migration behind it,
        // the tables are simply not there yet. An empty inbox is the honest
        // answer; anything else is a real failure and worth saying out loud.
        const code = (error as { code?: string } | null)?.code;
        if (cancelled) return;
        if (code === 'PGRST205' || code === '42P01' || code === '42703') return;
        dispatch({
          type: 'push-toast',
          toast: {
            title: 'Could not load your conversations',
            detail: error instanceof Error ? error.message : undefined,
            tone: 'warning',
          },
        });
      });

    // Somebody opening a conversation with you is a row you did not write, so
    // the list has to be told rather than inferred.
    const unsubscribe = subscribeConversations(user.id, reloadDirect);

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [user, directNonce, dispatch, reloadDirect]);

  // Presence is per server and ephemeral, so it rides a Realtime channel rather
  // than a table: no row to clean up when a tab closes.
  const activeServerId = state.activeServerId;
  useEffect(() => {
    if (!user || !state.communityHydrated || !activeServerId) return;
    return subscribePresence(activeServerId, user.id, (presence) => {
      dispatch({ type: 'set-presence', presence });
    });
  }, [user, activeServerId, state.communityHydrated, dispatch]);

  // Opening a space is what marks it read. Doing it here rather than in the
  // sidebar means it happens however the space was reached — click, ⌘K, or a
  // deep link.
  const spaceId = state.activeSpaceIdByServer[activeServerId];
  useEffect(() => {
    if (!user || !state.communityHydrated || !spaceId) return;
    const at = new Date();
    dispatch({ type: 'mark-read', spaceId, at: at.toISOString() });
    void markRead(user.id, spaceId, at).catch(() => {
      // A failed read receipt is not worth interrupting anybody over; the badge
      // simply comes back on the next load.
    });
  }, [user, spaceId, state.communityHydrated, dispatch]);

  // The same rule for conversations: opening one is what marks it read.
  const conversationId = state.scope === 'direct' ? state.activeConversationId : null;
  useEffect(() => {
    if (!user || !conversationId) return;
    const at = new Date();
    dispatch({ type: 'mark-conversation-read', conversationId, at: at.toISOString() });
    void markConversationRead(conversationId, user.id, at).catch(() => {
      // Same as a space: a lost read receipt costs one stale badge, not a
      // message, so it is not worth interrupting anybody over.
    });
  }, [user, conversationId, state.messages.length, dispatch]);

  const value = useMemo(
    () => ({ state, dispatch, reload, reloadDirect }),
    [state, dispatch, reload, reloadDirect],
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error('useStore must be used inside StoreProvider');
  return value;
}
