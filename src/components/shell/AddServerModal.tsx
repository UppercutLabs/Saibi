import { useState } from 'react';
import { PlusCircleIcon, SignInIcon } from '@phosphor-icons/react';

import { createServer, redeemInvite } from '../../adapters/shell';
import { useStore } from '../../state/store';
import { Button, Modal } from '../ui/primitives';
import './add-server.css';

/**
 * Creating a server and joining one by code.
 *
 * "Add a server" was the last dead button that mattered: without it a Saibi
 * install had exactly one server with exactly one member, and every social
 * surface — roles, the member list, reputation, the whole support loop — had
 * nobody to be about.
 */
export function AddServerModal({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<'choose' | 'create' | 'join'>('choose');

  return (
    <Modal
      title={mode === 'create' ? 'Create a server' : mode === 'join' ? 'Join a server' : 'Add a server'}
      description={
        mode === 'choose'
          ? 'Start a community of your own, or come in on somebody else’s invite.'
          : undefined
      }
      onClose={onClose}
      width={520}
    >
      {mode === 'choose' && (
        <div className="addserver__choices">
          <button type="button" className="addserver__choice" onClick={() => setMode('create')}>
            <PlusCircleIcon size={22} />
            <span>
              <strong>Create a server</strong>
              <em>You are the owner. Roles, spaces and invites are yours to set.</em>
            </span>
          </button>
          <button type="button" className="addserver__choice" onClick={() => setMode('join')}>
            <SignInIcon size={22} />
            <span>
              <strong>Join with an invite code</strong>
              <em>Somebody sent you eight characters. Paste them here.</em>
            </span>
          </button>
        </div>
      )}

      {mode === 'create' && <CreateServerForm onDone={onClose} onBack={() => setMode('choose')} />}
      {mode === 'join' && <JoinServerForm onDone={onClose} onBack={() => setMode('choose')} />}
    </Modal>
  );
}

function CreateServerForm({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const { dispatch, reload } = useStore();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The rail label is two characters. Deriving it from the name means one less
  // thing to fill in, and the owner can change it in settings afterwards.
  const tag = name.trim().slice(0, 2).toUpperCase() || 'SB';

  const submit = async () => {
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await createServer({ name: name.trim(), tag, description: description.trim() });
      dispatch({
        type: 'push-toast',
        toast: {
          title: `${name.trim()} created`,
          detail: 'You own it. Open settings to add roles, spaces and an invite.',
          tone: 'success',
        },
      });
      onDone();
      // The server, its category, its space and the membership all landed at
      // once, so a full re-hydrate is the honest way to pick them up.
      reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the server.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="addserver__form"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label className="field">
        <span className="field__label">Server name</span>
        <input
          className="field__input"
          value={name}
          autoFocus
          maxLength={60}
          placeholder="Hermes Labs"
          onChange={(event) => setName(event.target.value)}
        />
      </label>

      <label className="field">
        <span className="field__label">What is it for?</span>
        <input
          className="field__input"
          value={description}
          maxLength={160}
          placeholder="Optional. One line."
          onChange={(event) => setDescription(event.target.value)}
        />
      </label>

      <p className="field__hint">
        The rail will show <strong>{tag}</strong>. You get a General category, a{' '}
        <code>#general</code> space and a Member role that everyone who joins receives.
      </p>

      {error && <p className="addserver__error">{error}</p>}

      <div className="addserver__actions">
        <Button type="button" variant="ghost" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" variant="primary" loading={busy} disabled={!name.trim() || busy}>
          Create server
        </Button>
      </div>
    </form>
  );
}

function JoinServerForm({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const { dispatch, reload } = useStore();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) return;
    setBusy(true);
    setError(null);
    try {
      await redeemInvite(trimmed);
      dispatch({
        type: 'push-toast',
        toast: { title: 'Joined', detail: 'You are in. Say hello.', tone: 'success' },
      });
      onDone();
      reload();
    } catch (cause) {
      // The function raises a readable message for every rejection — expired,
      // used up, revoked, banned — so it is worth surfacing verbatim.
      setError(cause instanceof Error ? cause.message : 'That code did not work.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="addserver__form"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label className="field">
        <span className="field__label">Invite code</span>
        <input
          className="field__input addserver__code"
          value={code}
          autoFocus
          maxLength={12}
          placeholder="ABCD2345"
          onChange={(event) => setCode(event.target.value.toUpperCase())}
        />
      </label>
      <p className="field__hint">
        Codes are eight characters and leave out the letters and digits that look alike, so one read
        aloud is unambiguous.
      </p>

      {error && <p className="addserver__error">{error}</p>}

      <div className="addserver__actions">
        <Button type="button" variant="ghost" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" variant="primary" loading={busy} disabled={!code.trim() || busy}>
          Join
        </Button>
      </div>
    </form>
  );
}
