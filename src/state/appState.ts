import { reconcileRejected } from './reconcile';
import type { Destination, FocusTarget } from '../lib/destinations';
import { nextId } from '../adapters';
import type { CommunitySnapshot } from '../adapters/communityMap';
import type { DirectSnapshot } from '../adapters/direct';
import { cosmetics as cosmeticCatalogue } from '../data/cosmetics';
import { chapters as chapterFixtures, events as eventFixtures, projects as projectFixtures } from '../data/events';
import { passport as passportFixtures, stamps as stampFixtures } from '../data/passport';
import { repositories as repositoryFixtures } from '../data/repositories';
import { themes as themeFixtures } from '../data/themes';
import { CURRENT_MEMBER_ID, members } from '../data/members';
import { messages as messageFixtures } from '../data/messages';
import { memberships, reputationLedger } from '../data/roles';
import { servers, spaces as spaceFixtures } from '../data/servers';
import { knowledgeArticles, supportQuestions } from '../data/support';
import type {
  Chapter,
  CommunityEvent,
  Conversation,
  Cosmetic,
  ServerAgent,
  EventProposalStatus,
  ID,
  KnowledgeArticle,
  LiveRoom,
  Message,
  MessageReaction,
  PassportEntry,
  PresenceState,
  Project,
  Repository,
  ReputationEvent,
  RsvpState,
  ServerTheme,
  Space,
  Stamp,
  SupportAnswer,
  SupportQuestion,
  UnreadState,
} from '../types/domain';
import { SHOWCASE_LIMIT } from '../types/domain';
import type { Award } from './reputation';

/* ------------------------------------------------------------------ overlay */

export type Overlay =
  | { kind: 'attachment-storage' }
  | { kind: 'space-library'; initialMode?: 'browse' | 'review' }
  | { kind: 'collections' }
  | { kind: 'inbox' }
  | { kind: 'profile'; memberId: ID }
  | {
      kind: 'server-settings';
      tab: 'overview' | 'themes' | 'roles' | 'invites' | 'cosmetics' | 'agent' | 'integrations';
    }
  | { kind: 'inventory' }
  | { kind: 'boundaries' }
  | { kind: 'shortcuts' }
  | { kind: 'search' }
  | { kind: 'pinned-messages'; spaceId: ID }
  | { kind: 'space-permissions'; spaceId: ID }
  | { kind: 'add-server' }
  | { kind: 'space-editor'; spaceId: ID | null; categoryId: ID | null }
  | { kind: 'ask-question'; spaceId: ID }
  | { kind: 'event-editor'; eventId: ID | null }
  | { kind: 'event-door'; eventId: ID }
  | { kind: 'link-repository'; spaceId: ID }
  | { kind: 'new-conversation' };

export interface Toast {
  id: string;
  title: string;
  detail?: string;
  tone: 'info' | 'success' | 'warning';
}

/* -------------------------------------------------------------------- state */

export interface AppState {
  dataRevision: number;
  focusTarget: FocusTarget | null;
  currentMemberId: ID;
  /**
   * Which half of the app is on screen. Private conversations are not a server,
   * so they cannot be selected through `activeServerId`; the last server stays
   * selected underneath so switching back lands where it left off.
   */
  scope: 'server' | 'direct';
  /** the server the member was last in; the app opens straight into it */
  activeServerId: ID;
  activeSpaceIdByServer: Record<ID, ID>;
  lastSpaceByAudience: Record<string, ID>;
  collapsedCategories: Record<ID, boolean>;
  rightPanelOpen: boolean;
  mobileNavigationOpen: boolean;
  /** owner-selected theme, keyed by server, applied across the whole app */
  activeThemeByServer: Record<ID, ID>;

  messages: Message[];
  unread: Record<ID, UnreadState>;
  /** unsent composer text, kept per space so switching away does not lose it */
  drafts: Record<ID, string>;

  questions: SupportQuestion[];
  articles: KnowledgeArticle[];
  reputation: Record<ID, Record<ID, number>>;
  ledger: ReputationEvent[];

  rsvps: Record<ID, RsvpState>;
  eventStatus: Record<ID, EventProposalStatus>;

  /**
   * Pass[port]. `stamps` is the catalogue of designs — including designs for
   * events nobody here has attended, because an event shows the stamp before it
   * is earned. `passport` is who holds what, keyed by member so somebody else's
   * profile can render without a second fetch. `showcase` is only the signed-in
   * member's choice; everyone else's rides on `Member.showcaseStampIds`, the
   * same split the equipped cosmetics use.
   */
  stamps: Stamp[];
  passport: Record<ID, PassportEntry[]>;
  showcase: ID[];

  rooms: Record<ID, LiveRoom>;
  /** the space whose room the member is currently in, if any */
  joinedRoomSpaceId: ID | null;

  cosmetics: Cosmetic[];
  equipped: { frameId: ID | null; bannerId: ID | null; badgeIds: ID[] };

