import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  GithubLogoIcon,
  ShieldCheckIcon,
  SpinnerGapIcon,
  PauseIcon,
  PlayIcon,
} from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { useInvitePreview } from '../../hooks/useInvitePreview';
import { InvitePreview } from './InvitePreview';
import {
  entryIntentFromUrl,
  readEntryIntent,
  saveEntryIntent,
  useLocation,
} from '../../auth/navigation';
import { Brand } from '../marketing/Brand';
import { Companion } from '../marketing/Scene';
import { useMotion } from '../marketing/useMotion';
import '../marketing/marketing.css';
import './auth.css';

export function WelcomeLayout({
  children,
  onboarding = false,
}: {
  children: ReactNode;
  onboarding?: boolean;
}) {
  const { enabled, reduced, toggle } = useMotion();
  return (
    <main className="welcome" data-motion={enabled ? 'on' : 'off'}>
      <section className="welcome__story" aria-label="A home for people who build">
        <Brand />
        <div className="welcome__story-copy">
          <p className="m-eyebrow">Good things start with good people</p>
          <h2>
            Find your people.
            <br />
            Build your
            <br />
            <em>next thing.</em>
          </h2>
          <p>
            A home for the conversations, contributions
            <br />
            and little wins along the way.
          </p>
        </div>
        <div className="welcome__scene" aria-hidden="true">
          <div className="welcome__orbit" />
          <Companion />
          <img
            className="welcome__key"
            src="/landing/code-key.webp"
            alt=""
            width="1254"
            height="1254"
          />
        </div>
        <div className="welcome__story-footer">
          <p>
            {onboarding
              ? 'Make room for your next chapter.'
              : 'Built for builders. Made for belonging.'}
          </p>
          <button
            className="motion-control"
            onClick={toggle}
            disabled={reduced}
            aria-label={enabled ? 'Pause animations' : 'Play animations'}
          >
            {enabled ? <PauseIcon size={13} /> : <PlayIcon size={13} />}
            {reduced ? 'Reduced motion' : enabled ? 'Pause motion' : 'Play motion'}
          </button>
        </div>
      </section>
      <section className="welcome__main">
        <div className="welcome__top">
          <div className="welcome__mobile-brand">
            <Brand />
          </div>
          <a className="welcome__back" href="/">
            <ArrowLeftIcon size={16} />
            Back to Saibi
          </a>
        </div>
        <div className="welcome__content">{children}</div>
        <p className="welcome__footer">Your people. Your projects. Your place.</p>
      </section>
    </main>
  );
}

export function AuthGate({
  statusMessage,
  loadError,
  onRetry,
}: { statusMessage?: string; loadError?: string | null; onRetry?: () => void } = {}) {
  const { loading, pending, error, signInWithGitHub, signOut } = useAuth();
  const location = useLocation();
  const intent =
    entryIntentFromUrl(location) ?? (location.startsWith('/auth') ? readEntryIntent() : null);
  const busy = loading || Boolean(statusMessage);
  const invitation = useInvitePreview(intent?.code);
  const start = async () => {
    saveEntryIntent(intent);
    await signInWithGitHub();
  };

  return (
    <WelcomeLayout>
      {busy || loadError ? (
        <div className="welcome__status">
          {!loadError && (
            <div className="welcome__loading-mark" aria-hidden="true">
              <img src="/saibi-wordmark-dark.png" alt="" />
            </div>
          )}
          <p className="m-eyebrow">
            {loadError ? 'Let’s try that again' : 'You’re in the right place'}
          </p>
          <h1>
            {loadError
              ? 'A little trouble getting in.'
              : (statusMessage ?? 'Getting things ready…')}
          </h1>
          <p role={loadError ? 'alert' : 'status'}>
            {loadError
              ? 'We couldn’t load your community. Your account is still signed in. Check your connection, then try again.'
              : 'Making room for you and your next big idea.'}
          </p>
          {loadError && (
            <div className="welcome__retry-actions">
              <button
                className="m-button m-button--white"
                onClick={onRetry ?? (() => window.location.reload())}
              >
                Try again
                <ArrowRightIcon size={18} />
              </button>
              <button
                className="welcome__text-button"
                onClick={() => void signOut()}
                disabled={pending}
              >
                Sign out
              </button>
            </div>
          )}
          {loadError && error && (
            <div className="welcome__error" role="alert">
              {error}
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="welcome__heading-mark">
            <GithubLogoIcon size={27} weight="fill" />
          </div>
          <p className="m-eyebrow">
            {intent?.mode === 'join'
              ? 'There’s a place for you here'
              : intent?.mode === 'create'
                ? 'Your next chapter starts here'
                : 'A home for people who build'}
          </p>
          <h1>
            {intent?.mode === 'create'
              ? 'Let’s build something.'
              : intent?.mode === 'join'
                ? 'Your people are waiting.'
                : 'Welcome to Saibi.'}
          </h1>
          <p className="welcome__lede">
            {intent?.mode === 'create'
              ? 'Start with your GitHub account. We’ll help you make a home for your community.'
              : intent?.mode === 'join'
                ? 'Your invitation gives you access before launch. Continue with GitHub to sign in or create your account, then join your people.'
                : 'New here or back for more? Your GitHub account is all you need.'}
          </p>
          {intent?.code && <InvitePreview invitation={invitation} />}
          <button
            className="m-button m-button--white welcome__github"
            onClick={() => void start()}
            disabled={pending || invitation.loading || invitation.invalid || Boolean(invitation.error)}
            aria-busy={pending}
          >
            {pending ? (
              <SpinnerGapIcon className="authgate__spinner" size={21} />
            ) : (
              <GithubLogoIcon size={22} weight="fill" />
            )}
            {pending ? 'Taking you to GitHub…' : 'Continue with GitHub'}
            {!pending && <ArrowRightIcon size={18} />}
          </button>
          {error && (
            <div className="welcome__error" role="alert">
              {error}
            </div>
          )}
          <div className="welcome__trust">
            <ShieldCheckIcon size={20} />
            <p>
              Just your identity to get started.
              <br />
              <span>Private repository access is a separate choice.</span>
            </p>
          </div>
          <div className="welcome__next">
            <span>What happens next</span>
            <p>
              <CheckIcon size={15} /> Sign in securely on GitHub
            </p>
            <p>
              <CheckIcon size={15} /> {intent?.code ? `Join ${invitation.preview?.name ?? 'the invited community'}` : 'Create a community or join your people'}
            </p>
          </div>
          <p className="welcome__account-note">
            One GitHub account. One Saibi identity. All your communities.
          </p>
        </>
      )}
    </WelcomeLayout>
  );
}
