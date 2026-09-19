import { CommunitySetupGuide } from '../onboarding/CommunitySetupGuide';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  CopyIcon,
  GithubLogoIcon,
  PlusCircleIcon,
  SignInIcon,
  SpinnerGapIcon,
} from '@phosphor-icons/react';
import { useAuth } from '../../auth/AuthContext';
import { normalizeInvite, type EntryIntent } from '../../auth/navigation';
import { createInvite, createServer, redeemInvite } from '../../adapters/shell';
import { updateProfile } from '../../adapters/community';
import { memberById, patchMember } from '../../data/members';
import { servers } from '../../data/servers';
import { isOrbitServer } from '../../data/orbitIdentity';
import { useStore } from '../../state/store';
import { WelcomeLayout } from './AuthGate';
import { InvitePreview } from './InvitePreview';
import { useInvitePreview } from '../../hooks/useInvitePreview';
import { inviteLink } from '../../adapters/invites';

function messageOf(cause: unknown, fallback: string): string {
  if (cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string')
    return cause.message;
  return fallback;
}

export function Onboarding({
  initialIntent,
  onDone,
}: {
  initialIntent: EntryIntent | null;
  onDone: (serverId?: string) => void;
}) {
  const { signOut, pending, error: authError } = useAuth();
  const { state, reload } = useStore();
  const member = memberById(state.currentMemberId);
  const [step, setStep] = useState<'choose' | 'create' | 'join' | 'success'>(
    initialIntent?.mode ?? 'choose',
  );
  const [displayName, setDisplayName] = useState(member.displayName);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [code, setCode] = useState(initialIntent?.code ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ id: string; name: string; created: boolean } | null>(null);
  const [invite, setInvite] = useState('');
  const [copied, setCopied] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const invitation = useInvitePreview(step === 'join' && /^[A-Z2-9]{8}$/.test(normalizeInvite(code)) ? code : undefined);

  useEffect(() => {
    heading.current?.focus();
  }, [step]);

  const choose = (mode: 'choose' | 'create' | 'join') => {
    setError(null);
    setStep(mode);
  };
  const submit = async () => {
    if (busy) return;
    const cleanCode = normalizeInvite(code);
    if (step === 'join' && !/^[A-Z2-9]{8}$/.test(cleanCode)) {
      setError('Use the eight-character invite code, or paste the full Saibi invite link.');
      return;
    }
    if (!displayName.trim() || (step === 'create' && !name.trim())) return;
    setBusy(true);
    setError(null);
    try {
      if (displayName.trim() !== member.displayName) {
        await updateProfile(member.id, { display_name: displayName.trim() });
        patchMember(member.id, { displayName: displayName.trim() });
      }
      if (step === 'create') {
        const id = await createServer({
          name: name.trim(),
          tag: name.trim().slice(0, 2).toUpperCase(),
          description: description.trim(),
        });
        setResult({ id, name: name.trim(), created: true });
      } else {
        const id = await redeemInvite(cleanCode);
        setResult({
          id,
          name: invitation.preview?.name ?? servers.find((server) => server.id === id)?.name ?? 'Your community',
          created: false,
        });
      }
      setStep('success');
    } catch (cause) {
      setError(
        messageOf(
          cause,
          step === 'create'
            ? 'Couldn’t create your community. Please try again.'
            : 'That invite didn’t work. Check the code or ask for a fresh invite.',
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const copyInvite = async () => {
    if (!result || inviteBusy) return;
    setInviteBusy(true);
    setError(null);
    try {
      let link = invite;
      if (!link) {
        const row = await createInvite({
          serverId: result.id,
          createdBy: member.id,
          expiresInHours: 168,
          maxUses: null,
        });
        link = inviteLink(row.code);
        setInvite(link);
      }
      try {
        await navigator.clipboard.writeText(link);
        setCopied(true);
      } catch {
        setCopied(false);
      }
    } catch (cause) {
      setError(
        messageOf(
          cause,
          'Couldn’t create an invite. You can try again or do this in server settings.',
        ),
      );
    } finally {
      setInviteBusy(false);
    }
  };

  const finish = () => {
    onDone(result?.id);
    if (result) reload();
  };

  return (
    <div className="onboarding">
      <WelcomeLayout onboarding>
        <ol className="onboarding__progress" aria-label="Getting started">
          <li>
            <CheckIcon size={13} /> Your account
          </li>
          <li aria-current={step !== 'success' ? 'step' : undefined}>
            {step === 'success' && <CheckIcon size={13} />}Your community
          </li>
          <li aria-current={step === 'success' ? 'step' : undefined}>You’re in</li>
        </ol>
        {step === 'choose' ? (
          <>
            <h1 tabIndex={-1} ref={heading}>
              Make yourself
              <br />
              at home.
            </h1>
            <p className="welcome__lede">
              A fresh start for your next thing, or a place with your people already in it.
            </p>
            <div className="onboarding__account">
              <span>{member.initials}</span>
              <div>
                <strong>{member.displayName}</strong>
                <small>
                  <GithubLogoIcon size={12} />
                  Connected with GitHub
                </small>
              </div>
              <CheckIcon size={18} />
            </div>
            <div className="onboarding__choices">
              <button className="onboarding__choice" onClick={() => choose('create')}>
                <PlusCircleIcon size={29} />
                <span>
                  <strong>Start a community</strong>
                  <small>A home for your product, team or next big idea.</small>
                </span>
                <ArrowRightIcon size={18} />
              </button>
              <button className="onboarding__choice" onClick={() => choose('join')}>
                <SignInIcon size={29} />
                <span>
                  <strong>Join your people</strong>
                  <small>Have an invite? Come on in.</small>
                </span>
                <ArrowRightIcon size={18} />
              </button>
            </div>
          </>
        ) : step === 'success' && result ? (
          <div className="onboarding__success">
            <div className="onboarding__success-mark">
              <CheckIcon size={31} weight="bold" />
            </div>
            <h1 tabIndex={-1} ref={heading}>
              {result.created ? 'A little space. A lot of possibility.' : 'You’re in. Say hello.'}
            </h1>
            <p className="welcome__lede">
              {result.created
                ? 'Your community is ready. Invite the first few people and make it yours.'
                : 'Your place in the community is ready. Let’s see what everyone is building.'}
            </p>
            <div className="onboarding__room">
              <span>
                {result.created ? result.name.slice(0, 2).toUpperCase() : <CheckIcon size={22} />}
              </span>
              <div>
                <strong>{result.name}</strong>
                <p>
                  {result.created
                    ? 'You’re the owner. Make yourself at home.'
                    : 'Your membership is confirmed.'}
                </p>
              </div>
            </div>
            {result.created && (
              <>
                <button
                  className="onboarding__invite-button"
                  disabled={inviteBusy}
                  onClick={() => void copyInvite()}
                >
                  {inviteBusy ? (
                    <SpinnerGapIcon size={17} className="authgate__spinner" />
                  ) : copied ? (
                    <CheckIcon size={17} />
                  ) : (
                    <CopyIcon size={17} />
                  )}
                  {inviteBusy
                    ? 'Creating your invite…'
                    : copied
                      ? 'Invite link copied'
                      : 'Copy an invite for your people'}
                </button>
                {invite && (
                  <label className="onboarding__share">
                    This invite lasts 7 days.
                    <input
                      value={invite}
                      readOnly
                      aria-label="Community invite link"
                      onFocus={(event) => event.target.select()}
                    />
                  </label>
                )}
              </>
            )}
            <button className="m-button m-button--white" onClick={finish}>
              Let’s go inside
              <ArrowRightIcon size={18} />
            </button>
          </div>
        ) : (
          <>
            <button
              className="onboarding__form-back"
              onClick={() => choose('choose')}
              disabled={busy}
            >
              <ArrowLeftIcon size={15} />
              Choose a different path
            </button>
            <h1 tabIndex={-1} ref={heading}>
              {step === 'create' ? 'Give your people a place.' : 'Come on in.'}
            </h1>
            <p className="welcome__lede">
              {step === 'create'
                ? 'Start with a name. You can add your branding, spaces and finishing touches inside.'
                : initialIntent?.code ? 'Your invitation is saved. Confirm your name and join the community.' : 'Paste your invitation and we’ll get you to the right place.'}
            </p>
            <form
              className="onboarding__form"
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              <label>
                Your name
                <input
                  autoComplete="nickname"
                  name="displayName"
                  required
                  maxLength={60}
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  disabled={busy}
                />
              </label>
              {step === 'create' ? (
                <>
                  <label>
                    Community name
                    <input
                      name="communityName"
                      placeholder="Your next big thing"
                      required
                      maxLength={60}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      disabled={busy}
                    />
                  </label>
                  <label>
                    <span>
                      What are you building?<small>Optional</small>
                    </span>
                    <textarea
                      name="description"
                      placeholder="A little context for your first members…"
                      rows={2}
                      maxLength={160}
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      disabled={busy}
                    />
                  </label>
<CommunitySetupGuide />
                </>
              ) : (
                <>
                  <InvitePreview invitation={invitation} />
                  <label>
                    Invite link or code
                    <input
                      name="invite"
                      placeholder="Paste your invite here"
                      required
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      maxLength={256}
                      value={code}
                      onChange={(event) => {
                        setCode(event.target.value);
                        setError(null);
                      }}
                      disabled={busy}
                      aria-invalid={Boolean(error)}
                      aria-describedby="invite-hint"
                    />
                  </label>
                  <p className="onboarding__hint" id="invite-hint">
                    Your invite has eight characters. If it’s expired or used up, ask the community
                    owner for a new one.
                  </p>
                </>
              )}
              {error && (
                <div className="welcome__error" role="alert">
                  {error}
                </div>
              )}
              <button
                className="m-button m-button--white"
                type="submit"
                disabled={
                  busy || !displayName.trim() || (step === 'create' ? !name.trim() : !code.trim())
                }
              >
                {busy ? <SpinnerGapIcon className="authgate__spinner" size={18} /> : null}
                {busy
                  ? step === 'create'
                    ? 'Making room for your people…'
                    : 'Opening the door…'
                  : step === 'create'
                    ? 'Create your community'
                    : 'Join the community'}
                {!busy && <ArrowRightIcon size={18} />}
              </button>
            </form>
          </>
        )}
        {(step === 'choose' || step === 'success') && error && (
          <div className="welcome__error" role="alert">
            {error}
          </div>
        )}
        {step !== 'success' && authError && (
          <div className="welcome__error" role="alert">
            {authError}
          </div>
        )}
        {step !== 'success' && (
          <div className="onboarding__bottom">
            {servers.some((server) => !isOrbitServer(server.id)) ? (
              <button className="welcome__text-button" onClick={() => onDone()} disabled={busy}>
                Back to my workspace
              </button>
            ) : (
              <span />
            )}
            <button
              className="welcome__text-button"
              onClick={() => void signOut()}
              disabled={busy || pending}
            >
              Sign out
            </button>
          </div>
        )}
      </WelcomeLayout>
    </div>
  );
}