  /** live objects that were fixtures until they had tables */
  chapters: Chapter[];
  events: CommunityEvent[];
  projects: Project[];
  repositories: Repository[];
  themes: ServerTheme[];
  /**
   * One support agent per server, keyed by server id. Deliberately a map rather
   * than a single agent: they are independent, and nothing in the interface may
   * assume the agent it is looking at is the only one.
   */
  agents: Record<ID, ServerAgent>;
  /** last-read timestamp per space; unread is derived from it, never stored */
  reads: Record<ID, string>;
  /** private conversations, which belong to no server */
  conversations: Conversation[];
  activeConversationId: ID | null;
  directHydrated: boolean;
  /** presence from the Realtime channel, keyed by member id */
  presence: Record<ID, PresenceState>;

  overlay: Overlay | null;
  toasts: Toast[];
  /**
   * Permission preview. When set, the interface renders as if the member held
   * only this role, which is how the prototype demonstrates that controls are
   * permission-gated rather than always-on.
   */
  viewAsRoleId: ID | null;
  /** false while live servers/spaces/messages are loading after login */
  communityHydrated: boolean;
  communityError: string | null;
}

const initialUnread = (): Record<ID, UnreadState> =>
  Object.fromEntries(spaceFixtures.map((s) => [s.id, s.unread]));

const initialRooms = (): Record<ID, LiveRoom> =>
  Object.fromEntries(
    spaceFixtures.filter((s) => s.room).map((s) => [s.id, s.room as LiveRoom]),
  );

const initialReputation = (): Record<ID, Record<ID, number>> => {
  const byServer: Record<ID, Record<ID, number>> = {};
  for (const m of memberships) {
    byServer[m.serverId] ??= {};
    byServer[m.serverId][m.memberId] = m.reputation;
  }
  return byServer;
};

export const initialState: AppState = {
  dataRevision: 0,
  focusTarget: null,
  currentMemberId: CURRENT_MEMBER_ID,
  scope: 'server',
  // "Opens to the member's most recently visited server." In the prototype the
  // last session is a constant; a real client would read it from the profile.
  activeServerId: 'srv-hermes',
  activeSpaceIdByServer: {
    'srv-hermes': 'sp-general',
    'srv-halyard': 'sp-hal-general',
    'srv-tessel': 'sp-tes-general',
    'srv-bramble': 'sp-bra-general',
  },
  lastSpaceByAudience: {},
  collapsedCategories: { 'cat-start': true },
  rightPanelOpen: true,
  mobileNavigationOpen: false,
  activeThemeByServer: Object.fromEntries(servers.map((s) => [s.id, s.activeThemeId])),

  messages: messageFixtures,
  unread: initialUnread(),
  drafts: {},

  questions: supportQuestions,
  articles: knowledgeArticles,
  reputation: initialReputation(),
  ledger: reputationLedger,

  rsvps: {
    'evt-release-talk': 'going',
    'evt-builder-night': 'not-going',
    'evt-run-club': 'not-going',
    'evt-breakfast': 'not-going',
    'evt-coworking': 'not-going',
  },
  eventStatus: Object.fromEntries(eventFixtures.map((e) => [e.id, e.proposalStatus])),

  stamps: stampFixtures,
  passport: passportFixtures,
  showcase: ['stp-hermes-dayone', 'stp-halyard-founders', 'stp-hermes-summit', 'stp-run-club'],

  rooms: initialRooms(),
  joinedRoomSpaceId: null,

  cosmetics: cosmeticCatalogue,
  equipped: members.find((m) => m.id === CURRENT_MEMBER_ID)?.cosmetics ?? {
    frameId: null,
    bannerId: null,
    badgeIds: [],
  },

  chapters: chapterFixtures,
  events: eventFixtures,
  projects: projectFixtures,
  repositories: repositoryFixtures,
  themes: themeFixtures,
  agents: {},
  reads: {},
  conversations: [],
  activeConversationId: null,
  directHydrated: false,
  presence: {},

  overlay: null,
  toasts: [],
  viewAsRoleId: null,
  communityHydrated: true,
  communityError: null,
};

/* ------------------------------------------------------------------ actions */

