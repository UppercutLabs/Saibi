import { createContext, useContext, useEffect, useMemo, useReducer, type Dispatch, type ReactNode } from 'react';

import { loadCommunity, subscribeMessages } from '../adapters/community';
import { useAuth } from '../auth/AuthContext';
import { replaceMembers } from '../data/members';
import { replaceMemberships, replaceRoles } from '../data/roles';
import { replaceServersAndSpaces } from '../data/servers';
import { initialState, reducer, type Action, type AppState } from './appState';

interface StoreValue {
  state: AppState;
  dispatch: Dispatch<Action>;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [state, dispatch] = useReducer(reducer, { ...initialState, communityHydrated: false });

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    dispatch({ type: 'begin-hydrate' });

    void loadCommunity(user)
      .then((snapshot) => {
        if (cancelled) return;
        replaceMembers(snapshot.members, snapshot.currentMemberId);
        replaceServersAndSpaces(snapshot.servers, snapshot.spaces);
        replaceRoles(snapshot.roles);
        replaceMemberships(snapshot.memberships);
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
  }, [user]);

  const value = useMemo(() => ({ state, dispatch }), [state]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error('useStore must be used inside StoreProvider');
  return value;
}
