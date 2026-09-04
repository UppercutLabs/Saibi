import type { Dispatch } from 'react';

import { openDirectConversation } from '../../adapters/direct';
import type { Action } from '../../state/appState';
import type { ID } from '../../types/domain';

/**
 * Start (or reopen) a direct conversation and switch to it.
 *
 * Shared by every entry point — the member menu, the profile card, the member
 * list — because the interesting part is not the click, it is that the same
 * pair of people always land back in the same thread.
 */
export async function startDirectConversation(
  memberId: ID,
  dispatch: Dispatch<Action>,
  reloadDirect: () => void,
): Promise<void> {
  try {
    const conversationId = await openDirectConversation(memberId);
    dispatch({ type: 'select-conversation', conversationId });
    reloadDirect();
  } catch (error) {
    dispatch({
      type: 'push-toast',
      toast: {
        title: 'Could not open that conversation',
        detail: error instanceof Error ? error.message : undefined,
        tone: 'warning',
      },
    });
  }
}
