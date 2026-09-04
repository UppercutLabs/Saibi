import { Button } from '../ui/primitives';
import type { OverrideDraft } from './useOverrideDraft';
import './settings.css';

/**
 * The unsaved-changes bar. Sticks to the bottom of whichever editor is open so
 * a pending change cannot scroll out of sight and be forgotten.
 */
export function PendingBar({ draft, noun = 'space' }: { draft: OverrideDraft; noun?: string }) {
  if (draft.pending === 0) return null;

  return (
    <div className="pendingbar" role="status">
      <span className="pendingbar__count">
        {draft.pending} {draft.pending === 1 ? noun : `${noun}s`} changed, not saved yet
      </span>
      <Button variant="ghost" size="sm" disabled={draft.saving} onClick={draft.discard}>
        Discard
      </Button>
      <Button variant="primary" size="sm" loading={draft.saving} onClick={draft.save}>
        Save changes
      </Button>
    </div>
  );
}
