/** Explicit hosted smoke test. Creates isolated temporary users/server, then removes them. Never sends email. */
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'node:fs';
import { randomUUID, randomBytes } from 'node:crypto';
if (process.env.SAIBI_RUN_HOSTED_CHECK !== '1')
  throw new Error(
    'Set SAIBI_RUN_HOSTED_CHECK=1 to run the hosted fixture test.',
  );
const url = process.env.SAIBI_TEST_URL;
if (!url || !process.env.SAIBI_ADMIN_KEYS_FILE)
  throw new Error(
    'Provide the test project URL and private API key JSON file.',
  );
const keys = JSON.parse(
  readFileSync(process.env.SAIBI_ADMIN_KEYS_FILE, 'utf8'),
);
const adminKey = keys.find((k) => k.name === 'service_role')?.api_key,
  publicKey = keys.find((k) => k.name === 'anon')?.api_key;
if (!adminKey || !publicKey)
  throw new Error('Required project credentials unavailable.');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, adminKey, options),
  clients = [],
  users = [];
let serverId, filePath, channel;
const checked = (result) => {
  if (result.error) throw new Error(result.error.message);
  return result.data;
};
const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};
const stamp = randomUUID().slice(0, 8);
try {
  for (let i = 0; i < 3; i++) {
    const email = `saibi-check-${stamp}-${i}@test.invalid`,
      password = randomBytes(32).toString('base64url');
    const { user } = checked(
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          user_name: `check-${stamp}-${i}`,
          full_name: 'Temporary verification account',
        },
      }),
    );
    users.push(user.id);
    const client = createClient(url, publicKey, options);
    clients.push(client);
    checked(await client.auth.signInWithPassword({ email, password }));
  }
  const [owner, reader, outsider] = clients;
  serverId = checked(
    await owner.rpc('create_server', {
      p_name: `Verification ${stamp}`,
      p_tag: 'TEST',
      p_description:
        'Temporary integration fixture; removed after verification.',
    }),
  );
  const ownerSpaces = checked(
    await owner
      .from('spaces')
      .select('id,audience,type')
      .eq('server_id', serverId),
  );
  const chat = ownerSpaces.find(
    (s) => s.type === 'chat' && s.audience === 'community',
  );
  assert(chat, 'Server needs a Community chat');
  const code = stamp.toUpperCase().replaceAll('0', 'Z').replaceAll('1', 'Y');
  checked(
    await owner
      .from('invites')
      .insert({ code, server_id: serverId, created_by: users[0], max_uses: 1 }),
  );
  assert(
    checked(await reader.rpc('redeem_invite', { p_code: code })) === serverId,
    'Invite joined wrong server',
  );
  assert(
    (await outsider.rpc('redeem_invite', { p_code: code })).error,
    'Single-use invite allowed a second user',
  );
  const readerSpaces = checked(
    await reader.from('spaces').select('id,audience').eq('server_id', serverId),
  );
  assert(
    !readerSpaces.some((s) => s.audience === 'team'),
    'Ordinary invitation exposed Team spaces',
  );
  const file = checked(
    await owner.rpc('prepare_message_attachment', {
      p_space: chat.id,
      p_conversation: null,
      p_filename: 'verification.txt',
      p_mime: 'text/plain',
      p_bytes: 4,
    }),
  );
  filePath = file.object_path;
  assert((await owner.storage.from('message-attachments').upload(filePath,new Blob(['test']))).error,'Direct storage upload bypassed byte verification');
  const forged=new FormData();forged.set('attachment',file.id);forged.set('file',new Blob(['wrong length']),'verification.txt');
  assert((await owner.functions.invoke('attachments',{body:forged})).error,'Size mismatch bypassed reservation');
  const upload=new FormData();upload.set('attachment',file.id);upload.set('file',new Blob(['test'],{type:'text/plain'}),'verification.txt');
  checked(await owner.functions.invoke('attachments',{body:upload}));
  assert(
    (await reader.storage.from('message-attachments').download(filePath)).error,
    'Unsent upload visible to another member',
  );
  const events = [];
  channel = reader
    .channel(`verification-${stamp}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'messages' },
      (event) => events.push(event),
    );
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('Realtime subscription timed out')),
      15000,
    );
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        clearTimeout(timer);
        resolve();
      } else if (['CHANNEL_ERROR', 'TIMED_OUT'].includes(status)) {
        clearTimeout(timer);
        reject(new Error('Realtime could not subscribe'));
      }
    });
  });
  const message = checked(
    await owner
      .from('messages')
      .insert({
        space_id: chat.id,
        author_id: users[0],
        body: `Hosted test saibi-file:${file.id}`,
      })
      .select('*')
      .single(),
  );
  assert(
    (await checked(
      await reader.storage.from('message-attachments').download(filePath),
    ).text()) === 'test',
    'Member could not download published attachment',
  );
  assert(
    (await outsider.storage.from('message-attachments').download(filePath))
      .error,
    'Outsider read a private file',
  );
  checked(
    await owner
      .from('messages')
      .update({
        body: `Edited test saibi-file:${file.id}`,
        edited_at: new Date().toISOString(),
      })
      .eq('id', message.id),
  );
  for (
    let attempt = 0;
    attempt < 50 && !events.some((e) => e.eventType === 'UPDATE');
    attempt++
  )
    await new Promise((resolve) => setTimeout(resolve, 100));
  assert(
    events.some((e) => e.eventType === 'INSERT') &&
      events.some((e) => e.eventType === 'UPDATE'),
    'Second authenticated client missed message insert/edit',
  );
  const transient = checked(
    await owner
      .from('messages')
      .insert({
        space_id: chat.id,
        author_id: users[0],
        body: 'Delete synchronization check',
      })
      .select('id')
      .single(),
  );
  checked(await owner.from('messages').delete().eq('id', transient.id));
  for (
    let attempt = 0;
    attempt < 50 &&
    !events.some((e) => e.eventType === 'DELETE' && e.old.id === transient.id);
    attempt++
  )
    await new Promise((resolve) => setTimeout(resolve, 100));
  assert(
    events.some((e) => e.eventType === 'DELETE' && e.old.id === transient.id),
    'Second client missed message deletion',
  );
  checked(
    await admin
      .from('memberships')
      .delete()
      .eq('server_id', serverId)
      .eq('user_id', users[1]),
  );
  assert(
    (await reader.storage.from('message-attachments').download(filePath)).error,
    'Revoked member retained file access',
  );
  assert(
    checked(await reader.from('messages').select('id').eq('id', message.id))
      .length === 0,
    'Revoked member retained message access',
  );
  checked(await owner.from('messages').delete().eq('id', message.id));
  assert(
    (await owner.storage.from('message-attachments').download(filePath)).error,
    'Deleted message retained downloadable attachment',
  );
  const removed = checked(
    await owner.functions.invoke('attachments', {
      body: { action: 'delete', id: file.id },
    }),
  );
  assert(removed.deleted, 'File management failed to delete own file');
  filePath = null;
  assert(
    checked(await owner.rpc('my_message_attachments')).length === 0,
    'File deletion did not release storage quota',
  );
  console.log(
    'Hosted checks passed: isolated sign-in, invite joining/use limits, Team privacy, actual private Storage uploads/downloads/revocation, two-client Realtime insert/edit/delete, file removal/quota.',
  );
} finally {
  if (channel && clients[1]) await clients[1].removeChannel(channel);
  if (filePath)
    checked(await admin.storage.from('message-attachments').remove([filePath]));
  if (serverId)
    checked(await admin.from('servers').delete().eq('id', serverId));
  for (const user of users) checked(await admin.auth.admin.deleteUser(user));
  for (const client of clients) await client.removeAllChannels();
  console.log('Temporary hosted accounts and server removed.');
}
