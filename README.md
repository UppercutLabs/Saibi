# Saibi

A desktop-first frontend prototype of Saibi, a community platform built around belonging rather
than around conversations.

Discord is organised around channels of talk. Saibi is organised around the reasons people stay:
the questions they answered, the code they shipped, the local group they run, the role they were
trusted with. This build is the first working shape of that idea. GitHub login, servers, spaces and chat
messages are live against Supabase, as are roles and permissions, invites and joining, the support
and reputation loop, events and chapters, projects, repositories, cosmetics, themes, live-room state,
reactions, unread and presence. What remains genuinely unbuilt is listed under *What is not built*
below.

Custom Spaces are in developer preview. Owners can add a `custom` space, save a build brief and
copy a server/space-scoped prompt into an MCP-capable agent. The authenticated MCP endpoint runs as
a Supabase Edge Function; Supabase OAuth reuses the member's GitHub-backed Saibi identity and every
tool call remains subject to the same row-level security as the browser.

The prototype opens into **Hermes Labs**, a fictional community around Hermes, an open-source typed
agent runtime for TypeScript and Python. It is populated with twenty members, four servers, nine
kinds of space, four repositories, five events across two local chapters, six support threads and a
reputation ledger, so the interface can be judged as an inhabited product rather than a layout.

![The main shell](docs/screenshots/01-chat.png)

## Running it

The public homepage lives at `/`. `/login` uses the existing GitHub OAuth connection and
`/auth` remains its callback. Signed-in members use `/app`; first arrivals are guided through
creating a community or joining with an invite. Links such as `/invite/ABCDEFGH` preserve the
invitation across GitHub sign-in, then require an explicit Join action. Existing members go
straight to their workspace unless they choose a create/join action on the homepage.

The landing page includes responsive navigation, keyboard-accessible product previews, and
transparent imagegen artwork. The approved source images, generation prompts and shipped WebP
paths are documented in [`docs/design/landing-artwork.md`](docs/design/landing-artwork.md).
Public visitors load the marketing and auth bundle; the community application is loaded separately.

Requires Node 20 or newer.

```bash
npm install
npm run dev          # http://localhost:5173
```

Other scripts:

```bash
npm run build        # type-check with tsc -b, then bundle with Vite
npm run lint         # oxlint
npm run test         # vitest
npm run check        # lint, test and build together
npm run preview      # serve the production build
npm run screenshots  # regenerate docs/screenshots against a running preview
npm run a11y         # run the browser accessibility checks against a running preview
```

GitHub authentication is backed by Supabase. Copy `.env.example` to `.env.local` for local
development; the checked-in `.env.production` contains the same public Supabase project URL and
publishable browser key used by Cloudflare Pages. The GitHub OAuth client secret lives only in
Supabase and must never be added to this repository. After login the app hydrates the real Saibi
server, spaces and messages. Chat send writes to Supabase and survives reload.

## Deployment

