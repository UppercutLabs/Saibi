import { destinationFromUrl, destinationUrl, readNavigation, saveNavigation, readNavigationHistory, rememberSpace } from '../lib/destinations';
import { navigate, useLocation } from '../auth/navigation';
import { spaces as availableSpaces } from '../data/servers';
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
  loadDemoCommunity,
  subscribeCommunityStructure,
  subscribeMessages,
} from '../adapters/community';
import { loadDirect, subscribeConversations } from '../adapters/direct';
import { loadReactions, subscribePresence } from '../adapters/presence';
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

export function StoreProvider({ children, demo=false }: { children: ReactNode; demo?:boolean }) {
  const { user } = useAuth();
  const location = useLocation();
  const restoredNavigation = useRef(false);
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
    const before = stateRef.current;
    const d = action.type === 'open-destination' ? action.destination
      : action.type === 'select-space' ? { serverId: before.activeServerId, spaceId: action.spaceId }
      : action.type === 'select-server' ? { serverId: action.serverId, spaceId: before.activeSpaceIdByServer[action.serverId] }
      : action.type === 'select-conversation' ? { conversationId: action.conversationId } : null;
    if(d&&'spaceId' in d&&d.spaceId&&d.serverId){const space=spaceById(d.spaceId);if(space)rememberSpace(before.currentMemberId,d.serverId,d.spaceId,space.audience??'community');}
    if (d) { saveNavigation(before.currentMemberId,d); navigate(demo ? destinationUrl(d).replace('/app?','/demo?') : destinationUrl(d)); }
    persistAction(action, {
      before,
      rollback: () => rawDispatch({type: 'rollback-optimistic',before,optimistic:reducer(before,action)}),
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
  }, [demo]);

  useEffect(() => {
    if (!user && !demo) return;
    let cancelled = false;
    // Only the first request owns the full-screen loading gate. Later reloads
    // are background reconciliations: the current community stays usable while
    // fresh data is fetched, just as a realtime client should behave.
    const isInitialHydrate = !stateRef.current.communityHydrated;
    if (isInitialHydrate) dispatch({ type: 'begin-hydrate' });

    void (demo ? loadDemoCommunity() : loadCommunity(user!))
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
        if (!restoredNavigation.current) {
          const remembered = readNavigation(demo ? 'demo-viewer' : user!.id);
          if (remembered?.serverId && remembered.spaceId && snapshot.spaces.some((s) => s.serverId === remembered.serverId && s.id === remembered.spaceId)) {
            snapshot.activeServerId = remembered.serverId;
            snapshot.activeSpaceIdByServer[remembered.serverId] = remembered.spaceId;
          }
          const memory=readNavigationHistory(snapshot.currentMemberId);
          for(const [serverId,spaceId] of Object.entries(memory.byServer))if(snapshot.spaces.some(s=>s.id===spaceId&&s.serverId===serverId))snapshot.activeSpaceIdByServer[serverId]=spaceId;
          rawDispatch({type:'restore-audience-navigation',locations:Object.fromEntries(Object.entries(memory.byAudience).filter(([key,id])=>snapshot.spaces.some(s=>s.id===id&&key===`${s.serverId}:${s.audience??'community'}`)))});
          restoredNavigation.current = true;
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

    return () => { cancelled = true; };
  }, [user, demo, nonce, dispatch]);

  useEffect(() => {
    if (!user || demo) return;
    let cancelled = false;
    const unsubscribe = subscribeMessages({
      receive: (message, inserted) => {
        rawDispatch({ type: 'receive-message', message, inserted });
        if (message.conversationId && !stateRef.current.conversations.some((c) => c.id === message.conversationId)) reloadDirect();
      },
      remove: (messageId) => rawDispatch({ type: 'delete-message', messageId }),
      reactions: (messageId) => {
        const ids = messageId ? [messageId] : stateRef.current.messages.map((m) => m.id);
        void loadReactions(ids).then((reactions) => {
          if (!cancelled) for (const id of ids) rawDispatch({ type: 'set-reactions', messageId: id, reactions: reactions.get(id) ?? [] });
        }).catch(() => {});
      },
      reconnect: () => { reload(); reloadDirect(); },
    });
    return () => { cancelled = true; unsubscribe(); };
  }, [user, demo, reload, reloadDirect]);

  // Server structure changes are low-volume control-plane events. Realtime
  // tells every open client that something changed, then one debounced
  // background hydrate reconciles the related rows without blanking the UI.
  useEffect(() => {
    if (!user || demo || !state.communityHydrated) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeCommunityStructure(user.id, (accessChanged) => {
      if(accessChanged){if(timer)clearTimeout(timer);rawDispatch({type:'begin-access-sync'});reload();return;}
      if (timer) clearTimeout(timer);
      timer = setTimeout(reload, 120);
    });

    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [user, demo, state.communityHydrated, reload]);

  // Private conversations load on their own track. They belong to no server, so
  // nothing about them changes when the member switches server, joins one or
  // leaves one — and a failed community hydrate should not take the inbox down
  // with it.
  useEffect(() => {
    if (!user || demo) return;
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
  }, [user, demo, directNonce, dispatch, reloadDirect]);

  // Presence is per server and ephemeral, so it rides a Realtime channel rather
  // than a table: no row to clean up when a tab closes.
  const activeServerId = state.activeServerId;
  useEffect(() => {
    if (!user || demo || !state.communityHydrated || !activeServerId) return;
    return subscribePresence(activeServerId, user.id, (presence) => {
      dispatch({ type: 'set-presence', presence });
    });
  }, [user, demo, activeServerId, state.communityHydrated, dispatch]);

  useEffect(() => {
    if (!state.communityHydrated) return;
    const d = destinationFromUrl(location);
    if (!d) return;
    if (d.conversationId) {
      if (!state.directHydrated) return;
      if (state.conversations.some((c) => c.id === d.conversationId)) rawDispatch({ type: 'open-destination', destination: d });
    } else if (availableSpaces.some((s) => s.id === d.spaceId && s.serverId === d.serverId)) {
      rawDispatch({ type: 'open-destination', destination: d });
    } else {
      rawDispatch({ type: 'push-toast', toast: { title: 'That destination is not available', detail: 'It may have been removed, or your access has changed.', tone: 'info' } });
    }
  }, [location, state.communityHydrated, state.directHydrated]);

  // Refresh permission state and summaries after a suspended tab or reconnect.
  useEffect(() => {
    if (!user || demo) return;
    const refresh = () => { if (document.visibilityState === 'visible') { reload(); reloadDirect(); } };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    return () => { document.removeEventListener('visibilitychange', refresh); window.removeEventListener('online', refresh); };
  }, [user, demo, reload, reloadDirect]);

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
