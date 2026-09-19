import { useEffect, useState } from 'react';
import { ArrowLeftIcon, ArrowUpRightIcon } from '@phosphor-icons/react';
import { Brand } from './Brand';
import './marketing.css';

const sections = [
  { id: 'intro', label: 'Overview' },
  { id: 'conventions', label: 'Naming' },
  { id: 'graph', label: 'Core graph' },
  { id: 'tables', label: 'Tables' },
  { id: 'space-types', label: 'Space types' },
  { id: 'permissions', label: 'Permissions' },
  { id: 'content', label: 'Content by type' },
  { id: 'spaces-library', label: 'Spaces Library' },
  { id: 'sdk', label: 'SDK principles' },
] as const;

function Col({ children }: { children: string }) {
  return <code className="docs__col">{children}</code>;
}

function Table({
  name,
  purpose,
  rows,
}: {
  name: string;
  purpose: string;
  rows: [string, string, string][];
}) {
  return (
    <div className="docs__table-wrap">
      <h3>
        <Col>{name}</Col>
      </h3>
      <p className="docs__table-purpose">{purpose}</p>
      <div className="docs__table-scroll">
        <table className="docs__table">
          <thead>
            <tr>
              <th>Column</th>
              <th>Type</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([col, typ, note]) => (
              <tr key={col}>
                <td>
                  <Col>{col}</Col>
                </td>
                <td>
                  <code>{typ}</code>
                </td>
                <td>{note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function DocsPage() {
  const [active, setActive] = useState<string>('intro');

  useEffect(() => {
    const nodes = sections
      .map((s) => document.getElementById(s.id))
      .filter((n): n is HTMLElement => Boolean(n));
    if (!nodes.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target?.id) setActive(visible.target.id);
      },
      { rootMargin: '-20% 0px -55% 0px', threshold: [0.1, 0.4, 0.7] },
    );
    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="marketing docs" data-motion="off">
      <a className="marketing__skip" href="#main">
        Skip to content
      </a>
      <header className="marketing__header wrap">
        <Brand />
        <nav className="marketing__nav" aria-label="Docs navigation">
          <a href="/">Product</a>
          <a href="/docs" aria-current="page">
            Docs
          </a>
        </nav>
        <div className="marketing__nav-actions">
          <a className="m-button m-button--small m-button--white" href="/login">
            Log in
            <ArrowUpRightIcon size={16} />
          </a>
        </div>
      </header>

      <main id="main" className="docs__shell wrap">
        <aside className="docs__toc" aria-label="On this page">
          <p className="docs__toc-label">On this page</p>
          <ul>
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className={active === s.id ? 'is-active' : undefined}>
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </aside>

        <article className="docs__content">
          <p className="m-eyebrow">Developer docs · live schema</p>
          <h1>Build on Saibi</h1>
          <p className="docs__lede">
            Reference for how Saibi stores community data today — table names, columns, space{' '}
            <Col>type</Col> values, and permission keys — so you know what to call when reading the
            API or designing a custom space. Source of truth: Supabase migrations in the Saibi
            repo (project <Col>iihhokxuotokipksmqvw</Col>).
          </p>

          <section id="intro">
            <h2>Overview</h2>
            <p>
              A <strong>server</strong> is a community. It owns <strong>categories</strong>,{' '}
              <strong>spaces</strong>, <strong>memberships</strong>, <strong>roles</strong>, and
              typed content (messages, forum threads, knowledge, repos, events, …). The client maps
              Postgres rows (snake_case) into domain objects (camelCase) in{' '}
              <Col>src/adapters/communityMap.ts</Col>.
            </p>
            <div className="docs__callout">
              <strong>Custom Spaces developer preview.</strong> A custom space is a complete,
              versioned web app plus isolated JSON records. Developers work through Saibi MCP.
              App code runs in an opaque-origin sandbox and uses the Saibi bridge instead of raw
              database credentials.
            </div>
          </section>

          <section id="conventions">
            <h2>Naming</h2>
            <ul className="docs__plain-list">
              <li>
                <strong>Database</strong> — snake_case tables and columns (
                <Col>server_id</Col>, <Col>permission_overrides</Col>).
              </li>
              <li>
                <strong>Client domain</strong> — camelCase (
                <Col>serverId</Col>, <Col>permissionOverrides</Col>) in{' '}
                <Col>src/types/domain.ts</Col>.
              </li>
              <li>
                <strong>IDs</strong> — UUIDs everywhere (<Col>gen_random_uuid()</Col>), except auth
                user id which is also the <Col>profiles.id</Col>.
              </li>
              <li>
                <strong>Permissions</strong> — dotted strings stored as <Col>text[]</Col> on roles,
                e.g. <Col>message.send</Col>, <Col>space.view</Col>.
              </li>
            </ul>
          </section>

          <section id="graph">
            <h2>Core graph</h2>
            <pre className="docs__pre">{`auth.users
   └── profiles (1:1, id = auth.users.id)
         ├── owns → servers
         └── memberships ←→ servers
                ├── server_categories
                │      └── spaces (type, permission_overrides, …)
                │             ├── messages          (chat / general posts)
                │             ├── support_questions  (forum)
                │             │      └── support_answers
                │             ├── live_rooms         (audio / video)
                │             └── → repositories / chapters / projects (FKs)
                ├── roles + member_roles
                ├── knowledge_articles
                ├── events, projects, repositories, …
                └── server_agents`}</pre>
            <p>
              Sidebar order: categories by <Col>position</Col>, spaces by <Col>position</Col> within
              a category (<Col>category_id</Col> may be null for uncategorised).
            </p>
          </section>

          <section id="tables">
            <h2>Tables</h2>
            <p>
              Columns below match the live schema. Optional / later columns are marked. Not every
              satellite table is listed — focus is what a space author or integrator must know.
            </p>

            <Table
              name="profiles"
              purpose="Global member identity. One row per auth user."
              rows={[
                ['id', 'uuid PK', 'References auth.users(id)'],
                ['handle', 'text', 'Optional @handle'],
                ['display_name', 'text', 'Required display name'],
                ['avatar_url', 'text', 'Optional'],
                ['bio', 'text', 'Optional'],
                ['pronouns', 'text', 'Optional (branding migration)'],
                ['location', 'text', 'Optional'],
                ['showcase_stamp_ids', 'uuid[]', 'Passport showcase'],
                ['created_at / updated_at', 'timestamptz', ''],
              ]}
            />

            <Table
              name="servers"
              purpose="A community. Owner creates; members join via memberships / invites."
              rows={[
                ['id', 'uuid PK', ''],
                ['name', 'text', ''],
                ['tag', 'text', 'Short tag / slug-like label'],
                ['description', 'text', "Default ''"],
                ['icon_color', 'text', "Default '#ef143e'"],
                ['icon_url / banner_url', 'text', 'Branding uploads'],
                ['banner_from / banner_to', 'text', 'Gradient stops'],
                ['owner_id', 'uuid', '→ profiles'],
                ['active_theme_id', 'text', "Default 'theme-ember'"],
                [
                  'terminology',
                  'jsonb',
                  'space / member / reputation labels for the UI',
                ],
                ['created_at', 'timestamptz', ''],
              ]}
            />

            <Table
              name="server_categories"
              purpose="Sidebar folders that group spaces."
              rows={[
                ['id', 'uuid PK', ''],
                ['server_id', 'uuid', '→ servers, cascade'],
                ['name', 'text', ''],
                ['position', 'integer', 'Sort order'],
              ]}
            />

            <Table
              name="spaces"
              purpose="Sidebar entry + workspace surface. type selects first-party UI."
              rows={[
                ['id', 'uuid PK', ''],
                ['server_id', 'uuid', '→ servers, cascade'],
                ['category_id', 'uuid?', '→ server_categories, set null'],
                [
                  'type',
                  'text',
                  'chat | forum | knowledge | repository | project | event | chapter | audio | video',
                ],
                ['name', 'text', 'Sidebar label'],
                ['topic', 'text', 'Optional description / topic line'],
                ['position', 'integer', 'Order in category'],
                [
                  'permission_overrides',
                  'jsonb',
                  "Sparse array of { permission, roleId, effect }. [] = inherit server roles",
                ],
                ['archived', 'boolean', 'Soft-archive; default false'],
                ['repository_id', 'uuid?', '→ repositories when type=repository'],
                ['chapter_id', 'uuid?', '→ chapters for event/chapter spaces'],
                ['created_at', 'timestamptz', ''],
              ]}
            />

            <Table
              name="memberships"
              purpose="Server membership + reputation score."
              rows={[
                ['server_id', 'uuid', 'PK part → servers'],
                ['user_id', 'uuid', 'PK part → profiles'],
                ['reputation', 'integer', 'Default 0; unlocks threshold roles'],
                ['joined_at', 'timestamptz', ''],
              ]}
            />

            <Table
              name="roles"
              purpose="Permission bundles. Exactly one is_default role per server."
              rows={[
                ['id', 'uuid PK', ''],
                ['server_id', 'uuid', '→ servers'],
                ['name', 'text', ''],
                ['color / color_secondary', 'text?', 'Role colour styling'],
                ['style', 'text', 'flat | gradient | iridescent | chrome | foil | prism | holographic'],
                ['rank', 'integer', 'Lower = higher in hierarchy (0 is top)'],
                ['permissions', 'text[]', 'PermissionKey strings'],
                ['reputation_threshold', 'integer?', 'Auto-held when membership.reputation ≥'],
                ['earned_by', 'text?', 'Copy for how the role is earned'],
                ['hoisted', 'boolean', 'Separate in member list'],
                ['is_default', 'boolean', 'Granted on join; unique per server'],
              ]}
            />

            <Table
              name="member_roles"
              purpose="Explicit role grants (threshold roles need no row)."
              rows={[
                ['role_id', 'uuid', 'PK part → roles'],
                ['user_id', 'uuid', 'PK part → profiles'],
                ['server_id', 'uuid', 'Denormalised server'],
                ['granted_at', 'timestamptz', ''],
              ]}
            />

            <Table
              name="messages"
              purpose="Posts in a space XOR a DM/group conversation (exactly one of space_id / conversation_id)."
              rows={[
                ['id', 'uuid PK', ''],
                ['space_id', 'uuid?', '→ spaces; null for DMs'],
                ['conversation_id', 'uuid?', '→ conversations; null for server posts'],
                ['author_id', 'uuid?', 'Null when is_agent'],
                ['body', 'text', 'Markdown / plain body'],
                ['reply_to_id', 'uuid?', '→ messages'],
                ['sent_at', 'timestamptz', ''],
                ['edited_at', 'timestamptz?', ''],
                ['pinned', 'boolean', ''],
                ['is_agent', 'boolean', 'Server agent authored'],
                ['agent_confidence', 'text?', ''],
                ['source_article_ids', 'uuid[]', 'KB articles the agent cited'],
              ]}
            />

            <div className="docs__callout docs__callout--muted">
              Related: <Col>message_reactions</Col>, <Col>message_reps</Col> (+rep),{' '}
              <Col>space_reads</Col> (unread), <Col>conversations</Col> /{' '}
              <Col>conversation_members</Col> (DMs). Realtime publication includes{' '}
              <Col>messages</Col>.
            </div>
          </section>

          <section id="space-types">
            <h2>Space types</h2>
            <p>
              <Col>spaces.type</Col> is free text in Postgres; the client only treats these as
              first-party (<Col>SpaceType</Col> in domain + <Col>SPACE_TYPES</Col> in communityMap).
              Unknown values fall back to <Col>chat</Col> in the mapper.
            </p>
            <div className="docs__table-scroll">
              <table className="docs__table">
                <thead>
                  <tr>
                    <th>type</th>
                    <th>Main pane</th>
                    <th>Primary data</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['chat', 'Message timeline', 'messages where space_id = space'],
                    ['forum', 'Q&A threads', 'support_questions + support_answers'],
                    ['knowledge', 'Approved articles', 'knowledge_articles (server-scoped)'],
                    ['repository', 'Repo presentation', 'spaces.repository_id → repositories'],
                    ['project', 'Project board', 'projects (+ optional projects.space_id)'],
                    ['event', 'Event detail / RSVP', 'events (+ event_attendees)'],
                    ['chapter', 'Chapter home', 'chapters (+ chapter_ambassadors)'],
                    ['audio', 'Live audio room', 'live_rooms + live_participants'],
                    ['video', 'Live video room', 'same live_* tables'],
                    ['custom', 'Manifest-driven cards, table or feed', 'custom_space_installs + custom_space_records'],
                  ].map(([t, pane, data]) => (
                    <tr key={t}>
                      <td>
                        <Col>{t}</Col>
                      </td>
                      <td>{pane}</td>
                      <td>{data}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              UI switches on <Col>space.type</Col> in <Col>Workspace</Col> /{' '}
              <Col>RightPanel</Col>. The sidebar itself is type-agnostic: it only needs id, name,
              type (for icon), unread, and category.
            </p>
          </section>

          <section id="permissions">
            <h2>Permissions</h2>
            <p>
              Server baseline = union of held roles (<Col>member_roles</Col> + reputation-threshold
              roles). Owner always has everything. Per-space overrides live on{' '}
              <Col>spaces.permission_overrides</Col> as JSON:
            </p>
            <pre className="docs__pre">{`{
  "permission": "space.view",
  "roleId": null,   // null = @everyone
  "effect": "deny"  // "allow" | "deny"
}`}</pre>
            <p>
              Resolution (SQL <Col>has_space_permission</Col> and client{' '}
              <Col>resolvePermissions</Col>): start from server grants, apply @everyone overrides,
              then role overrides weakest→strongest by role <Col>rank</Col>. Owner cannot be locked
              out.
            </p>
            <p>
              Visibility triad for a role in a space:
            </p>
            <ul className="docs__plain-list">
              <li>
                <strong>No access</strong> — deny <Col>space.view</Col>
              </li>
              <li>
                <strong>Read only</strong> — allow <Col>space.view</Col>, deny{' '}
                <Col>message.send</Col>
              </li>
              <li>
                <strong>Read/write</strong> — allow both
              </li>
            </ul>
            <p>Permission keys currently in domain:</p>
            <pre className="docs__pre">{`manage.server | manage.branding | manage.spaces | manage.categories
manage.roles | manage.theme | manage.invites | manage.cosmetics
manage.terminology | manage.agent
moderate.messages | moderate.members | moderate.nicknames
moderate.kick | moderate.ban
space.view
message.send | message.attach | message.embed | message.react
message.pin | message.mentionEveryone
knowledge.promote | knowledge.edit | solution.markAny | agent.ask
events.propose | events.approve | events.manageHosts | events.checkIn
live.connect | live.speak | live.video | live.openRoom | live.moderate
repo.link | repo.comment
reputation.award`}</pre>
            <p>
              Helper <Col>set_space_private(space_id, role_ids[])</Col> rewrites{' '}
              <Col>space.view</Col> overrides: deny @everyone, allow listed roles.
            </p>
          </section>

          <section id="content">
            <h2>Content by type</h2>

            <h3>Forum</h3>
            <Table
              name="support_questions"
              purpose="Forum thread. Scoped to a forum space (and server_id on later migrations)."
              rows={[
                ['id', 'uuid PK', ''],
                ['space_id', 'uuid', '→ spaces'],
                ['author_id', 'uuid', '→ profiles'],
                ['title', 'text', ''],
                ['body', 'text', ''],
                ['created_at', 'timestamptz', ''],
              ]}
            />
            <Table
              name="support_answers"
              purpose="Replies; agent answers are labelled and cannot self-accept as solution."
              rows={[
                ['id', 'uuid PK', ''],
                ['question_id', 'uuid', '→ support_questions'],
                ['author_id', 'uuid?', 'Null for agent'],
                ['body', 'text', ''],
                ['is_agent', 'boolean', ''],
                ['marked_as_solution', 'boolean', ''],
                ['created_at', 'timestamptz', ''],
              ]}
            />

            <h3>Knowledge</h3>
            <Table
              name="knowledge_articles"
              purpose="Approved KB. Server-scoped (not per-space row); UI opens in knowledge spaces."
              rows={[
                ['id', 'uuid PK', ''],
                ['server_id', 'uuid', '→ servers'],
                ['title', 'text', ''],
                ['body', 'text', 'Markdown'],
                ['promoted_from_answer_id', 'uuid?', 'From support loop'],
                ['promoted_by', 'uuid?', '→ profiles'],
                ['created_at', 'timestamptz', ''],
              ]}
            />

            <h3>Repositories</h3>
            <Table
              name="repositories"
              purpose="GitHub-shaped community object. Linked via spaces.repository_id and/or repository_links."
              rows={[
                ['id', 'uuid PK', ''],
                ['server_id', 'uuid', ''],
                ['owner / name', 'text', 'GitHub owner/repo; unique per server'],
                ['description', 'text', ''],
                ['language / language_color', 'text', ''],
                ['default_branch', 'text', "Default 'main'"],
                ['topics', 'text[]', ''],
                ['readme_excerpt', 'text', ''],
                ['stars / forks / open_issues / open_pull_requests', 'integer', 'Cached sync'],
                ['linked_by', 'uuid?', ''],
                ['synced_at', 'timestamptz?', ''],
              ]}
            />
            <p>
              <Col>repository_links</Col>: (<Col>repository_id</Col>, <Col>target_type</Col>,{' '}
              <Col>target_id</Col>) where <Col>target_type</Col> ∈ server | space | profile |
              project | event.
            </p>

            <h3>Events &amp; chapters</h3>
            <p>
              <Col>events</Col> — <Col>proposal_status</Col> ∈ draft | awaiting-approval | approved
              | declined; <Col>blueprint</Col> ∈ run-club | build-night | breakfast | coworking |
              talk. RSVPs in <Col>event_attendees.state</Col> ∈ going | waitlisted | not-going.
            </p>
            <p>
              <Col>chapters</Col> — city/country IRL nodes; optional <Col>space_id</Col>. Ambassadors
              in <Col>chapter_ambassadors</Col>.
            </p>

            <h3>Projects</h3>
            <p>
              <Col>projects</Col> — <Col>status</Col>, <Col>milestones</Col> jsonb,{' '}
              <Col>open_roles</Col> text[], optional <Col>space_id</Col>. Members in{' '}
              <Col>project_members</Col>.
            </p>

            <h3>Live audio / video</h3>
            <p>
              <Col>live_rooms</Col> tied to a space; <Col>live_participants</Col> for who is
              connected. Permissions <Col>live.*</Col> gate connect / speak / video / open / moderate.
            </p>

            <h3>Agent</h3>
            <p>
              One <Col>server_agents</Col> row per server (KB-grounded support). Runs logged in{' '}
              <Col>agent_runs</Col>. Chat replies are ordinary <Col>messages</Col> with{' '}
              <Col>is_agent = true</Col>.
            </p>
            <p>
              Sib runs on Jev alone. Jev returns bounded decisions for intent, answerability, safety,
              complexity, space matching and article relevance; it never writes prose. Saibi renders
              the visible response from trusted templates and verbatim excerpts from approved
              knowledge-base articles. If no approved source supports a request, Sib hands it to a
              person instead of guessing. Provider keys remain inside the Edge Function.
            </p>
          </section>

          <section id="spaces-library">
            <h2>Custom Spaces &amp; the library</h2>
            <p>Choose <strong>New space → Browse the Custom Space Library</strong> to install an
              app reviewed by Saibi. Each installation starts unpublished, with empty records and
              fresh settings. Finish its setup in Developer tools, preview it, then publish.</p>
            <p>To share an app you built, open <strong>Developer tools → Submit this app to the library</strong>.
              Publish and test it in your own server first. Each submitted version is fixed until
              Saibi staff approve or request changes. New versions need a new review and never update
              another server automatically. Review feedback appears under <strong>My submissions</strong>.</p>
            <p>Only app code, record field definitions, setup field definitions and declared capabilities
              are packaged. Records, entered settings, developer briefs, member identities, credentials
              and integration connections are not copied. Remove hardcoded server-specific data from
              your source before submitting; staff inspect source as well as the automated checks.</p>
            <h3>Settings for each installation</h3>
            <p>Declare up to twelve text or HTTPS URL fields under <strong>Developer tools →
              Settings for this installation → Developer: declare setup fields</strong>. Definitions
              have no default values. Each server fills in its own values; required fields must be
              completed before publication. These values are visible to people using the space.</p>
            <p><strong>API keys and other secrets are not supported.</strong> The current sandbox has
              no external network access. Never put credentials in app code, records or setup fields.
              External integrations will need a separate server-side connection owned by each server.</p>
            <pre className="docs__code">{`// In a space.sync handler, use this installation’s values:
const projectUrl = message.payload.configuration.project_url ?? '';
// Show setup guidance when a value is missing; never fall back to a source server’s value.`}</pre>
            <h3>Build with your development agent</h3>
            <p>
              Owners create a <Col>custom</Col> space from the normal New space picker. Saibi
              creates the space and its install atomically, then generates a bootstrap prompt tied
              to the exact <Col>server_id</Col> and <Col>space_id</Col>.
            </p>
            <ul className="docs__plain-list">
              <li>
                Connect an MCP client to the generated, space-scoped Edge Function URL and complete
                browser OAuth. Prompts never contain credentials.
              </li>
              <li>
                Call <Col>saibi_get_space_context</Col> first and verify both IDs before doing work.
              </li>
              <li>
                Call <Col>saibi_get_space_manifest</Col>, then use{' '}
                <Col>saibi_update_space_manifest</Col> to upload a self-contained HTML, CSS and
                JavaScript app. The app fills the space canvas when published.
              </li>
              <li>
                Read and change data with <Col>saibi_list_records</Col>,{' '}
                <Col>saibi_upsert_record</Col> and <Col>saibi_delete_record</Col>. Stable{' '}
                <Col>external_key</Col> values make retries idempotent.
              </li>
              <li>
                Exercise every interactive path in the unpublished preview, then call{' '}
                <Col>saibi_publish_space</Col> after explicit owner approval. Call{' '}
                <Col>saibi_unpublish_space</Col> to take it offline without losing its app or data.
                Open Saibi clients update over Realtime without a refresh.
              </li>
            </ul>
            <p>
              Custom spaces have two reversible states: <Col>published</Col> fills the channel with
              the app, while <Col>unpublished</Col> shows members an Under Construction screen.
              Owners can still open developer tools and preview the unpublished app before launch.
            </p>
            <p>
              The API is the durable contract; MCP is a focused adapter for agents. Supabase owns
              identity, RLS, manifests and records. The Cloudflare gateway remains stateless and
              grants only the tools and capabilities approved for the install.
            </p>

            <h3>Manifest v2</h3>
            <pre className="docs__pre">{`{
  "schemaVersion": 2,
  "app": {
    "kind": "sandboxed-app",
    "bridgeVersion": 1,
    "document": "<!doctype html><html>...</html>",
    "permissions": [
      "records.read",
      "records.write.own",
      "viewer.read",
      "toast.show"
    ]
  },
  "recordTypes": [{
    "name": "vote",
    "label": "Vote",
    "fields": [
      { "name": "pollKey", "type": "text", "required": true },
      { "name": "choice", "type": "text", "required": true }
    ]
  }],
  "capabilities": ["records.read", "records.write"]
}`}</pre>

            <h3>App bridge</h3>
            <p>
              The sandbox has no direct network access. It receives live state from the parent and
              sends typed requests back. Every write is validated by Saibi and Supabase RLS.
            </p>
            <pre className="docs__pre">{`const pending = new Map();

window.addEventListener('message', (event) => {
  const message = event.data;
  if (message?.source !== 'saibi.host') return;
  if (message.type === 'space.sync') render(message.payload);
  if (message.type === 'response') {
    pending.get(message.requestId)?.(message);
    pending.delete(message.requestId);
  }
});

window.parent.postMessage({
  source: 'saibi.custom-space',
  type: 'ready'
}, '*');

function request(type, payload) {
  const requestId = crypto.randomUUID();
  const promise = new Promise(resolve => pending.set(requestId, resolve));
  window.parent.postMessage({
    source: 'saibi.custom-space', type, requestId, payload
  }, '*');
  return promise;
}

// The host prefixes the key with the signed-in member id.
await request('records.upsert', {
  recordType: 'vote',
  key: 'vote:weekly-poll',
  data: { pollKey: 'weekly-poll', choice: 'option-a' }
});

await request('records.delete', { key: 'vote:weekly-poll' });

window.parent.postMessage({
  source: 'saibi.custom-space',
  type: 'toast.show',
  payload: { title: 'Vote saved', tone: 'success' }
}, '*');`}</pre>

            <p>
              <Col>space.sync</Col> includes the space, published version, granted permissions,
              theme tokens, this installation’s non-secret configuration, the viewer when <Col>viewer.read</Col> is granted, and live records
              when <Col>records.read</Col> is granted. Each record includes its trusted creator and
              public actor profile so apps can render member names and avatars. Manifest v1 remains
              available as a compatibility fallback for simple cards, tables and feeds.
            </p>
          </section>

          <section id="sdk">
            <h2>SDK principles</h2>
            <ul className="docs__plain-list">
              <li>No service-role keys; no direct Postgres from extension code</li>
              <li>
                Typed reads/writes through Saibi APIs using the same names as above (
                <Col>space_id</Col>, <Col>server_id</Col>, permission keys)
              </li>
              <li>Sandboxed app documents with an explicit, typed Saibi bridge</li>
              <li>Declared capabilities reviewed before publishing</li>
              <li>Isolation per server install</li>
            </ul>
            <div className="docs__callout">
              Want early publisher access? Reach out via{' '}
              <a href="https://uppercutlabs.co.uk">Uppercut Labs</a>.
            </div>
          </section>

          <p className="docs__back">
            <a href="/">
              <ArrowLeftIcon size={18} />
              Back to Saibi
            </a>
          </p>
        </article>
      </main>

      <footer className="marketing__footer wrap docs__footer">
        <Brand />
        <p>A home for people who build.</p>
        <a href="/">Explore Saibi</a>
        <a href="/docs">Docs</a>
        <span>© {new Date().getFullYear()} Saibi</span>
      </footer>
    </div>
  );
}