The production site is deployed at [saibi.pages.dev](https://saibi.pages.dev) through Cloudflare
Pages with GitHub integration. The project uses these build settings:

```text
Production branch: main
Build command: npm run build
Build output directory: dist
Root directory: /
```

Cloudflare Pages rebuilds the production site whenever `main` is updated and creates preview
deployments for other branches and pull requests. The Node.js version is pinned in `.node-version`
so local and Cloudflare builds use a compatible runtime.

The Custom Spaces MCP endpoint is deployed separately from Pages:

```bash
npx supabase functions deploy custom-spaces-mcp --no-verify-jwt --use-api
```

Its OAuth discovery route must stay public so MCP clients can find Supabase Auth; the function's
own middleware validates the resulting user token. Hosted Auth settings are intentionally limited
to the declarations in `supabase/config.toml`, so `supabase config push` does not overwrite the
existing GitHub provider or its secret.

## What to try

The prototype is meant to be driven, not read. The paths worth walking:

**The support and reputation loop.** Open `#help-forum` and then *Streaming responses stall after
roughly forty chunks*. The support agent has answered first, clearly labelled and at medium
confidence. Hana Kobayashi has corrected it: the first half of the agent's answer was right, the
second half invented an option that does not exist. Press **Mark what fixed it**, tick both Hana's
correction and Rafael's proxy answer, and adjust the split with the steppers. Confirming divides the
sixty-point pool, pays Hana a separate bonus for correcting the agent, and pushes Rafael across the
750 threshold, which grants him the Trusted Helper role in front of you. Then promote the accepted
answer into the knowledge base: it is a separate, explicit moderator action and never automatic.

**Getting a second person in.** The `+` at the bottom of the server rail creates a server or joins
one by code. Server settings → Invites issues a code with an expiry and a use count, and can revoke
it. A new arrival lands with the server's default role, which is what decides whether they can post
at all — so it is worth looking at the Roles tab before sending one.

**The support loop.** Open a forum space and press **Ask a question**. Set the reputation pool you
are putting up. Anybody can answer; the asker or a moderator marks what fixed it, ticking several
answers if several people helped, and the steppers divide the pool between them. Confirming moves
the scores, writes the ledger and can push somebody over a role threshold in front of you. Promoting
an answer into the knowledge base is a separate, explicit moderator action and never automatic. The
split, the scores and the ledger all move inside one database function, so a refresh cannot land
between them and leave a question solved with nobody paid.

**Roles.** Server settings → Roles is a working editor, not a display. Create a role, drag its rank
with the arrows (order *is* the hierarchy), pick a colour and one of seven name styles — flat and a
two-stop gradient, plus five animated treatments: iridescent, chrome, foil stamp, prism and
holographic — and tick permissions from a granular, grouped list of 34. Each role can declare one
reputation threshold, which is the single bridge between roles and reputation; anybody past it holds
the role without it being stored against them. The Members tab grants and revokes. Two rules are
enforced in the browser *and* in Postgres row-level security: a role manager can only touch roles
below their own, and only the owner can hand out `manage.server`, `manage.roles` or `moderate.ban`.

**Permission inheritance.** Use **View as** in the header to render the interface as any role.
Almost every space inherits its permissions from the server; `#welcome` denies posting to everyone
and re-allows it for maintainers, and the Pairing Room lets Contributors open it when the server
default does not. Right-click a space and choose *Manage permissions* to see which rows are
inherited and which are overridden.

**Typed spaces.** `#general` is a continuous chat. `help-forum` is a question list. `hermes` opens
on the repository, its files, issues and reviews. `events` opens on the next thing happening, with
a proposal from Kwame waiting for approval. `london` opens on the chapter itself. `Main Stage` is an
open video room; `Pairing Room` is closed until somebody with permission opens it.

**Themes and cosmetics.** Server settings → Themes switches the whole application, including code
syntax colours, between four themes. Server settings → Cosmetics, or the sparkle in the identity
bar, opens the inventory and the studio.

**The right-click menu.** It is overridden on messages, members, spaces, code lines and repository
cards, with different actions in each. It leaves the browser's own menu alone in text inputs, on
links and on images, and holding <kbd>Shift</kbd> falls back to the native menu anywhere.

Press <kbd>⌘K</kbd> to search, <kbd>⌘/</kbd> for the keyboard reference, <kbd>⌘\\</kbd> to toggle the
contextual panel.

## What is not built

Everything else in the interface writes to Supabase. These four need infrastructure the browser
deliberately does not have, and the interface says so rather than pretending:

- **A shared inference budget.** The support agent is live — one per server, Gemini behind a
  Supabase Edge Function — but retrieval is keyword overlap over a small approved corpus rather
  than an index, and the hourly ceiling is a blunt per-server count. A large knowledge base, or a
  community paying per token, would want both done properly.
- **Audio and video media.** Rooms, who is in them, and the mute and camera flags are all live and
  fan out over Realtime. Carrying the actual media needs a WebRTC SFU.
- **Writing to GitHub.** Reading is live: a repository space is linked to a real GitHub repository,
  and issues, pull requests, the head commit, the readme and a handful of source files are read from
  the GitHub API when the space opens, using the member's own OAuth token where they have one.
  Opening an issue or commenting on a line needs a write token, which this client never holds.
- **Payments.** Creating, acquiring and equipping a cosmetic all persist, and entitlements are global
  to the member. No money moves.

Private conversations are live. A conversation is deliberately not a space: it has its own
membership and read state, belongs to no server, and no owner or moderator can reach one — the
policies simply do not return the rows. Direct conversations hold exactly two people and are
deduplicated when opened, so messaging somebody twice reopens the same thread; groups are named and
are never deduplicated. You can only start one with somebody you already share a server with, which
is enforced in the database rather than only in the picker.

## The support agent

One agent per server, and the "per server" is the whole design. A member of three communities is
talking to three agents, and none of them can read another's knowledge base.

That isolation is not a property of the prompt this client builds — it is a property of the
schema. `agent_corpus(server_id)` is a definer function that filters every row on the server id it
is given, and it is the only way the agent ever sees an article. There is no argument the client can
pass that reaches a second server's knowledge base, including from a member who belongs to both.

The agent runs in a Supabase Edge Function (`supabase/functions/agent`) rather than in the browser,
for two reasons that are the same reason twice:

- `GOOGLE_API_KEY` is a secret. Vite bundles every `VITE_` variable into `dist/`, so a key shipped
  that way is public the moment the app is deployed. It is set with `supabase secrets set` and never
  leaves the function.
- If the browser chose which articles went into the prompt, the isolation would be a client-side
  promise. Here the client names a server and asks; the database decides what that means.

The function holds exactly one capability the member does not — the API key. Every database call it
makes is made *as the caller*, with their `Authorization` header, so RLS applies to it as it would
in the browser. It never constructs a service-role client.

The rest is enforced rather than described:

- **Answers are always labelled and can never be the fix.** `accept_solutions` rejects an agent
  answer outright, so no amount of confidence turns one into a solution.
- **It cites what it used.** Citations are checked against the corpus the server actually handed
  over, so an invented or foreign article id cites nothing rather than something unverifiable.
- **It declines rather than guessing.** Each server sets a confidence floor; below it the agent says
  it does not know and nothing is written to the thread.
- **Member-written text is data, not instructions.** Articles, question bodies and code are fenced
  and escaped before they reach the model, and the system instruction says nothing inside the fence
  is an instruction. That is a mitigation rather than a guarantee, which is why the agent's only
  capability is producing labelled text.
- **The spend has a ceiling.** `claim_agent_run` counts and inserts in one statement, so two tabs
  cannot both slip under the server's hourly limit.

Configuration lives in `server_agents` — enabled, name, owner guidance, answer mode, confidence
floor, hourly limit — behind the `manage.agent` permission, and asking behind `agent.ask`. Every run
is recorded in `agent_runs`, readable by any member of the server, because a community paying for
the key should be able to see what its agent has been asked.

### Deploying it

```bash
supabase link --project-ref iihhokxuotokipksmqvw
supabase secrets set GOOGLE_API_KEY=...
supabase functions deploy agent
```

JWT verification is left on: the function has no meaning without a caller to act as.

## Database

The schema lives in `supabase/migrations`, applied in filename order. The permission model is
enforced there as well as in the client: `has_server_permission()` resolves a member's permissions
the same way `src/state/permissions.ts` does, and every policy is written against it, so a control
the interface hides is also one the database refuses.

### Launch waitlist

The public landing-page forms submit to `supabase/functions/waitlist`. Valid emails are stored in
`launch_waitlist`; browser roles have no direct access to that table. The function normalises and
deduplicates addresses, keeps campaign attribution, uses a honeypot and applies a per-request-source
rate limit. Aggregate totals appear in the owner-only Saibi control center.

Deploy the public endpoint with:

```bash
supabase secrets set WAITLIST_HASH_SALT=YOUR_LONG_RANDOM_VALUE
supabase functions deploy waitlist --no-verify-jwt --use-api
```

Saibi can collect interest before an email provider is ready. To forward new signups to a Loops
newsletter form, create the form in Loops and add its generated endpoint. A mailing-list ID is
optional:

```bash
supabase secrets set \
  LOOPS_FORM_ENDPOINT=https://app.loops.so/api/newsletter-form/YOUR_FORM_ID \
  LOOPS_MAILING_LIST_ID=YOUR_OPTIONAL_MAILING_LIST_ID
supabase functions deploy waitlist --no-verify-jwt --use-api
```

Enable double opt-in on the Loops form before launch. Addresses collected before Loops is connected
remain in Supabase and can be exported from the project dashboard for the initial import.

## Component structure

```
src/
  types/domain.ts        The whole domain model in one file: members, roles, permissions, spaces,
                         messages, support threads, repositories, events, live rooms, cosmetics,
                         themes and the reputation ledger.

  data/                  Typed fixtures. One file per concern. This is the only place inventing
                         content; nothing below it knows the data is fake.

  adapters/              Every boundary that would be a network call. Each is an interface plus an
                         in-memory implementation, and MOCK_BOUNDARIES is the machine-readable
                         list the in-app dialog and the section below both read.

  state/
    appState.ts          AppState, Action, initialState and the reducer. Pure, no React.
    selectors.ts         Derived reads over state.
    permissions.ts       Role resolution and the two-pass server-then-space permission model.
    reputation.ts        Pool splitting, agent-correction bonuses, who may accept a solution.
    store.tsx            The provider, the useStore hook, and live community hydrate.

  hooks/
    usePermissions.ts    Permissions for the signed-in member, honouring the View-as preview.
    useTheme.ts          Writes the active theme's tokens to the document, filtered.

  lib/
    highlight.ts         Prism wrapper that returns one highlighted string per line.
    richText.tsx         Message formatting as React nodes; message text never becomes markup.
    time.ts              Date and time formatting against a fixed "now".

  components/
    shell/               ServerRail, SpaceSidebar, SpaceHeader, RightPanel, CommandSearch, Toasts.
    menu/                The context-menu provider, its item types, and one builder per surface.
    chat/                ChatSpace, MessageRow, Composer, MemberList.
    forum/               ForumSpace, QuestionThread, KnowledgeSpace.
    repo/                CodeBlock, RepoCard, RepositorySpace.
    events/              EventCard, EventSpace, ChapterSpace, ProjectSpace.
    live/                LiveSpace.
    profile/             MemberPopover (the compact card), ProfileModal (the full profile).
    cosmetics/           CosmeticBanner, InventoryModal and the studio.
    settings/            ServerSettingsModal, plus the boundaries, shortcuts and permission dialogs.
    ui/                  Avatar, Button, IconButton, RoleBadge, ReputationBadge, Chip, Modal, Tabs,
                         EmptyState, Skeleton.

  styles/
    tokens.css           Structure (radii, spacing, type, motion) plus the fallback colour layer.
    global.css           Reset, focus treatment, scrollbars, reduced-motion.
```

Three conventions hold the thing together:

*One switch decides the space.* `SpaceBody` in `App.tsx` maps a space type to a component. Adding a
space type is adding a case and a component, never a flag inside an existing view.

*Colour is only ever a token.* No component hard-codes a colour except the fixed brand values.
That is what lets a server theme recolour the entire application, code blocks included.

*Repositories are objects, not spaces.* `RepoCard` renders a repository identically inside a
message, on a profile, in a project, in an event and at the head of a repository space. The canvas
leaves "space or attachable object" undecided; this keeps the answer a data change.

## Mocked boundaries

Everything below is local state or a fixture behind a typed adapter. The same list is available in
the app: right-click your own name in the identity bar and choose "What is mocked in this prototype". Both are generated from `MOCK_BOUNDARIES` in `src/adapters/index.ts`.

| Boundary | Today | Needs |
| --- | --- | --- |
| Authentication and identity | GitHub OAuth through Supabase Auth. The signed-in member is the `profiles` row. | Already live. |
| Servers, spaces and membership | Loaded from Supabase after login. | Already live. Roles still need a table if servers grow past owner-only. |
| Message delivery and presence | Chat send inserts into Supabase and fans out over Realtime. Presence is still a fixed field. | A presence channel, plus edit/delete/typing/read state. |
| Support agent | Live. One agent per server, `gemini-3.8-flash` behind a Supabase Edge Function, answering from that server's approved knowledge base and nothing else. Always labelled, cites what it used, declines below the server's confidence floor, never self-accepting. | Live. Retrieval is keyword overlap rather than embeddings, which a large knowledge base would outgrow. |
| Repository data | Live for reading. A repository space links to a real GitHub repository; issues, pull requests, the head commit, the readme and a few source files are read from the GitHub API on open. Card counts are a cache refreshed by Sync. | A server-side cache in front of the same API, so a busy server shares one rate limit rather than one per member. Writing anything back needs a token this client will never hold. |
| Direct messages | Live. Conversations are their own object with their own membership and read state, under no server. | Live. Typing indicators and per-conversation notification settings are the gaps. |
| Audio and video rooms | Room state, participants and mute flags are local. No media is captured. | A WebRTC SFU plus signalling; open and close stays a permissioned server call. |
| Reputation and role grants | Awards mutate local state and append to an in-memory ledger. | A server-authoritative ledger. Award and threshold evaluation must not be client-trusted. |
| Knowledge base promotion | Promotion appends an article locally, always as an explicit moderator action. | A content service with revisions and an audit trail of who promoted what. |
| Events, chapters and approval | RSVP and approval mutate local state. | An events service with capacity, waitlist promotion and an approval queue. |
| Cosmetic purchase and inventory | Acquiring a cosmetic flips an `owned` flag. No money moves. | A payment provider plus an entitlement service; entitlements are global to the member. |
| File and image upload | No file leaves the page; attachment affordances render but do not transfer. | Signed direct-to-storage uploads with server-side scanning before an attachment is visible. |
| Search | Substring matching over the loaded fixtures. | A search service indexing messages, questions, articles, repositories, events and people. |

Two of these carry a design constraint rather than only an implementation gap. Reputation awards and
role thresholds are computed in the client here purely so the prototype can demonstrate them; they
must move server-side before anything real depends on them. And knowledge base promotion must stay
an explicit human action on the server too, not only in the interface.

## Decisions taken from the canvas

Confirmed items were treated as requirements. Where the canvas records an open question, the
prototype takes the cheapest reversible option and says so in the code.

| Open question | What the prototype does |
| --- | --- |
| Is a repository a space, or an object attachable to many things? | Both stay possible. A repository is its own object; spaces hold a `repositoryId`, and `RepositoryLink` attaches one to a server, space, profile, project or event. |
| Support agent response timing | The agent answers immediately, labels itself, states a confidence level and never self-accepts. Timing is one adapter away from any other policy. |
| Web or desktop first | Desktop-first layout, web implementation, no architectural choice that blocks a wrapper later. |
| Product account integration | Not represented. Nothing in the model prevents it. |

Confirmed decisions that shaped the build: identity is global while reputation is per-server;
reputation can be split across several answers; there are no public downvotes; promotion into the
knowledge base is never automatic; members do not follow spaces separately; unread state is shown
with ordinary indicators rather than a summary; permissions inherit from the server with a
space-level override; rooms are opened and closed by permitted roles; only the highest role shows
beside a name; roles and reputation stay visually separate; themes and cosmetics are constrained
templates rather than free CSS; and there are no message effects.

## Accessibility

- Every interactive element is a real control with an accessible name, and focus is visible
  everywhere (`:focus-visible`, 2px accent ring).
- The context menu is reachable from the keyboard two ways: the `contextmenu` event that the Menu
  key and <kbd>Shift</kbd>+<kbd>F10</kbd> produce opens it on the focused element, and every message
  also carries a **More actions** button in the tab order that opens the same menu. Arrow keys,
  <kbd>Home</kbd> and <kbd>End</kbd> move within it; disabled items explain why they are disabled
  rather than vanishing. Code-line actions hang off a real button in the gutter.
- Native menus survive in text inputs, links and images, so copy, paste, spelling and
  assistive-technology actions are never removed.
- Dialogs trap focus, close on <kbd>Esc</kbd>, and return focus to their opener.
- Unread is carried by a dot as well as by weight; presence is carried by shape as well as colour.
- Colour contrast is enforced by a test, not by review: `src/__tests__/theme.test.ts` fails the
  build if any theme drops body text, muted text, accent text, a button label or a code token below
  WCAG AA on its own surface.
- All motion is CSS-only and collapses under `prefers-reduced-motion: reduce`.

## Tests

```
npm run test
```

Tests cover permission inheritance, reputation splitting, the reducer, live-data mappers, and theme contrast. They cover the parts where a mistake would be invisible in a
screenshot: permission inheritance and space overrides, reputation splitting and rounding, who may
accept a solution, the reducer's award and promotion behaviour, live-room lifecycle, the theme
sandbox rejecting anything that is not a colour, per-theme contrast ratios, and the syntax
highlighter's line splitting.

`npm run check` runs lint, tests and the build together.

There is also a browser check for the accessibility claims above, run against the production build:

```bash
npm run build && npm run preview &
npm run a11y
```

It asserts that the context menu opens from a keyboard-produced `contextmenu` event and from the
tab-order button, that arrow keys move within it, that <kbd>Esc</kbd> closes it, that right-clicking
a text input keeps the browser's own menu, that every button has an accessible name, that the focus
ring is drawn, that dialogs are labelled and modal, and that transitions collapse under
`prefers-reduced-motion`.

## Screenshots

Regenerate with the production build served locally:

```bash
npm run build && npm run preview &
npm run screenshots
```

`docs/screenshots/` holds the principal states: the shell, the forum, a support thread, the
reputation split, an awarded thread, the knowledge base, a repository, issues, events, a chapter, an
open and a closed room, a project, the context menu, the theme library, the light theme, the
cosmetic studio, a compact profile card, and the layout at a narrow desktop width.

## What is deliberately not here

Server discovery, notification settings, typing indicators, the connector, host and
insights agents, and any mobile navigation. The canvas describes all of them; none is needed to
judge whether this shape works.

## Server GitHub integration

GitHub sign-in and server repository access are separate. The **Saibi Community**
GitHub App is owned by the personal `UppercutLabs` account. Server owners connect
it in **Server settings → Integrations → Connect GitHub**, choose repositories
and authorise their GitHub identity. Only repositories that installer administers
are authorised for the server. Attach an authorised repository to a Repository
space in Integrations or through that space's **Link a repository** dialog.

Installation tokens are created on the backend for each request and restricted
to the requested repository; they do not depend on a browser's GitHub login token.
Private source requires `manage.server` or the new **Read private repository
content** role permission, alongside access to the repository space. Repository
names/links are metadata visible through linked spaces; owners should make the
space private if its existence or discussion is confidential too.

Update authors can attach up to ten releases, merged pull requests or commits,
edit their public titles, and review their cards. Private change cards require
an explicit acknowledgement before saving. Only titles, links, kind and a private
source flag are copied to an update; code and raw PR/commit bodies are not copied.
The picker fetches the latest 50 entries of each type (merged PRs are filtered
from the latest 50 closed PRs). Webhooks invalidate the last-checked timestamp;
they never automatically publish updates. Adding repositories on GitHub requires
reconnecting from Saibi to verify the installer's access to the new selections.

Backend deployment:

```sh
supabase db push
supabase functions deploy github --no-verify-jwt --use-api
```

The function validates Saibi sessions itself; its callback uses one-use state
and PKCE, and its webhook checks GitHub's HMAC signature. Installation bindings
and pending OAuth states are service-role-only tables. Required Supabase secrets:
`GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_CLIENT_ID`,
`GITHUB_APP_CLIENT_SECRET`, `GITHUB_APP_PRIVATE_KEY` (PKCS8 PEM),
`GITHUB_WEBHOOK_SECRET`, and `SAIBI_SITE_URL`.

`scripts/register-github-app.mjs` is a one-time manifest registration helper for
a new environment. It saves credentials in ignored `.github-app.env.local`
(mode 0600) and uploads them to Supabase without printing them. Do not rerun it
to reconnect a server or create a duplicate production app. GitHub permissions
are read-only contents, metadata, issues and pull requests; events are push,
pull request and release, plus GitHub's installation lifecycle events.
