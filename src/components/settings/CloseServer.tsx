import { useState } from 'react';
import { WarningOctagonIcon } from '@phosphor-icons/react';

import { deleteServer } from '../../adapters/shell';
import { useStore } from '../../state/store';
import type { Server } from '../../types/domain';
import { Button } from '../ui/primitives';

/**
 * Closing a server.
 *
 * Only the owner sees this, and only after typing the name back. Everything the
 * community holds — its spaces, its messages, its questions and answers, its
 * events, roles and invites — is on the other side of this button, so the
 * confirmation is a deliberate transcription rather than a second click, and
 * the same check runs again in the database.
 *
 * Stamps are the exception, and the only thing here that survives: they belong
 * to the people who earned them, not to the community that issued them.
 */
export function CloseServer({ server }: { server: Server }) {
  const { state, dispatch, reload } = useStore();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (server.ownerId !== state.currentMemberId) return null;

  const matches = typed.trim() === server.name;

  const close = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteServer(server.id, typed.trim());
      dispatch({ type: 'set-overlay', overlay: null });
      dispatch({
        type: 'push-toast',
        toast: {
          title: `${server.name} is closed`,
          detail: 'Everything in it has gone. Stamps earned there stay in members’ passports.',
          tone: 'info',
        },
      });
      reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not close the server.');
      setBusy(false);
    }
  };

  return (
    <section className="danger">
      <h3 className="danger__title">
        <WarningOctagonIcon size={15} weight="fill" /> Close this server
      </h3>
      <p className="settings__hint">
        Closing {server.name} deletes its spaces, messages, questions, events, roles and invites for
        everybody in it. There is no undo, and the name is not reserved afterwards.
      </p>

      {open ? (
        <form
          className="danger__confirm"
          onSubmit={(event) => {
            event.preventDefault();
            if (matches && !busy) void close();
          }}
        >
          <label className="field">
            {/*
              The name is rendered outside `field__label` on purpose: that class
              uppercases its contents, so a server called "Hermes Labs" was asked
              for as "HERMES LABS" and the confirmation could never be satisfied
              by typing back what it showed.
            */}
            <span className="field__label">Type the server name to confirm</span>
            <span className="danger__name">{server.name}</span>
            <input
              className="field__input"
              value={typed}
              autoFocus
              disabled={busy}
              aria-label={`Type ${server.name} to confirm`}
              onChange={(event) => setTyped(event.target.value)}
            />
          </label>
          <div className="danger__actions">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => {
                setOpen(false);
                setTyped('');
                setError(null);
              }}
            >
              Keep it
            </Button>
            <Button type="submit" variant="danger" size="sm" loading={busy} disabled={!matches || busy}>
              Close {server.name} for good
            </Button>
          </div>
          {error && <p className="addserver__error">{error}</p>}
        </form>
      ) : (
        <Button variant="danger" size="sm" onClick={() => setOpen(true)}>
          Close server
        </Button>
      )}
    </section>
  );
}
