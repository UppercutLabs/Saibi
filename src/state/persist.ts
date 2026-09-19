/**
 * Action persistence.
 *
 * Most of the interface already dispatched the right action; what it lacked was
 * anywhere for that action to go. Rather than thread a write through seventeen
 * call sites — every one of which would then need its own error handling — the
 * store passes each action through here on its way to the reducer.
 *
 * Two rules keep this honest:
 *
 *   - The reducer still runs first and unconditionally, so the interface stays
 *     immediate. This is the optimistic half.
 *   - A write that fails reports it, and anything the client cannot recover
 *     from asks for a reload rather than pretending it landed.
 *
 * Actions not listed here are pure UI state and have nothing to persist.
 */

import {
  acquireCosmetic,
  createCosmetic,
  joinRoom,
  leaveRoom,
  setEquipped,
  setEventStatus,
  setParticipantState,
  setRoomState,
  setRsvp,
} from '../adapters/community-objects';
import { setShowcase, updateStamp } from '../adapters/passport';
import { toggleReaction } from '../adapters/presence';
import type { Action, AppState } from './appState';
import { SHOWCASE_LIMIT, type ID } from '../types/domain';

export interface PersistContext {
  /** state as it was *before* the reducer ran, which is what a toggle needs */
  before: AppState;
  serverIdForSpace: (spaceId: ID) => ID | undefined;
  onError: (title: string, error: unknown) => void;
  reload: () => void;
  rollback: () => void;
}

export function persistAction(action: Action, ctx: PersistContext): void {
  if(ctx.before.currentMemberId==='demo-viewer')return;
  const fail = (title: string) => (error: unknown) => {
    ctx.rollback();
    ctx.onError(title, error);
    // Replace optimistic values with current authoritative state on rejection.
    // A reload preserves drafts and UI selection in the store's hydration path.
    ctx.reload();
  };

  switch (action.type) {
    case 'toggle-reaction': {
      const message = ctx.before.messages.find((m) => m.id === action.messageId);
      if (!message) return;
      // A reaction in a private conversation has no server; the column is null
      // there and membership is what the policy checks instead.
      const serverId = message.spaceId ? ctx.serverIdForSpace(message.spaceId) : null;
      if (message.spaceId && !serverId) return;
      // Orbit messages are fixtures — reactions stay local.
      if (serverId === 'srv-orbit' || message.id.startsWith('msg-orbit-')) return;

      // Whether this is an add or a remove is decided from the pre-reducer
      // state, so the write always matches what the click meant.
      const existing = message.reactions.find(
        (r) => r.emoji === action.emoji && r.customEmojiId === action.customEmojiId,
      );
      const on = !existing?.memberIds.includes(ctx.before.currentMemberId);
      const storedEmoji = action.customEmojiId ? `saibi:${action.customEmojiId}` : action.emoji;

      void toggleReaction({
        messageId: action.messageId,
        serverId: serverId ?? null,
        memberId: ctx.before.currentMemberId,
        emoji: storedEmoji,
        on,
      }).catch(fail('Reaction did not save'));
      return;
    }

    case 'set-rsvp': {
      // Capacity is decided server-side, so the answer may be a waitlist place
      // rather than the seat that was asked for.
      void setRsvp(action.eventId, action.state)
        .then((settled) => {
          if (settled !== action.state) ctx.reload();
        })
        .catch(fail('RSVP did not save'));
      return;
    }

    case 'set-event-status':
      void setEventStatus(
        action.eventId,
        action.status,
        action.status === 'approved' ? ctx.before.currentMemberId : null,
      ).catch(fail('Could not change the event status'));
      return;

    case 'set-room-state':
      void setRoomState(action.spaceId, action.state, action.byMemberId).catch(
        fail('Could not change the room'),
      );
      return;

    case 'join-room':
      void joinRoom(action.spaceId, ctx.before.currentMemberId).catch(fail('Could not join'));
      return;

    case 'leave-room': {
      const spaceId = ctx.before.joinedRoomSpaceId;
      if (!spaceId) return;
      void leaveRoom(spaceId, ctx.before.currentMemberId).catch(fail('Could not leave the room'));
      return;
    }

    case 'toggle-self-mute':
    case 'toggle-self-video': {
      const spaceId = ctx.before.joinedRoomSpaceId;
      if (!spaceId) return;
      const me = ctx.before.rooms[spaceId]?.participants.find(
        (p) => p.memberId === ctx.before.currentMemberId,
      );
      if (!me) return;
      void setParticipantState(
        spaceId,
        ctx.before.currentMemberId,
        action.type === 'toggle-self-mute' ? { muted: !me.muted } : { video_on: !me.videoOn },
      ).catch(fail('Could not update the room'));
      return;
    }

    case 'equip-cosmetic':
      void setEquipped(ctx.before.currentMemberId, {
        [action.kind === 'frame' ? 'equipped_frame_id' : 'equipped_banner_id']: action.cosmeticId,
      }).catch(fail('Could not equip that'));
      return;

    case 'toggle-badge': {
      const current = ctx.before.equipped.badgeIds;
      const next = current.includes(action.cosmeticId)
        ? current.filter((id) => id !== action.cosmeticId)
        : [...current, action.cosmeticId];
      void setEquipped(ctx.before.currentMemberId, { equipped_badge_ids: next }).catch(
        fail('Could not update your badges'),
      );
      return;
    }

    // Awarding a stamp is deliberately absent here: it goes through
    // `check_in_attendee`, which returns the stamp it awarded, so the door
    // dispatches only after the write it depends on has landed.
    case 'toggle-showcase-stamp': {
      const current = ctx.before.showcase;
      const on = current.includes(action.stampId);
      if (!on && current.length >= SHOWCASE_LIMIT) return;
      const next = on
        ? current.filter((id) => id !== action.stampId)
        : [...current, action.stampId];
      void setShowcase(ctx.before.currentMemberId, next).catch(
        fail('Could not update your showcase'),
      );
      return;
    }

    case 'upsert-stamp':
      void updateStamp(action.stamp.id, {
        name: action.stamp.name,
        place: action.stamp.place,
        glyph: action.stamp.glyph,
        shape: action.stamp.shape,
        mark: action.stamp.mark,
        ink: action.stamp.ink,
        inkSoft: action.stamp.inkSoft,
      }).catch(fail('Could not save the stamp'));
      return;

    case 'acquire-cosmetic':
      void acquireCosmetic(ctx.before.currentMemberId, action.cosmeticId).catch(
        fail('Could not add that to your inventory'),
      );
      return;

    case 'create-cosmetic': {
      const cosmetic = action.cosmetic;
      if (!cosmetic.serverId) return;
      void createCosmetic({
        serverId: cosmetic.serverId,
        kind: cosmetic.kind,
        name: cosmetic.name,
        template: cosmetic.style.template,
        colors: [...cosmetic.style.colors],
        accent: cosmetic.style.accent ?? 'none',
        glyph: cosmetic.glyph,
        createdBy: ctx.before.currentMemberId,
      })
        .then(() => ctx.reload())
        .catch(fail('Could not save the cosmetic'));
      return;
    }

    default:
      // Everything else is UI state: selections, drafts, overlays, toasts.
      return;
  }
}
