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

import { loadCommunity, subscribeMessages } from '../adapters/community';
import { markRead, subscribePresence } from '../adapters/presence';
import { useAuth } from '../auth/AuthContext';
import { replaceCosmetics } from '../data/cosmetics';
import { replaceChapters, replaceEvents, replaceProjects } from '../data/events';
import { replaceMembers } from '../data/members';
import { replaceRepositories } from '../data/repositories';
import { replaceMemberships, replaceRoles } from '../data/roles';
import { replaceServersAndSpaces } from '../data/servers';
import { replaceSupport } from '../data/support';
import { replaceThemes } from '../data/themes';
import { spaceById } from '../data/servers';
import { initialState, reducer, type Action, type AppState } from './appState';
import { persistAction } from './persist';

interface StoreValue {
  state: AppState;
  dispatch: Dispatch<Action>;
  /**
   * Re-runs the hydrate. Creating or joining a server writes across five tables
   * at once, so refetching is more honest than trying to patch the snapshot the
   * client already holds.
   */
  reload: () => void;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [state, rawDispatch] = useReducer(reducer, { ...initialState, communityHydrated: false });
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((value) => value + 1), []);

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
    dispatch({ type: 'begin-hydrate' });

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
        replaceRepositories(snapshot.repositories);
        replaceCosmetics(snapshot.cosmetics);
        replaceThemes(snapshot.themes);
        replaceSupport(snapshot.questions, snapshot.articles ?? []);
        dispatch({ type: 'hydrate-community', snapshot });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const detail = error instanceof Error ? error.message : 'Could not load your community.';
        dispatch({ type: 'hydrate-failed', error: detail });
      });

    const unsubscribe = subscribeMessages((message) => {
      dispatch({ type: 'send-message', message });
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [user, nonce, dispatch]);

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

  const value = useMemo(() => ({ state, dispatch, reload }), [state, dispatch, reload]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error('useStore must be used inside StoreProvider');
  return value;
}
