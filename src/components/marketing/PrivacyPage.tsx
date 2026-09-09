import { ArrowLeftIcon } from '@phosphor-icons/react';
import { Brand } from './Brand';
import './marketing.css';

export function PrivacyPage() {
  return (
    <div className="marketing privacy-page">
      <header className="marketing__header wrap">
        <Brand />
        <a className="m-button m-button--small m-button--ghost" href="/">
          <ArrowLeftIcon size={16} /> Back to Saibi
        </a>
      </header>
      <main className="privacy-page__content wrap">
        <p className="m-eyebrow">Privacy</p>
        <h1>Launch waitlist</h1>
        <p className="privacy-page__lede">
          When you join Saibi’s waitlist, we use your email address to send private-access news,
          launch updates and occasional product updates.
        </p>

        <section>
          <h2>What we collect</h2>
          <p>
            We collect your email address, the page where you joined and, when present, basic
            campaign and referral details. We also use a short-lived, one-way request fingerprint
            to prevent automated abuse.
          </p>
        </section>
        <section>
          <h2>How we use and store it</h2>
          <p>
            Saibi, operated by Uppercut Labs, stores the waitlist securely with Supabase. We may
            use Loops to manage email delivery and confirmation. We do not sell your information.
          </p>
        </section>
        <section>
          <h2>Your choice</h2>
          <p>
            You can unsubscribe from any update. You can also ask us to access or delete your
            waitlist information by emailing{' '}
            <a href="mailto:ted.murdoch95@gmail.com">ted.murdoch95@gmail.com</a>.
          </p>
        </section>
        <p className="privacy-page__updated">Last updated 9 September 2026.</p>
      </main>
    </div>
  );
}
