import { useState, type FormEvent } from 'react';
import { ArrowRightIcon, CheckCircleIcon } from '@phosphor-icons/react';
import { joinLaunchWaitlist } from '../../adapters/waitlist';

interface WaitlistFormProps {
  id?: string;
  source: string;
  compact?: boolean;
}

export function WaitlistForm({ id, source, compact = false }: WaitlistFormProps) {
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('submitting');
    setMessage('');
    try {
      const result = await joinLaunchWaitlist({ email, source, website });
      setStatus('success');
      setMessage(
        result.confirmationRequired
          ? 'Check your inbox to confirm your place.'
          : 'You’re on the list. We’ll email you with access news and launch updates.',
      );
    } catch (error) {
      setStatus('error');
      setMessage(error instanceof Error ? error.message : 'We could not save your place.');
    }
  }

  if (status === 'success') {
    return (
      <div className={`waitlist-success${compact ? ' waitlist-success--compact' : ''}`} id={id} role="status">
        <CheckCircleIcon size={21} weight="fill" />
        <span>{message}</span>
      </div>
    );
  }

  return (
    <div className={`waitlist${compact ? ' waitlist--compact' : ''}`} id={id}>
      <form className="waitlist__form" onSubmit={submit}>
        <label className="sr-only" htmlFor={`waitlist-email-${source}`}>Email address</label>
        <input
          id={`waitlist-email-${source}`}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="Your email address"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
          maxLength={254}
          disabled={status === 'submitting'}
        />
        <div className="waitlist__trap" aria-hidden="true">
          <label htmlFor={`waitlist-website-${source}`}>Website</label>
          <input
            id={`waitlist-website-${source}`}
            name="website"
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
            tabIndex={-1}
            autoComplete="off"
          />
        </div>
        <button type="submit" disabled={status === 'submitting'}>
          {status === 'submitting' ? 'Joining…' : 'Join the waitlist'}
          {status !== 'submitting' && <ArrowRightIcon size={17} />}
        </button>
      </form>
      {!compact && (
        <p>
          For teams and future members. Get access news and launch updates. Unsubscribe anytime.{' '}
          <a href="/privacy">Privacy</a>
        </p>
      )}
      {message && <p className="waitlist__message" data-error={status === 'error'} role="alert">{message}</p>}
    </div>
  );
}
