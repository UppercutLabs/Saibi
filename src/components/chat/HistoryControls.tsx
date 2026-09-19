export function HistoryControls({ loading, olderLoading, error, hasMore, loadOlder, retry }: {
  loading: boolean; olderLoading: boolean; error: string; hasMore: boolean;
  loadOlder: () => Promise<void>; retry: () => void;
}) {
  return <div className="chat__history-controls" aria-live="polite">
    {loading ? <span role="status">Loading messages…</span> : hasMore && <button type="button" disabled={olderLoading} onClick={() => void loadOlder()}>{olderLoading ? 'Loading earlier messages…' : 'Load earlier messages'}</button>}
    {error && <p role="alert">{error} <button type="button" onClick={hasMore ? () => void loadOlder() : retry}>Try again</button></p>}
  </div>;
}
