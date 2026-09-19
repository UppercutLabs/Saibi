import type { useInvitePreview } from '../../hooks/useInvitePreview';

export function InvitePreview({ invitation }: { invitation: ReturnType<typeof useInvitePreview> }) {
  if (invitation.loading) return <p className="welcome__invite" role="status">Checking your invitation…</p>;
  if (invitation.error) return (
    <div className="welcome__error" role="alert">
      {invitation.error} <button type="button" onClick={invitation.retry}>Try again</button>
    </div>
  );
  if (invitation.invalid) return <p className="welcome__error" role="alert">This invite is unavailable. It may have expired, been revoked or reached its limit. Ask the server owner for a fresh link.</p>;
  const server = invitation.preview;
  if (!server) return null;
  return (
    <div className="welcome__invite welcome__invite--preview">
      {server.icon_url ? <img src={server.icon_url} alt="" width={48} height={48} /> : <span className="welcome__invite-initial">{server.name.slice(0, 2).toUpperCase()}</span>}
      <div><strong>{server.name}</strong><span>{server.member_count.toLocaleString()} {server.member_count === 1 ? 'member' : 'members'}</span>{server.description && <p>{server.description}</p>}</div>
    </div>
  );
}
