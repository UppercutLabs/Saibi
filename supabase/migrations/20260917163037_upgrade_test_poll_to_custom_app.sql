-- Turn the existing #Test proof into the first interactive Custom Space app.
-- This is a deliberate product fixture for the Saibi community itself.
do $$
declare
  v_space constant uuid := '72c298d5-8131-4c8f-a856-15f2eb71adea';
  v_document text := $app$
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Community poll</title>
  <style>
    :root {
      color-scheme: dark;
      font-family: ui-sans-serif, system-ui, sans-serif;
      --surface: #151720;
      --raised: #1b1e2a;
      --hover: #242838;
      --text: #f5f6fb;
      --secondary: #b1b6ca;
      --muted: #7e849b;
      --border: #2c3040;
      --accent: #5865f2;
      --accent-soft: rgb(88 101 242 / .16);
      --success: #35c98b;
    }
    * { box-sizing: border-box; }
    html, body { min-height: 100%; margin: 0; }
    body { background: var(--surface); color: var(--text); }
    button { font: inherit; }
    .app { min-height: 100vh; padding: clamp(24px, 5vw, 64px); }
    .poll { width: min(920px, 100%); margin: 0 auto; }
    .topline { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
    .status { display: inline-flex; align-items: center; gap: 8px; color: var(--success); font-size: 13px; font-weight: 700; }
    .status::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
    .count { color: var(--muted); font-size: 13px; font-variant-numeric: tabular-nums; }
    h1 { max-width: 780px; margin: 24px 0 10px; font-size: clamp(30px, 5vw, 52px); line-height: 1.06; letter-spacing: -.045em; }
    .summary { max-width: 680px; margin: 0; color: var(--secondary); font-size: 16px; line-height: 1.6; }
    .options { display: grid; gap: 12px; margin-top: 34px; }
    .option { position: relative; width: 100%; overflow: hidden; display: grid; grid-template-columns: 28px minmax(0, 1fr) auto; align-items: center; gap: 14px; min-height: 62px; padding: 14px 18px; text-align: left; color: var(--text); background: var(--raised); border: 1px solid var(--border); border-radius: 12px; cursor: pointer; isolation: isolate; transition: border-color 150ms ease, transform 150ms ease, background 150ms ease; }
    .option:hover:not(:disabled) { border-color: color-mix(in srgb, var(--accent) 70%, var(--border)); background: var(--hover); }
    .option:active:not(:disabled) { transform: translateY(1px); }
    .option:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .option:disabled { cursor: wait; opacity: .72; }
    .option__bar { position: absolute; z-index: -1; inset: 0 auto 0 0; width: var(--share); background: var(--accent-soft); transition: width 220ms ease; }
    .option__check { display: grid; place-items: center; width: 22px; height: 22px; border: 2px solid var(--muted); border-radius: 50%; }
    .option[data-selected='true'] { border-color: var(--accent); }
    .option[data-selected='true'] .option__check { border-color: var(--accent); background: var(--accent); }
    .option[data-selected='true'] .option__check::after { content: ''; width: 7px; height: 4px; border: solid white; border-width: 0 0 2px 2px; transform: rotate(-45deg) translateY(-1px); }
    .option__label { overflow-wrap: anywhere; font-weight: 650; }
    .option__votes { color: var(--secondary); font-size: 13px; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .voters { display: flex; align-items: center; gap: 12px; min-height: 36px; margin-top: 22px; color: var(--muted); font-size: 13px; }
    .avatars { display: flex; padding-left: 6px; }
    .avatar { display: grid; place-items: center; width: 30px; height: 30px; margin-left: -6px; overflow: hidden; border: 2px solid var(--surface); border-radius: 50%; background: var(--hover); color: var(--secondary); font-size: 10px; font-weight: 800; }
    .avatar img { width: 100%; height: 100%; object-fit: cover; }
    .notice { min-height: 22px; margin-top: 18px; color: var(--secondary); font-size: 13px; }
    .notice[data-error='true'] { color: #ff7b88; }
    .empty { display: grid; place-items: center; min-height: 60vh; color: var(--muted); text-align: center; }
    @media (max-width: 640px) {
      .app { padding: 24px 16px 40px; }
      .topline { align-items: flex-start; flex-direction: column; gap: 8px; }
      .option { grid-template-columns: 24px minmax(0, 1fr); }
      .option__votes { grid-column: 2; }
    }
    @media (prefers-reduced-motion: reduce) {
      .option, .option__bar { transition: none; }
    }
  </style>
</head>
<body>
  <main class="app"><div id="root" class="empty">Loading poll...</div></main>
  <script>
    const root = document.getElementById('root');
    const pending = new Map();
    let snapshot = null;
    let busy = false;

    const escapeHtml = (value) => String(value ?? '')
      .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;').replaceAll("'", '&#039;');

    function optionsFor(poll) {
      const value = poll?.data?.options;
      if (Array.isArray(value)) return value.map(String).filter(Boolean);
      return String(value ?? '').split(/\r?\n/).map(item => item.trim()).filter(Boolean);
    }

    function applyTheme(theme) {
      const map = {
        '--surface-content': '--surface', '--surface-raised': '--raised',
        '--surface-hover': '--hover', '--text-primary': '--text',
        '--text-secondary': '--secondary', '--text-muted': '--muted',
        '--border-subtle': '--border', '--accent': '--accent',
        '--accent-soft': '--accent-soft', '--success': '--success'
      };
      for (const [source, target] of Object.entries(map)) {
        if (theme?.[source]) document.documentElement.style.setProperty(target, theme[source]);
      }
      if (theme?.['--font-sans']) document.documentElement.style.fontFamily = theme['--font-sans'];
    }

    function uniqueVotes(records, pollKey) {
      const byMember = new Map();
      records.filter(record => record.recordType === 'vote' && record.data?.pollKey === pollKey)
        .sort((a, b) => String(a.updatedAt).localeCompare(String(b.updatedAt)))
        .forEach(record => record.createdBy && byMember.set(record.createdBy, record));
      return [...byMember.values()];
    }

    function render(payload) {
      snapshot = payload;
      applyTheme(payload.theme);
      const poll = payload.records.find(record => record.recordType === 'poll');
      if (!poll) {
        root.className = 'empty';
        root.textContent = 'This poll has not been configured yet.';
        return;
      }
      const pollKey = String(poll.data.pollKey || poll.externalKey || poll.id);
      const options = optionsFor(poll);
      const votes = uniqueVotes(payload.records, pollKey);
      const mine = votes.find(vote => vote.createdBy === payload.viewer?.id);
      const status = String(poll.data.status || 'open').toLowerCase();
      const open = status === 'open';
      const counts = Object.fromEntries(options.map(option => [option, 0]));
      votes.forEach(vote => {
        const choice = String(vote.data?.choice ?? '');
        if (choice in counts) counts[choice] += 1;
      });
      const total = votes.length;
      const avatars = votes.slice(0, 8).map(vote => {
        const actor = vote.actor;
        const label = escapeHtml(actor?.displayName || 'Member');
        return `<span class="avatar" title="${label}">${actor?.avatarUrl
          ? `<img src="${escapeHtml(actor.avatarUrl)}" alt="${label}">`
          : escapeHtml(actor?.initials || '?')}</span>`;
      }).join('');

      root.className = 'poll';
      root.innerHTML = `
        <div class="topline">
          <span class="status">${escapeHtml(open ? 'Voting open' : status)}</span>
          <span class="count">${total} ${total === 1 ? 'vote' : 'votes'}</span>
        </div>
        <h1>${escapeHtml(poll.data.question || poll.data.title || 'Community poll')}</h1>
        <p class="summary">${escapeHtml(poll.data.summary || poll.data.description || '')}</p>
        <div class="options">
          ${options.map(option => {
            const count = counts[option] || 0;
            const share = total ? Math.round(count / total * 100) : 0;
            const selected = String(mine?.data?.choice ?? '') === option;
            return `<button class="option" type="button" data-choice="${escapeHtml(option)}" data-selected="${selected}" ${open && !busy ? '' : 'disabled'} style="--share:${share}%">
              <span class="option__bar"></span><span class="option__check"></span>
              <span class="option__label">${escapeHtml(option)}</span>
              <span class="option__votes">${count} · ${share}%</span>
            </button>`;
          }).join('')}
        </div>
        <div class="voters">${avatars ? `<div class="avatars">${avatars}</div>` : ''}<span>${total ? `${total} community ${total === 1 ? 'member has' : 'members have'} voted` : 'Be the first to vote'}</span></div>
        <div class="notice" role="status">${mine ? `Your vote: ${escapeHtml(mine.data.choice)}` : open ? 'Choose one option. You can change your vote.' : 'Voting is closed.'}</div>`;

      root.querySelectorAll('[data-choice]').forEach(button => {
        button.addEventListener('click', () => castVote(pollKey, button.dataset.choice));
      });
    }

    function request(type, payload) {
      const requestId = crypto.randomUUID();
      const promise = new Promise(resolve => pending.set(requestId, resolve));
      parent.postMessage({ source: 'saibi.custom-space', type, requestId, payload }, '*');
      return promise;
    }

    async function castVote(pollKey, choice) {
      if (busy || !choice) return;
      busy = true;
      render(snapshot);
      const result = await request('records.upsert', {
        recordType: 'vote', key: `vote:${pollKey}`,
        data: { pollKey, choice, votedAt: new Date().toISOString() }
      });
      busy = false;
      if (!result.ok) {
        render(snapshot);
        const notice = root.querySelector('.notice');
        if (notice) { notice.dataset.error = 'true'; notice.textContent = result.error || 'Vote could not be saved.'; }
        return;
      }
      parent.postMessage({ source: 'saibi.custom-space', type: 'toast.show', payload: { title: 'Vote saved', tone: 'success' } }, '*');
    }

    addEventListener('message', event => {
      const message = event.data;
      if (message?.source !== 'saibi.host') return;
      if (message.type === 'space.sync') render(message.payload);
      if (message.type === 'response' && pending.has(message.requestId)) {
        pending.get(message.requestId)(message);
        pending.delete(message.requestId);
      }
    });
    parent.postMessage({ source: 'saibi.custom-space', type: 'ready' }, '*');
  </script>
</body>
</html>
$app$;
begin
  update public.custom_space_installs install
  set manifest = jsonb_build_object(
        'schemaVersion', 2,
        'app', jsonb_build_object(
          'kind', 'sandboxed-app',
          'bridgeVersion', 1,
          'document', v_document,
          'permissions', jsonb_build_array(
            'records.read', 'records.write.own', 'viewer.read', 'toast.show'
          )
        ),
        'recordTypes', jsonb_build_array(
          jsonb_build_object(
            'name', 'poll',
            'label', 'Poll',
            'fields', jsonb_build_array(
              jsonb_build_object('name', 'pollKey', 'type', 'text', 'required', true),
              jsonb_build_object('name', 'question', 'type', 'text', 'required', true),
              jsonb_build_object('name', 'options', 'type', 'textarea', 'required', true),
              jsonb_build_object('name', 'summary', 'type', 'textarea'),
              jsonb_build_object('name', 'status', 'type', 'text')
            )
          ),
          jsonb_build_object(
            'name', 'vote',
            'label', 'Vote',
            'fields', jsonb_build_array(
              jsonb_build_object('name', 'pollKey', 'type', 'text', 'required', true),
              jsonb_build_object('name', 'choice', 'type', 'text', 'required', true),
              jsonb_build_object('name', 'votedAt', 'type', 'date', 'required', true)
            )
          )
        ),
        'capabilities', jsonb_build_array('records.read', 'records.write')
      ),
      status = 'published',
      published_version = install.published_version + 1,
      updated_at = now()
  where install.space_id = v_space;

  insert into public.custom_space_records (
    space_id, record_type, external_key, data, created_by
  )
  select
    v_space,
    'poll',
    'poll:custom-spaces-test',
    jsonb_build_object(
      'pollKey', 'custom-spaces-test',
      'question', 'Can you see and use this poll in #Test?',
      'options', E'Yes, it works\nNot yet',
      'summary', 'This poll is rendered and handled by a real sandboxed Custom Space app.',
      'status', 'open'
    ),
    install.created_by
  from public.custom_space_installs install
  where install.space_id = v_space
    and not exists (
      select 1 from public.custom_space_records record
      where record.space_id = v_space and record.record_type = 'poll'
    );
end;
$$;
