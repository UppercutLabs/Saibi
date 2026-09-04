import { useState } from 'react';

import { setSpaceOverrides } from '../../adapters/shell';
import { patchSpace } from '../../data/servers';
import { useStore } from '../../state/store';
import type { ID, PermissionOverride, Space } from '../../types/domain';

/**
 * Unsaved permission changes.
 *
 * Both permission editors used to write on every click and then re-hydrate the
 * whole community, so setting three switches meant three round trips and three
 * full refreshes — the interface visibly jolting under the pointer between
 * each one. Editing is a train of thought: it is held here until the person
 * doing it says they are finished, and then it lands in one write per space and
 * a single reload.
 */

/** Order-independent, so re-adding an override in a different order is not a change. */
const canonical = (overrides: PermissionOverride[]): string =>
  JSON.stringify(
    overrides.map((o) => `${o.permission}:${o.roleId ?? '@everyone'}:${o.effect}`).sort(),
  );

export interface OverrideDraft {
  /** what this space's overrides are right now, staged edits included */
  overridesFor: (space: Space) => PermissionOverride[];
  stage: (space: Space, next: PermissionOverride[]) => void;
  /** how many spaces have unsaved edits */
  pending: number;
  saving: boolean;
  discard: () => void;
  save: () => void;
}

export function useOverrideDraft(): OverrideDraft {
  const { dispatch, reload } = useStore();
  const [draft, setDraft] = useState<Record<ID, PermissionOverride[]>>({});
  const [saving, setSaving] = useState(false);

  const overridesFor = (space: Space) => draft[space.id] ?? space.permissionOverrides ?? [];

  const stage = (space: Space, next: PermissionOverride[]) => {
    setDraft((current) => {
      const rest = { ...current };
      // Clicking back to where it started is not a change, so it stops being
      // counted as one and Save stops offering to write it.
      if (canonical(next) === canonical(space.permissionOverrides ?? [])) {
        delete rest[space.id];
        return rest;
      }
      return { ...rest, [space.id]: next };
    });
  };

  const save = () => {
    const entries = Object.entries(draft);
    if (entries.length === 0) return;
    setSaving(true);

    void Promise.all(entries.map(([spaceId, next]) => setSpaceOverrides(spaceId, next)))
      .then(() => {
        for (const [spaceId, next] of entries) {
          patchSpace(spaceId, { permissionOverrides: next });
        }
        setDraft({});
        dispatch({ type: 'revise' });
        dispatch({
          type: 'push-toast',
          toast: {
            title:
              entries.length === 1
                ? 'Permissions saved'
                : `Permissions saved across ${entries.length} spaces`,
            tone: 'success',
          },
        });
        // One reload for the whole batch, once, at the end.
        reload();
      })
      .catch((error: unknown) => {
        // The draft is deliberately kept: a failed write should not also throw
        // away the decisions somebody just made.
        dispatch({
          type: 'push-toast',
          toast: {
            title: 'Could not save the permissions',
            detail: error instanceof Error ? error.message : undefined,
            tone: 'warning',
          },
        });
      })
      .finally(() => setSaving(false));
  };

  return {
    overridesFor,
    stage,
    pending: Object.keys(draft).length,
    saving,
    discard: () => setDraft({}),
    save,
  };
}