export type Action =
  | { type: 'select-server'; serverId: ID }
  | { type: 'select-space'; spaceId: ID }
  | { type: 'toggle-category'; categoryId: ID }
  | { type: 'toggle-panel' }
  | { type: 'toggle-mobile-navigation' }
  | { type: 'close-mobile-navigation' }
  | { type: 'set-theme'; serverId: ID; themeId: ID }
  | { type: 'send-message'; message: Message }
  | { type: 'open-destination'; destination: Destination }
  | { type: 'clear-focus-target' }
  | { type: 'refresh-message-page'; homeId: ID; baseline: Message[]; messages: Message[] }
  | { type: 'receive-message'; message: Message; inserted: boolean }
  | { type: 'message-page'; homeId: ID; messages: Message[]; replace: boolean }
  | { type: 'set-draft'; spaceId: ID; value: string }
  | { type: 'append-draft'; spaceId: ID; value: string }
  | { type: 'toggle-reaction'; messageId: ID; emoji: string; customEmojiId?: ID }
  | { type: 'toggle-message-rep'; messageId: ID; authorId: ID; given: boolean }
  | { type: 'add-answer'; questionId: ID; answer: SupportAnswer }
  | { type: 'toggle-helpful'; questionId: ID; answerId: ID }
  | { type: 'accept-solutions'; questionId: ID; answerIds: ID[]; awards: Award[] }
  | { type: 'promote-article'; questionId: ID; answerId: ID }
  | { type: 'settled-rsvp'; eventId: ID; state: RsvpState }
  | { type: 'set-rsvp'; eventId: ID; state: RsvpState }
  | { type: 'set-attendance'; eventId: ID; memberId: ID; stampId: ID; attended: boolean }
  | { type: 'toggle-showcase-stamp'; stampId: ID }
  | { type: 'upsert-stamp'; stamp: Stamp }
  | { type: 'set-event-status'; eventId: ID; status: EventProposalStatus }
  | { type: 'set-room-state'; spaceId: ID; state: 'open' | 'closed'; byMemberId: ID }
  | { type: 'join-room'; spaceId: ID }
  | { type: 'leave-room' }
  | { type: 'toggle-self-mute' }
  | { type: 'toggle-self-video' }
  | { type: 'equip-cosmetic'; kind: 'frame' | 'banner'; cosmeticId: ID | null }
  | { type: 'toggle-badge'; cosmeticId: ID }
  | { type: 'acquire-cosmetic'; cosmeticId: ID }
  | { type: 'create-cosmetic'; cosmetic: Cosmetic }
  | { type: 'set-overlay'; overlay: Overlay | null }
  | { type: 'push-toast'; toast: Omit<Toast, 'id'> }
  | { type: 'dismiss-toast'; id: string }
  | { type: 'set-view-as'; roleId: ID | null }
  | { type: 'rollback-optimistic'; before:AppState; optimistic:AppState }
  | { type: 'restore-audience-navigation'; locations:Record<string,ID> }
  | { type: 'begin-access-sync' }
  | { type: 'begin-hydrate' }
  | { type: 'hydrate-community'; snapshot: CommunitySnapshot }
  | { type: 'hydrate-failed'; error: string }
  | { type: 'revise' }
  | { type: 'add-article'; article: KnowledgeArticle }
  /* live surfaces that previously had no action at all */
  | { type: 'set-reactions'; messageId: ID; reactions: MessageReaction[] }
  | { type: 'edit-message'; messageId: ID; body: string; editedAt: string }
  | { type: 'delete-message'; messageId: ID }
  | { type: 'set-pinned'; messageId: ID; pinned: boolean }
  | { type: 'mark-read'; spaceId: ID; at: string }
  | { type: 'set-presence'; presence: Record<ID, PresenceState> }
  | { type: 'upsert-space'; space: Space }
  | { type: 'remove-space'; spaceId: ID }
  | { type: 'add-question'; question: SupportQuestion }
  | { type: 'remove-question'; questionId: ID }
  | { type: 'set-question'; question: SupportQuestion }
  | { type: 'upsert-event'; event: CommunityEvent }
  | { type: 'remove-event'; eventId: ID }
  | { type: 'upsert-project'; project: Project }
  | { type: 'upsert-chapter'; chapter: Chapter }
  | { type: 'upsert-repository'; repository: Repository }
  | { type: 'remove-repository'; repositoryId: ID }
  | { type: 'set-room'; spaceId: ID; room: LiveRoom }
  | { type: 'set-equipped'; equipped: { frameId: ID | null; bannerId: ID | null; badgeIds: ID[] } }
  /* private conversations */
  | { type: 'set-scope'; scope: 'server' | 'direct' }
  | { type: 'hydrate-direct'; snapshot: DirectSnapshot }
  | { type: 'select-conversation'; conversationId: ID }
  | { type: 'upsert-conversation'; conversation: Conversation }
  | { type: 'remove-conversation'; conversationId: ID }
  | { type: 'mark-conversation-read'; conversationId: ID; at: string }
  | { type: 'set-server-agent'; agent: ServerAgent };

/* ------------------------------------------------------------------ reducer */

const cleared: UnreadState = { hasUnread: false, mentions: 0, count: 0 };

