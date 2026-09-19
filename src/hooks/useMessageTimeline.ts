import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  refreshMessageHistory,
  loadMessagePage,
  type MessageCursor,
  type MessageDestination,
} from '../adapters/message-history';
import { markRead } from '../adapters/presence';
import { markConversationRead } from '../adapters/direct';
import { useStore } from '../state/store';

/** One destination at a time; cursor pages never share loading state or receipts. */
export function useMessageTimeline(destination: MessageDestination) {
  const { state, dispatch } = useStore();
  const homeId = destination.spaceId ?? destination.conversationId!;
  const isConversation = Boolean(destination.conversationId);
  const live =
    /^[0-9a-f-]{36}$/i.test(homeId) &&
    Boolean(import.meta.env.VITE_SUPABASE_URL);
  const scrollRef = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ top: number; height: number } | null>(null);
  const atBottom = useRef(true);
  const initiallyScrolled = useRef('');
  const generation = useRef(0);
  const cursor = useRef<MessageCursor | undefined>(undefined);
  const [loading, setLoading] = useState(live);
  const [olderLoading, setOlderLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [away, setAway] = useState(false);
  const [retry, setRetry] = useState(0);
  const lastRead = useRef('');
  const [entryRead, setEntryRead] = useState({
    homeId,
    at: isConversation
      ? (state.conversations.find((c) => c.id === homeId)?.lastReadAt ?? '')
      : (state.reads[homeId] ?? ''),
  });
  if (entryRead.homeId !== homeId)
    setEntryRead({
      homeId,
      at: isConversation
        ? (state.conversations.find((c) => c.id === homeId)?.lastReadAt ?? '')
        : (state.reads[homeId] ?? ''),
    });
  const loadedHome = useRef('');
  const currentMessages = useRef(state.messages);
  useLayoutEffect(() => {
    currentMessages.current = state.messages;
  }, [state.messages]);
  const messages = useMemo(
    () =>
      state.messages
        .filter((m) => (m.spaceId ?? m.conversationId) === homeId)
        .sort(
          (a, b) =>
            a.sentAt.localeCompare(b.sentAt) || a.id.localeCompare(b.id),
        ),
    [state.messages, homeId],
  );

  useEffect(() => {
    const current = ++generation.current;
    const refreshing = loadedHome.current === homeId;
    const baseline = currentMessages.current.filter(
      (m) => (m.spaceId ?? m.conversationId) === homeId,
    );
    if (!refreshing) {
      cursor.current = undefined;
      anchor.current = null;
      setHasMore(false);
    }
    setError('');
    setOlderLoading(false);
    if (!live) {
      setLoading(false);
      return;
    }
    if (!refreshing) setLoading(true);
    const target = isConversation
      ? { conversationId: homeId }
      : { spaceId: homeId };
    void (
      refreshing
        ? refreshMessageHistory(
            target,
            baseline.map((m) => m.id),
          )
        : loadMessagePage(target)
    )
      .then((page) => {
        if (generation.current !== current) return;
        const el = scrollRef.current;
        if (refreshing && el && !atBottom.current)
          anchor.current = { top: el.scrollTop, height: el.scrollHeight };
        dispatch({
          type: 'refresh-message-page',
          homeId,
          baseline,
          messages: page.messages,
        });
        if (!refreshing) {
          cursor.current = page.cursor;
          setHasMore(page.hasMore);
        }
        loadedHome.current = homeId;
      })
      .catch((e: unknown) => {
        if (generation.current === current)
          setError(e instanceof Error ? e.message : 'Could not load messages.');
      })
      .finally(() => {
        if (generation.current === current) setLoading(false);
      });
    return () => {
      generation.current++;
    };
  }, [homeId, isConversation, live, retry, state.dataRevision, dispatch]);

  const loadOlder = async () => {
    if (loading || olderLoading || !hasMore || !cursor.current) return;
    const current = generation.current;
    setOlderLoading(true);
    setError('');
    try {
      const page = await loadMessagePage(
        isConversation ? { conversationId: homeId } : { spaceId: homeId },
        cursor.current,
      );
      if (generation.current !== current) return;
      const el = scrollRef.current;
      if (el) anchor.current = { top: el.scrollTop, height: el.scrollHeight };
      dispatch({
        type: 'message-page',
        homeId,
        messages: page.messages,
        replace: false,
      });
      cursor.current = page.cursor;
      setHasMore(page.hasMore);
    } catch (e) {
      if (generation.current === current)
        setError(
          e instanceof Error ? e.message : 'Could not load earlier messages.',
        );
    } finally {
      if (generation.current === current) setOlderLoading(false);
    }
  };

  const newest = messages.at(-1);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || loading) return;
    if (anchor.current) {
      el.scrollTop =
        anchor.current.top + el.scrollHeight - anchor.current.height;
      anchor.current = null;
    } else if (initiallyScrolled.current !== homeId || atBottom.current) {
      el.scrollTop = el.scrollHeight;
      initiallyScrolled.current = homeId;
      atBottom.current = true;
      setAway(false);
    }
  }, [messages, homeId, loading]);

  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    setAway(!atBottom.current);
  }, []);
  const jumpToLatest = () => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    atBottom.current = true;
    setAway(false);
  };

  useEffect(() => {
    if (
      (live && loadedHome.current !== homeId) ||
      loading ||
      error ||
      away ||
      !newest ||
      document.visibilityState !== 'visible'
    )
      return;
    const key = `${homeId}:${newest.sentAt}`;
    if (lastRead.current === key) return;
    lastRead.current = key;
    const at = newest.sentAt;
    const save = !live
      ? Promise.resolve()
      : isConversation
        ? markConversationRead(homeId, state.currentMemberId, at)
        : markRead(state.currentMemberId, homeId, at);
    void save
      .then(() =>
        dispatch(
          isConversation
            ? {
                type: 'mark-conversation-read',
                conversationId: homeId,
                at: newest.sentAt,
              }
            : { type: 'mark-read', spaceId: homeId, at: newest.sentAt },
        ),
      )
      .catch(() => {
        if (lastRead.current === key) lastRead.current = '';
      });
  }, [
    homeId,
    isConversation,
    live,
    newest,
    away,
    loading,
    error,
    state.currentMemberId,
    dispatch,
  ]);

  const firstUnreadId = messages.find(
    (m) =>
      m.sentAt > entryRead.at && m.authorId !== state.currentMemberId,
  )?.id;
  return {
    messages,
    firstUnreadId,
    scrollRef,
    onScroll,
    loading,
    olderLoading,
    error,
    hasMore,
    away,
    loadOlder,
    retry: () => setRetry((v) => v + 1),
    jumpToLatest,
  };
}
