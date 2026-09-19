import { useEffect, useMemo, useState } from 'react';
import {
  BookOpenTextIcon,
  CalendarBlankIcon,
  GitBranchIcon,
  HashIcon,
  LifebuoyIcon,
  UserIcon,
} from '@phosphor-icons/react';

import { searchAdapter, type SearchHit } from '../../adapters';
import { useStore } from '../../state/store';
import { visibleSpaces } from '../../state/selectors';
import { EmptyState, Modal, Skeleton } from '../ui/primitives';

const KIND_ICON = {
  message: HashIcon,
  space: HashIcon,
  member: UserIcon,
  question: LifebuoyIcon,
  article: BookOpenTextIcon,
  repository: GitBranchIcon,
  event: CalendarBlankIcon,
} as const;

/**
 * Search. The adapter is a substring match over the loaded fixtures, but the
 * interface treats it as a network call, so the loading and empty states are
 * the real ones rather than instant.
 */
export function CommandSearch({ onClose }: { onClose: () => void }) {
  const { state, dispatch } = useStore();
  const [term, setTerm] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const [error, setError] = useState('');
  const [retry,setRetry] = useState(0);
  const [filter,setFilter] = useState('all');

  const query = term.trim();
  // Computed outside the effect so the search runs against the visibility the
  // member has now, not whatever it was when the effect last closed over state.
  const serverId = state.activeServerId;
  const visibleSpaceIds = useMemo(
    () => new Set(visibleSpaces(state, serverId).map((space) => space.id)),
    [state, serverId],
  );

  const searching = query.length >= 2;
  // Results and the loading flag are only meaningful for the current query, so
  // they are derived here rather than cleared by a second state update.
  const visibleHits = searching ? hits.filter((h) => filter === 'all' || h.kind === filter) : [];
  const showLoading = searching && loading;

  useEffect(() => {
    if (query.length < 2) return;
    let cancelled = false;
    // The skeleton appears when the debounce fires rather than on every
    // keystroke, so fast typing does not flash a loading state per character.
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const results = await searchAdapter.query(query, serverId, visibleSpaceIds);
        if (!cancelled) { setHits(results); setActive(0); }
      } catch (e) { if (!cancelled) { setHits([]); setError(e instanceof Error ? e.message : 'Search is unavailable.'); } }
      finally { if (!cancelled) setLoading(false); }
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, serverId, visibleSpaceIds, retry]);

  const choose = (hit: SearchHit) => {
    if (hit.kind === 'member') {
      dispatch({ type: 'set-overlay', overlay: { kind: 'profile', memberId: hit.id } });
      return;
    }
    if (hit.targetSpaceId) dispatch({ type: 'open-destination', destination: { serverId, spaceId: hit.targetSpaceId, target: hit.kind === 'space' || hit.kind === 'repository' ? undefined : { kind: hit.kind, id: hit.id } } });
    onClose();
  };

  return (
    <Modal title="Search this server" onClose={onClose} width={620}>
      <input
        // eslint-disable-next-line jsx-a11y/no-autofocus -- the dialog exists to take this input
        autoFocus
        type="search"
        className="search__input"
        placeholder="Messages, code, questions, people, events…"
        aria-label="Search"
        value={term}
        onChange={(event) => setTerm(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setActive((i) => Math.min(i + 1, visibleHits.length - 1));
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (event.key === 'Enter' && visibleHits[active]) {
            event.preventDefault();
            choose(visibleHits[active]);
          }
        }}
      />

      <label className="search__filter">Show <select aria-label="Search result type" value={filter} onChange={(e) => { setFilter(e.target.value); setActive(0); }}><option value="all">Everything</option>{Object.keys(KIND_ICON).map((kind) => <option key={kind} value={kind}>{kind === 'message' ? 'Messages & code' : kind}</option>)}</select></label>
      {error && <p role="alert">{error} <button type="button" onClick={() => setRetry((v) => v+1)}>Try again</button></p>}
      <div className="search__results">
        {showLoading && <Skeleton lines={4} />}

        {!showLoading && !error && searching && visibleHits.length === 0 && (
          <EmptyState
            title="Nothing found"
            body={`No spaces, people, questions, repositories or events match "${term}" in this server.`}
          />
        )}

        {!showLoading &&
          visibleHits.map((hit, index) => {
            const Icon = KIND_ICON[hit.kind];
            return (
              <button
                key={`${hit.kind}-${hit.id}`}
                type="button"
                className="search__hit"
                data-active={index === active || undefined}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(hit)}
              >
                <span className="search__hitkind" aria-hidden="true">
                  <Icon size={15} />
                </span>
                <span className="search__hittext">
                  <span className="search__hittitle">{hit.title}</span>
                  <span className="search__hitsub">{hit.subtitle}</span>
                </span>
              </button>
            );
          })}

        {!searching && (
          <p className="panel__note" style={{ padding: 'var(--space-6) var(--space-4)' }}>
            Search messages and code across saved history, plus spaces, people, questions, knowledge and events you can access in this server.
          </p>
        )}
      </div>
    </Modal>
  );
}