function applyAwards(state: AppState, serverId: ID, awards: Award[]): AppState {
  if (awards.length === 0) return state;
  const scores = { ...(state.reputation[serverId] ?? {}) };
  const entries: ReputationEvent[] = [];

  for (const award of awards) {
    scores[award.memberId] = (scores[award.memberId] ?? 0) + award.amount;
    entries.push({
      id: nextId('rep'),
      serverId,
      memberId: award.memberId,
      amount: award.amount,
      reason: award.reason,
      detail: award.detail,
      at: new Date().toISOString(),
    });
  }

  return {
    ...state,
    reputation: { ...state.reputation, [serverId]: scores },
    ledger: [...entries, ...state.ledger],
  };
}

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'restore-audience-navigation': return {...state,lastSpaceByAudience:action.locations};
    case 'clear-focus-target': return { ...state, focusTarget: null };
    case 'open-destination': {
      const d = action.destination;
      return { ...state, scope: d.conversationId ? 'direct' : 'server', mobileNavigationOpen: false,
        activeServerId: d.serverId ?? state.activeServerId,
        activeConversationId: d.conversationId ?? state.activeConversationId,
        activeSpaceIdByServer: d.serverId && d.spaceId ? { ...state.activeSpaceIdByServer, [d.serverId]: d.spaceId } : state.activeSpaceIdByServer,
        focusTarget: d.target ?? null, overlay:null,
        lastSpaceByAudience:d.spaceId&&d.serverId?{...state.lastSpaceByAudience,[`${d.serverId}:${spaceFixtures.find(s=>s.id===d.spaceId)?.audience??'community'}`]:d.spaceId}:state.lastSpaceByAudience,
      };
    }
    case 'select-server': {
      return {
        ...state,
        scope: 'server',
        mobileNavigationOpen: true,
        activeServerId: action.serverId,
      };
    }

    case 'select-space':
      return {
        ...state,
        focusTarget: null,
        lastSpaceByAudience: { ...state.lastSpaceByAudience, [`${state.activeServerId}:${spaceFixtures.find((space) => space.id === action.spaceId)?.audience ?? 'community'}`]: action.spaceId },
        scope: 'server',
        mobileNavigationOpen: false,
        activeSpaceIdByServer: {
          ...state.activeSpaceIdByServer,
          [state.activeServerId]: action.spaceId,
        },
      };

    case 'toggle-category':
      return {
        ...state,
        collapsedCategories: {
          ...state.collapsedCategories,
          [action.categoryId]: !state.collapsedCategories[action.categoryId],
        },
      };

    case 'toggle-mobile-navigation':
      return { ...state, mobileNavigationOpen: !state.mobileNavigationOpen };

    case 'close-mobile-navigation':
      return { ...state, mobileNavigationOpen: false };

    case 'toggle-panel':
      return { ...state, rightPanelOpen: !state.rightPanelOpen };

    case 'set-theme':
      return {
        ...state,
        activeThemeByServer: { ...state.activeThemeByServer, [action.serverId]: action.themeId },
      };

    case 'refresh-message-page': {
      const current = state.messages.filter(m => (m.spaceId ?? m.conversationId) === action.homeId);
      const refreshed = reconcileRejected(action.messages, action.baseline, current);
      return {...state,messages:[...state.messages.filter(m => (m.spaceId ?? m.conversationId) !== action.homeId),...refreshed]};
    }

    case 'message-page': {
      const merged = new Map(state.messages.filter((m) => !action.replace || (m.spaceId ?? m.conversationId) !== action.homeId).map((m) => [m.id, m]));
      for (const message of action.messages) merged.set(message.id, message);
      return { ...state, messages: [...merged.values()] };
    }

    case 'receive-message':
    case 'send-message': {
      const message = action.message;
      const old = state.messages.find((m) => m.id === message.id);
      const home = message.spaceId ?? message.conversationId;
      const received = action.type === 'receive-message';
      const isNew = !old && (!received || action.inserted);
      const myMessage = message.authorId === state.currentMemberId;
      const messages = old
        ? state.messages.map((m) => m.id === message.id ? { ...message, reactions: m.reactions, repFromIds: m.repFromIds } : m)
        : [...state.messages, message];
      const unread = { ...state.unread };
      if (isNew && !myMessage && message.spaceId && message.sentAt > (state.reads[message.spaceId] ?? '')) {
        const previous = unread[message.spaceId] ?? cleared;
        const handle = members.find((m) => m.id === state.currentMemberId)?.handle.toLowerCase();
        const mentioned = handle && [...message.body.matchAll(/@([\w-]+)/g)].some((token) => token[1].toLowerCase() === handle);
        unread[message.spaceId] = { ...previous, hasUnread: true, count: previous.count + 1, mentions: previous.mentions + (mentioned ? 1 : 0) };
      }
      return {
        ...state, messages, unread,
        conversations: state.conversations.map((c) => c.id === message.conversationId ? { ...c,
          lastMessageAt: c.lastMessageAt > message.sentAt ? c.lastMessageAt : message.sentAt,
          unreadCount: (c.unreadCount ?? 0) + (isNew && !myMessage && message.sentAt > c.lastReadAt ? 1 : 0),
        } : c),
        // Remote messages and stickers must never erase a message being typed.
        drafts: !received && myMessage && home && state.drafts[home]?.trim() === message.body
          ? { ...state.drafts, [home]: '' } : state.drafts,
      };
    }

    case 'set-draft':
      return { ...state, drafts: { ...state.drafts, [action.spaceId]: action.value } };

    case 'append-draft': {
      const current = state.drafts[action.spaceId] ?? '';
      const joined = current && !current.endsWith(' ') ? `${current} ${action.value}` : `${current}${action.value}`;
      return { ...state, drafts: { ...state.drafts, [action.spaceId]: joined } };
    }

    case 'toggle-reaction': {
      const me = state.currentMemberId;
      return {
        ...state,
        messages: state.messages.map((message) => {
          if (message.id !== action.messageId) return message;
          const existing = message.reactions.find(
            (r) => r.emoji === action.emoji && r.customEmojiId === action.customEmojiId,
          );
          if (!existing) {
            return {
              ...message,
              reactions: [
                ...message.reactions,
                { emoji: action.emoji, customEmojiId: action.customEmojiId, memberIds: [me] },
              ],
            };
          }
          const has = existing.memberIds.includes(me);
          const memberIds = has
            ? existing.memberIds.filter((id) => id !== me)
            : [...existing.memberIds, me];
          return {
            ...message,
            reactions: message.reactions
              .map((r) => (r === existing ? { ...r, memberIds } : r))
              .filter((r) => r.memberIds.length > 0),
          };
        }),
      };
    }

    case 'toggle-message-rep': {
      const me = state.currentMemberId;
      const serverId = state.activeServerId;
      const scores = { ...(state.reputation[serverId] ?? {}) };
      const delta = action.given ? 1 : -1;
      scores[action.authorId] = Math.max(0, (scores[action.authorId] ?? 0) + delta);
      return {
        ...state,
        reputation: { ...state.reputation, [serverId]: scores },
        messages: state.messages.map((message) => {
          if (message.id !== action.messageId) return message;
          const held = new Set(message.repFromIds ?? []);
          if (action.given) held.add(me);
          else held.delete(me);
          return { ...message, repFromIds: [...held] };
        }),
      };
    }

    case 'add-answer':
      return {
        ...state,
        questions: state.questions.map((q) =>
          q.id === action.questionId
            ? {
                ...q,
                answers: [...q.answers, { ...action.answer, questionId: q.id }],
                status: q.status === 'open' ? 'answered' : q.status,
              }
            : q,
        ),
      };

    case 'toggle-helpful': {
      const me = state.currentMemberId;
      return {
        ...state,
        questions: state.questions.map((q) =>
          q.id !== action.questionId
            ? q
            : {
                ...q,
                answers: q.answers.map((a) =>
                  a.id !== action.answerId
                    ? a
                    : {
                        ...a,
                        helpfulMemberIds: a.helpfulMemberIds.includes(me)
                          ? a.helpfulMemberIds.filter((id) => id !== me)
                          : [...a.helpfulMemberIds, me],
                      },
                ),
              },
        ),
      };
    }

    case 'accept-solutions': {
      const question = state.questions.find((q) => q.id === action.questionId);
      if (!question) return state;
      const serverId =
        spaceFixtures.find((s) => s.id === question.spaceId)?.serverId ?? state.activeServerId;

      const awardByMember = new Map<ID, number>();
      for (const award of action.awards) {
        awardByMember.set(award.memberId, (awardByMember.get(award.memberId) ?? 0) + award.amount);
      }

      const next: AppState = {
        ...state,
        questions: state.questions.map((q) =>
          q.id !== action.questionId
            ? q
            : {
                ...q,
                status: 'solved',
                answers: q.answers.map((a) => ({
                  ...a,
                  markedAsSolution: action.answerIds.includes(a.id),
                  awardedReputation: a.authorId ? (awardByMember.get(a.authorId) ?? 0) : 0,
                })),
              },
        ),
      };

      return applyAwards(next, serverId, action.awards);
    }

    case 'promote-article': {
      const question = state.questions.find((q) => q.id === action.questionId);
      const answer = question?.answers.find((a) => a.id === action.answerId);
      if (!question || !answer) return state;
      const serverId =
        spaceFixtures.find((s) => s.id === question.spaceId)?.serverId ?? state.activeServerId;

      const article: KnowledgeArticle = {
        id: nextId('kb'),
        serverId,
        title: question.title,
        summary: answer.body.split('\n')[0].slice(0, 160),
        body: answer.body,
        tags: question.tags,
        sourceQuestionId: question.id,
        promotedById: state.currentMemberId,
        promotedAt: new Date().toISOString(),
        code: answer.code,
      };

      const withArticle: AppState = {
        ...state,
        articles: [article, ...state.articles],
        questions: state.questions.map((q) =>
          q.id === question.id ? { ...q, promotedArticleId: article.id } : q,
        ),
      };

      return answer.authorId
        ? applyAwards(withArticle, serverId, [
            {
              memberId: answer.authorId,
              amount: 40,
              reason: 'knowledge-promoted',
              detail: `Answer promoted to "${question.title}"`,
            },
          ])
        : withArticle;
    }

    case 'settled-rsvp':
    case 'set-rsvp':
      return { ...state, rsvps: { ...state.rsvps, [action.eventId]: action.state } };

    case 'set-event-status':
      return { ...state, eventStatus: { ...state.eventStatus, [action.eventId]: action.status } };

    /* ---------------------------------------------------------- passport */

    // Registering somebody at the door does three things at once, and they have
    // to move together: they are marked attended, they are counted as having
    // come (a waitlisted arrival who walks in was there), and the stamp lands
    // in their passport.
    case 'set-attendance': {
      const held = state.passport[action.memberId] ?? [];
      const passport = { ...state.passport };
      if (action.attended) {
        passport[action.memberId] = held.some((entry) => entry.stampId === action.stampId)
          ? held
          : [
              {
                stampId: action.stampId,
                memberId: action.memberId,
                eventId: action.eventId,
                awardedAt: new Date().toISOString(),
                awardedById: state.currentMemberId,
              },
              ...held,
            ];
      } else {
        passport[action.memberId] = held.filter((entry) => entry.stampId !== action.stampId);
      }

      return {
        ...state,
        passport,
        events: state.events.map((event) => {
          if (event.id !== action.eventId) return event;
          const attendedIds = action.attended
            ? [...new Set([...event.attendedIds, action.memberId])]
            : event.attendedIds.filter((id) => id !== action.memberId);
          return {
            ...event,
            attendedIds,
            attendeeIds: action.attended
              ? [...new Set([...event.attendeeIds, action.memberId])]
              : event.attendeeIds,
            waitlistIds: action.attended
              ? event.waitlistIds.filter((id) => id !== action.memberId)
              : event.waitlistIds,
          };
        }),
      };
    }

    // Five is the display, so five is the rule. A sixth is not silently swapped
    // in for something else: the member takes one off first, which is the only
    // way the order stays theirs.
    case 'toggle-showcase-stamp': {
      const on = state.showcase.includes(action.stampId);
      if (!on && state.showcase.length >= SHOWCASE_LIMIT) return state;
      return {
        ...state,
        showcase: on
          ? state.showcase.filter((id) => id !== action.stampId)
          : [...state.showcase, action.stampId],
      };
    }

    case 'upsert-stamp': {
      const known = state.stamps.some((stamp) => stamp.id === action.stamp.id);
      return {
        ...state,
        stamps: known
          ? state.stamps.map((stamp) => (stamp.id === action.stamp.id ? action.stamp : stamp))
          : [...state.stamps, action.stamp],
      };
    }

    case 'set-room-state': {
      const room = state.rooms[action.spaceId];
      if (!room) return state;
      const closing = action.state === 'closed';
      return {
        ...state,
        joinedRoomSpaceId:
          closing && state.joinedRoomSpaceId === action.spaceId ? null : state.joinedRoomSpaceId,
        rooms: {
          ...state.rooms,
          [action.spaceId]: {
            ...room,
            state: action.state,
            openedById: closing ? null : action.byMemberId,
            openedAt: closing ? undefined : new Date().toISOString(),
            participants: closing ? [] : room.participants,
          },
        },
      };
    }

    case 'join-room': {
      const room = state.rooms[action.spaceId];
      if (!room || room.state === 'closed') return state;
      if (room.participants.some((p) => p.memberId === state.currentMemberId)) {
        return { ...state, joinedRoomSpaceId: action.spaceId };
      }
      return {
        ...state,
        joinedRoomSpaceId: action.spaceId,
        rooms: {
          ...state.rooms,
          [action.spaceId]: {
            ...room,
            participants: [
              ...room.participants,
              {
                memberId: state.currentMemberId,
                muted: true,
                videoOn: false,
                speaking: false,
                screenSharing: false,
                joinedAt: new Date().toISOString(),
              },
            ],
          },
        },
      };
    }

    case 'leave-room': {
      const spaceId = state.joinedRoomSpaceId;
      const room = spaceId ? state.rooms[spaceId] : undefined;
      if (!spaceId || !room) return state;
      return {
        ...state,
        joinedRoomSpaceId: null,
        rooms: {
          ...state.rooms,
          [spaceId]: {
            ...room,
            participants: room.participants.filter((p) => p.memberId !== state.currentMemberId),
          },
        },
      };
    }

    case 'toggle-self-mute':
    case 'toggle-self-video': {
      const spaceId = state.joinedRoomSpaceId;
      const room = spaceId ? state.rooms[spaceId] : undefined;
      if (!spaceId || !room) return state;
      const field = action.type === 'toggle-self-mute' ? 'muted' : 'videoOn';
      return {
        ...state,
        rooms: {
          ...state.rooms,
          [spaceId]: {
            ...room,
            participants: room.participants.map((p) =>
              p.memberId === state.currentMemberId ? { ...p, [field]: !p[field] } : p,
            ),
          },
        },
      };
    }

    case 'equip-cosmetic':
      return {
        ...state,
        equipped: {
          ...state.equipped,
          [action.kind === 'frame' ? 'frameId' : 'bannerId']: action.cosmeticId,
        },
      };

    case 'toggle-badge': {
      const has = state.equipped.badgeIds.includes(action.cosmeticId);
      const badgeIds = has
        ? state.equipped.badgeIds.filter((id) => id !== action.cosmeticId)
        : [...state.equipped.badgeIds, action.cosmeticId].slice(-3);
      return { ...state, equipped: { ...state.equipped, badgeIds } };
    }

    case 'acquire-cosmetic':
      return {
        ...state,
        cosmetics: state.cosmetics.map((c) =>
          c.id === action.cosmeticId ? { ...c, owned: true } : c,
        ),
      };

    case 'create-cosmetic':
      return { ...state, cosmetics: [action.cosmetic, ...state.cosmetics] };

    case 'set-overlay':
      return { ...state, overlay: action.overlay, mobileNavigationOpen: action.overlay ? false : state.mobileNavigationOpen };

    case 'push-toast':
      return { ...state, toasts: [...state.toasts, { ...action.toast, id: nextId('toast') }] };

    case 'dismiss-toast':
      return { ...state, toasts: state.toasts.filter((t) => t.id !== action.id) };

    case 'set-view-as':
      return { ...state, viewAsRoleId: action.roleId };

    case 'rollback-optimistic':
      return reconcileRejected(action.before,action.optimistic,state);

    case 'begin-access-sync':
      return {...state,communityHydrated:false,communityError:null,messages:state.messages.filter(m=>m.conversationId),questions:[],articles:[],events:[],repositories:[],projects:[],chapters:[],rooms:{},agents:{},stamps:[],passport:{},focusTarget:null,overlay:null,viewAsRoleId:null,unread:{}};

    case 'begin-hydrate':
      return { ...state, communityHydrated: false, communityError: null };

    case 'hydrate-community': {
      const snapshot = action.snapshot;
      const serverIds = new Set(snapshot.servers.map((server) => server.id));
      const spacesByServer = new Map<ID, Set<ID>>();
      for (const space of snapshot.spaces) {
        const ids = spacesByServer.get(space.serverId) ?? new Set<ID>();
        ids.add(space.id);
        spacesByServer.set(space.serverId, ids);
      }
      const activeSpaceIdByServer = { ...snapshot.activeSpaceIdByServer };
      for (const [serverId, spaceId] of Object.entries(state.activeSpaceIdByServer)) {
        if (spacesByServer.get(serverId)?.has(spaceId)) activeSpaceIdByServer[serverId] = spaceId;
      }
      const accessibleIds = new Set(snapshot.spaces.map((space) => space.id));
      const accessibleHomes = new Set([...accessibleIds, ...state.conversations.map((c) => c.id)]);
      const cached = state.messages.filter((message) => message.conversationId || (message.spaceId && accessibleIds.has(message.spaceId)));
      const mergedMessages = new Map(cached.map((m) => [m.id,m]));
      for (const message of snapshot.messages) mergedMessages.set(message.id,message);
      // Live data replaces the fixtures outright rather than merging with them.
      // Merging domain rows is what left a live server showing Hermes' events
      // and repos. Navigation and private messages are client session state,
      // though, so a background sync must preserve them when still valid.
      return {
        ...state,
        communityHydrated: true,
        dataRevision: state.dataRevision + 1,
        communityError: null,
        currentMemberId: snapshot.currentMemberId,
        activeServerId: serverIds.has(state.activeServerId)
          ? state.activeServerId
          : snapshot.activeServerId || state.activeServerId,
        activeSpaceIdByServer,
        activeThemeByServer: { ...state.activeThemeByServer, ...snapshot.activeThemeByServer },
        messages: [...mergedMessages.values()],
        focusTarget: state.activeSpaceIdByServer[state.activeServerId] && !accessibleIds.has(state.activeSpaceIdByServer[state.activeServerId]) ? null : state.focusTarget,
        drafts: Object.fromEntries(Object.entries(state.drafts).filter(([id]) => accessibleHomes.has(id))),
        unread: snapshot.unread,
        reads: snapshot.reads,
        reputation: snapshot.reputation,
        ledger: snapshot.ledger,
        questions: snapshot.questions,
        articles: snapshot.articles ?? [],
        chapters: snapshot.chapters,
        events: snapshot.events,
        projects: snapshot.projects,
        repositories: snapshot.repositories,
        cosmetics: snapshot.cosmetics,
        themes: snapshot.themes,
        rooms: snapshot.rooms,
        rsvps: snapshot.rsvps,
        agents: snapshot.agents ?? {},
        stamps: snapshot.stamps ?? [],
        passport: snapshot.passport ?? {},
        showcase: snapshot.showcaseStampIds ?? [],
        eventStatus: Object.fromEntries(snapshot.events.map((e) => [e.id, e.proposalStatus])),
        equipped: snapshot.equipped,
        presence: state.presence,
      };
    }

    case 'hydrate-failed':
      return { ...state, communityHydrated: false, communityError: action.error };

    /* ------------------------------------------- private conversations */

    case 'set-scope':
      return { ...state, scope: action.scope };

    case 'hydrate-direct': {
      // Conversation messages live in the same list as space messages, so the
      // previous set is dropped by home rather than wholesale: a re-hydrate of
      // one half must not delete the other.
      const allowed = new Set(action.snapshot.conversations.map((c) => c.id));
      const withoutConversations = state.messages.filter((message) => !message.conversationId || allowed.has(message.conversationId));
      const active =
        action.snapshot.conversations.find((c) => c.id === state.activeConversationId)?.id ??
        action.snapshot.conversations[0]?.id ??
        null;
      return {
        ...state,
        directHydrated: true,
        dataRevision: state.dataRevision + 1,
        conversations: action.snapshot.conversations,
        activeConversationId: active,
        messages: [...new Map([...withoutConversations, ...action.snapshot.messages].map((m) => [m.id,m])).values()],
      };
    }

    case 'select-conversation':
      return { ...state, scope: 'direct', activeConversationId: action.conversationId };

    case 'upsert-conversation': {
      const exists = state.conversations.some((c) => c.id === action.conversation.id);
      return {
        ...state,
        conversations: exists
          ? state.conversations.map((c) =>
              c.id === action.conversation.id ? action.conversation : c,
            )
          : [action.conversation, ...state.conversations],
      };
    }

    case 'remove-conversation':
      return {
        ...state,
        conversations: state.conversations.filter((c) => c.id !== action.conversationId),
        messages: state.messages.filter((m) => m.conversationId !== action.conversationId),
        activeConversationId:
          state.activeConversationId === action.conversationId
            ? (state.conversations.find((c) => c.id !== action.conversationId)?.id ?? null)
            : state.activeConversationId,
      };

    case 'set-server-agent':
      return {
        ...state,
        agents: { ...state.agents, [action.agent.serverId]: action.agent },
      };

    case 'mark-conversation-read':
      return {
        ...state,
        conversations: state.conversations.map((c) =>
          c.id === action.conversationId ? { ...c, lastReadAt: c.lastReadAt > action.at ? c.lastReadAt : action.at, unreadCount: 0 } : c,
        ),
      };

    case 'revise':
      return { ...state };

    /* --------------------------------------------------- live surfaces */

    case 'set-reactions':
      return {
        ...state,
        messages: state.messages.map((message) =>
          message.id === action.messageId
            ? { ...message, reactions: action.reactions }
            : message,
        ),
      };

    case 'edit-message':
      return {
        ...state,
        messages: state.messages.map((message) =>
          message.id === action.messageId
            ? { ...message, body: action.body, editedAt: action.editedAt }
            : message,
        ),
      };

    case 'delete-message':
      return { ...state, messages: state.messages.filter((m) => m.id !== action.messageId) };

    case 'set-pinned':
      return {
        ...state,
        messages: state.messages.map((message) =>
          message.id === action.messageId ? { ...message, pinned: action.pinned } : message,
        ),
      };

    case 'mark-read':
      return {
        ...state,
        reads: { ...state.reads, [action.spaceId]: action.at },
      };

    case 'set-presence':
      return { ...state, presence: action.presence };

    case 'upsert-space': {
      const exists = action.space.id in state.unread;
      return {
        ...state,
        unread: exists ? state.unread : { ...state.unread, [action.space.id]: cleared },
      };
    }

    case 'remove-space': {
      const unread = { ...state.unread };
      delete unread[action.spaceId];
      const removed = spaceFixtures.find((space) => space.id === action.spaceId);
      const activeSpaceIdByServer = { ...state.activeSpaceIdByServer };
      if (removed && activeSpaceIdByServer[removed.serverId] === action.spaceId) {
        const replacement = spaceFixtures.find(
          (space) => space.serverId === removed.serverId && space.id !== action.spaceId,
        );
        if (replacement) activeSpaceIdByServer[removed.serverId] = replacement.id;
        else delete activeSpaceIdByServer[removed.serverId];
      }
      return {
        ...state,
        unread,
        activeSpaceIdByServer,
        messages: state.messages.filter((message) => message.spaceId !== action.spaceId),
      };
    }

    case 'add-question':
      return { ...state, questions: [action.question, ...state.questions.filter((q)=>q.id!==action.question.id)] };

    case 'remove-question':
      return { ...state, questions: state.questions.filter((q) => q.id !== action.questionId) };

    case 'set-question':
      return {
        ...state,
        questions: state.questions.map((question) =>
          question.id === action.question.id ? action.question : question,
        ),
      };

    case 'upsert-event': {
      const known = state.events.some((event) => event.id === action.event.id);
      return {
        ...state,
        events: known
          ? state.events.map((event) => (event.id === action.event.id ? action.event : event))
          : [...state.events, action.event],
        eventStatus: { ...state.eventStatus, [action.event.id]: action.event.proposalStatus },
      };
    }

    case 'remove-event':
      return { ...state, events: state.events.filter((event) => event.id !== action.eventId) };

    case 'upsert-project': {
      const known = state.projects.some((project) => project.id === action.project.id);
      return {
        ...state,
        projects: known
          ? state.projects.map((p) => (p.id === action.project.id ? action.project : p))
          : [...state.projects, action.project],
      };
    }

    case 'upsert-chapter': {
      const known = state.chapters.some((chapter) => chapter.id === action.chapter.id);
      return {
        ...state,
        chapters: known
          ? state.chapters.map((c) => (c.id === action.chapter.id ? action.chapter : c))
          : [...state.chapters, action.chapter],
      };
    }

    case 'upsert-repository': {
      const known = state.repositories.some((repo) => repo.id === action.repository.id);
      return {
        ...state,
        repositories: known
          ? state.repositories.map((r) =>
              r.id === action.repository.id ? action.repository : r,
            )
          : [...state.repositories, action.repository],
      };
    }

    case 'remove-repository':
      return {
        ...state,
        repositories: state.repositories.filter((repo) => repo.id !== action.repositoryId),
      };

    case 'set-room':
      return { ...state, rooms: { ...state.rooms, [action.spaceId]: action.room } };

    case 'set-equipped':
      return { ...state, equipped: action.equipped };

    case 'add-article':
      return { ...state, articles: [action.article, ...state.articles] };

    default:
      return state;
  }
}
