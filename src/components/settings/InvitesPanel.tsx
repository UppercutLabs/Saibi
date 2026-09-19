import { useEffect, useState } from 'react';
import { CopyIcon, PlusIcon, ProhibitIcon } from '@phosphor-icons/react';

import { createInvite, listInvites, revokeInvite, type InviteRow } from '../../adapters/shell';
import { inviteLink } from '../../adapters/invites';
import { memberById } from '../../data/members';
import { serverById } from '../../data/servers';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../state/store';
import { relativeTime } from '../../lib/time';
import { Button, Chip, SectionLabel } from '../ui/primitives';

const EXPIRY_CHOICES: { label: string; hours: number | null }[] = [
  { label: '1 hour', hours: 1 },
  { label: '1 day', hours: 24 },
  { label: '7 days', hours: 24 * 7 },
  { label: 'Never', hours: null },
];

const USE_CHOICES: { label: string; uses: number | null }[] = [
  { label: '1 use', uses: 1 },
  { label: '10 uses', uses: 10 },
  { label: 'Unlimited', uses: null },
];

/**
 * Invites.
 *
 * An invite is the only way into a server, so the controls that matter are the
 * ones that let an owner close the door again: an expiry, a use count and a
 * revoke that takes effect on the next redemption rather than at some later
 * sync.
 */
export function InvitesPanel() {
  const { state, dispatch } = useStore();
  const server = serverById(state.activeServerId);
  const permissions = usePermissions();
  const mayManage = permissions.can('manage.invites');

  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [expiry, setExpiry] = useState<number | null>(24 * 7);
  const [maxUses, setMaxUses] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void listInvites(server.id)
      .then((rows) => {
        if (!cancelled) setInvites(rows);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Could not load invites.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [server.id]);

  const onCreate = async () => {
    setBusy(true);
    setError(null);
    try {
      const invite = await createInvite({
        serverId: server.id,
        createdBy: state.currentMemberId,
        expiresInHours: expiry,
        maxUses,
      });
      setInvites((current) => [invite, ...current]);
      await copy(invite.code);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create an invite.');
    } finally {
      setBusy(false);
    }
  };

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(inviteLink(code));
      dispatch({
        type: 'push-toast',
        toast: { title: 'Invite link copied', detail: code, tone: 'success' },
      });
    } catch {
      dispatch({
        type: 'push-toast',
        toast: { title: `Invite code: ${code}`, detail: 'Copy it by hand.', tone: 'info' },
      });
    }
  };

  const onRevoke = async (code: string) => {
    try {
      await revokeInvite(code);
      setInvites((current) =>
        current.map((invite) => (invite.code === code ? { ...invite, revoked: true } : invite)),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not revoke that invite.');
    }
  };

  const stateOf = (invite: InviteRow): { label: string; tone: 'positive' | 'neutral' } => {
    if (invite.revoked) return { label: 'Revoked', tone: 'neutral' };
    if (invite.expires_at && new Date(invite.expires_at) < new Date()) {
      return { label: 'Expired', tone: 'neutral' };
    }
    if (invite.max_uses !== null && invite.uses >= invite.max_uses) {
      return { label: 'Used up', tone: 'neutral' };
    }
    return { label: 'Active', tone: 'positive' };
  };

  return (
    <div className="roleedit__body">
      <p className="settings__hint">
        Invite links let people join this server before launch, without the waitlist. They sign in
        or create an account with GitHub, then confirm joining. New members receive the default role
        from your Roles settings.
      </p>

      {mayManage && (
        <section className="invites__new">
          <SectionLabel>New invite</SectionLabel>
          <div className="invites__options">
            <div className="field">
              <span className="field__label">Expires after</span>
              <div className="invites__pills">
                {EXPIRY_CHOICES.map((choice) => (
                  <button
                    key={choice.label}
                    type="button"
                    data-active={expiry === choice.hours || undefined}
                    onClick={() => setExpiry(choice.hours)}
                  >
                    {choice.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <span className="field__label">Number of uses</span>
              <div className="invites__pills">
                {USE_CHOICES.map((choice) => (
                  <button
                    key={choice.label}
                    type="button"
                    data-active={maxUses === choice.uses || undefined}
                    onClick={() => setMaxUses(choice.uses)}
                  >
                    {choice.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <Button
            variant="primary"
            icon={<PlusIcon size={13} weight="bold" />}
            loading={busy}
            disabled={busy}
            onClick={() => void onCreate()}
          >
            Create and copy
          </Button>
        </section>
      )}

      {error && <p className="addserver__error">{error}</p>}

      <SectionLabel>
        Invites <span className="roles__count">{invites.length}</span>
      </SectionLabel>

      {loading ? (
        <p className="settings__hint">Loading…</p>
      ) : invites.length === 0 ? (
        <p className="settings__hint">
          No invites yet. Without one this server has exactly the members it has now.
        </p>
      ) : (
        <ul className="invites__list">
          {invites.map((invite) => {
            const status = stateOf(invite);
            return (
              <li key={invite.code}>
                <input className="invites__code" aria-label={`Invite link ${invite.code}`} value={inviteLink(invite.code)} readOnly onFocus={(event) => event.target.select()} />
                <Chip tone={status.tone}>{status.label}</Chip>
                <span className="invites__meta">
                  {invite.uses}
                  {invite.max_uses === null ? '' : `/${invite.max_uses}`} used ·{' '}
                  {invite.expires_at
                    ? `expires ${relativeTime(invite.expires_at)}`
                    : 'never expires'}{' '}
                  · by {memberById(invite.created_by).displayName}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<CopyIcon size={12} />}
                  onClick={() => void copy(invite.code)}
                >
                  Copy
                </Button>
                {mayManage && !invite.revoked && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<ProhibitIcon size={12} />}
                    onClick={() => void onRevoke(invite.code)}
                  >
                    Revoke
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
