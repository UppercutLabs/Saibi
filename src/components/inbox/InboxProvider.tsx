import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from 'react';
import { supabase } from '../../lib/supabase';
import { inboxAttention, type InboxAttention } from '../../adapters/inbox';
import { useStore } from '../../state/store';
const InboxContext = createContext({
  count: 0,
  attention: [] as InboxAttention[],
  revision: 0,
  refresh: () => {},
});
export function InboxProvider({ children }: { children: ReactNode }) {
  const { state } = useStore();
  const [attention, setAttention] = useState<InboxAttention[]>([]),
    [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((n) => n + 1), []);
  useEffect(() => {
    if (!/^[0-9a-f-]{36}$/i.test(state.currentMemberId)) return;
    let active = true;
    void inboxAttention()
      .then((value) => {
        if (active) setAttention(value);
      })
      .catch(() => {
        if (active) setAttention([]);
      });
    return () => {
      active = false;
    };
  }, [state.currentMemberId, state.dataRevision, revision]);
  useEffect(() => {
    if (!/^[0-9a-f-]{36}$/i.test(state.currentMemberId)) return;
    const channel = supabase
      .channel(`inbox:${state.currentMemberId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${state.currentMemberId}`,
        },
        refresh,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notification_preferences',
          filter: `user_id=eq.${state.currentMemberId}`,
        },
        refresh,
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [state.currentMemberId, refresh]);
  return (
    <InboxContext.Provider
      value={{
        count: attention.reduce(
          (sum, item) => sum + Number(item.unread_count),
          0,
        ),
        attention,
        revision,
        refresh,
      }}
    >
      {children}
    </InboxContext.Provider>
  );
}
export const useInbox = () => useContext(InboxContext);
