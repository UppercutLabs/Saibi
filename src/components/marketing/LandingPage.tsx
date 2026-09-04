import { useEffect, useState } from 'react';
import {
  ArrowDownIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckIcon,
  CodeIcon,
  GithubLogoIcon,
  ListIcon,
  PlusIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useAuth } from '../../auth/AuthContext';
import { Brand, Workstation } from './Brand';
import './marketing.css';

const previews = [
  {
    id: 'chat',
    label: 'Find your people',
    title: 'The conversation. And everything around it.',
    description:
      'A place for the team chat, the tricky question and the idea that turns into your next release. Give each conversation a space of its own.',
    alt: 'Saibi chat with code, replies, community spaces and an upcoming event',
  },
  {
    id: 'repository',
    label: 'Build together',
    title: 'Keep the code close to the conversation.',
    description:
      'Bring your GitHub repositories, source files, issues and pull requests into dedicated spaces. Give the people building with you the context they need.',
    alt: 'A Saibi repository space showing source code, issues and pull requests',
  },
  {
    id: 'support',
    label: 'Share what works',
    title: 'Good answers deserve to stick around.',
    description:
      'Find the fix together, share the credit and turn useful answers into community knowledge. Your next member shouldn’t have to ask the same question.',
    alt: 'A resolved Saibi support thread with reputation awarded to the people who helped',
  },
];

const questions = [
  [
    'Who is Saibi for?',
    'Founders, developers, open-source maintainers and teams building products with their communities. Bring your teammates, early users and contributors into a place they can make their own.',
  ],
  [
    'How do I get started?',
    'Continue with GitHub, then create a community or join one with an invite. A new community starts with a general chat and a member role. You can add spaces, roles and your own branding as you go.',
  ],
  [
    'Do I need to connect my repositories?',
    'No. GitHub sign-in uses your profile and email to create your identity. Connecting a repository is a separate choice. Private repository access is requested only when you choose to connect one.',
  ],
  [
    'What can I use today?',
    'Chat, direct messages, repository browsing, support forums, knowledge bases, reputation, roles, projects, events and community passports are available. Saibi is still being built. Voice and video media, GitHub write actions and payments are not available yet.',
  ],
  [
    'Can I use Saibi in my browser?',
    'Yes. There’s nothing to download. The workspace is currently designed for desktop, where code and conversations have room to breathe.',
  ],
];

export function LandingPage() {
  const { session } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [preview, setPreview] = useState(0);
  const start = session ? '/app?intent=create' : '/login?intent=create';
  const join = session ? '/app?intent=join' : '/login?intent=join';
  const active = previews[preview];

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      document.getElementById('navigation-toggle')?.focus();
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [menuOpen]);

  return (
    <div className="marketing">
      <a className="marketing__skip" href="#main">
        Skip to content
      </a>
      <header className="marketing__header wrap">
        <Brand />
        <nav
          className={menuOpen ? 'marketing__nav is-open' : 'marketing__nav'}
          aria-label="Main navigation"
          id="site-navigation"
        >
          <a href="#product" onClick={() => setMenuOpen(false)}>
            The product
          </a>
          <a href="#community" onClick={() => setMenuOpen(false)}>
            Your community
          </a>
          <a href="#questions" onClick={() => setMenuOpen(false)}>
            Questions?
          </a>
        </nav>
        <div className="marketing__nav-actions">
          <a
            className="m-button m-button--small m-button--white"
            href={session ? '/app' : '/login'}
          >
            {session ? 'Open Saibi' : 'Log in'}
            <ArrowUpRightIcon size={16} />
          </a>
          <button
            id="navigation-toggle"
            className="marketing__menu"
            aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={menuOpen}
            aria-controls="site-navigation"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <XIcon size={23} /> : <ListIcon size={23} />}
          </button>
        </div>
      </header>

      <main id="main">
        <section className="hero wrap" aria-labelledby="hero-title">
          <div className="hero__copy">
            <p className="m-eyebrow">For the people who build</p>
            <h1 id="hero-title">
              Build your product.
              <br />
              Bring your <em>people.</em>
            </h1>
            <p className="hero__description">
              Your team, your contributors, your next biggest fans. A home for everyone building
              around your product.
            </p>
            <div className="hero__actions">
              <a className="m-button m-button--red" href={start}>
                Start your community
                <ArrowRightIcon size={20} />
              </a>
              <a className="hero__tour" href="#product">
                Take a look inside
                <ArrowDownIcon size={17} />
              </a>
            </div>
            <p className="hero__note">
              <GithubLogoIcon size={17} weight="fill" /> Start with GitHub. Make yourself at home.
            </p>
          </div>
          <div className="hero__art">
            <Workstation priority />
          </div>
        </section>

        <section className="product-section wrap" id="product" aria-labelledby="product-title">
          <div className="product-section__intro">
            <p className="m-eyebrow">A little more than a group chat</p>
            <h2 id="product-title">
              Big ideas need
              <br />a place to happen.
            </h2>
            <p>
              From “what if” to “just shipped”. Keep the people,
              <br className="desktop-break" /> conversations and code in the same place.
            </p>
          </div>
          <div className="product-preview">
            <div className="product-preview__tabs" role="tablist" aria-label="Explore Saibi">
              {previews.map((item, index) => (
                <button
                  key={item.id}
                  id={`tab-${item.id}`}
                  role="tab"
                  aria-selected={preview === index}
                  aria-controls={`panel-${item.id}`}
                  tabIndex={preview === index ? 0 : -1}
                  onClick={() => setPreview(index)}
                  onKeyDown={(event) => {
                    let next = index;
                    if (event.key === 'ArrowRight') next = (index + 1) % previews.length;
                    else if (event.key === 'ArrowLeft')
                      next = (index + previews.length - 1) % previews.length;
                    else if (event.key === 'Home') next = 0;
                    else if (event.key === 'End') next = previews.length - 1;
                    else return;
                    event.preventDefault();
                    setPreview(next);
                    document.getElementById(`tab-${previews[next].id}`)?.focus();
                  }}
                >
                  {item.label}
                  <ArrowUpRightIcon size={17} />
                </button>
              ))}
            </div>
            <div
              className="product-preview__panel"
              role="tabpanel"
              id={`panel-${active.id}`}
              aria-labelledby={`tab-${active.id}`}
              tabIndex={0}
            >
              <img
                key={active.id}
                src={`/landing/${active.id}.webp`}
                alt={active.alt}
                width="3200"
                height="2000"
                loading="lazy"
              />
            </div>
            <div className="product-preview__caption">
              <span>Inside Saibi</span>
              <span>Example community: Hermes Labs</span>
            </div>
          </div>
          <div className="product-section__detail" aria-live="polite">
            <h3>{active.title}</h3>
            <p>{active.description}</p>
          </div>
        </section>

        <section className="belonging" id="community" aria-labelledby="community-title">
          <div className="wrap belonging__grid">
            <div className="belonging__art">
              <img
                src="/landing/passport.webp"
                alt="A blue community passport filled with event and developer stamps"
                width="1536"
                height="1024"
                loading="lazy"
              />
            </div>
            <div className="belonging__copy">
              <p className="m-eyebrow">Built for belonging</p>
              <h2 id="community-title">
                An audience
                <br />
                shows up.
                <br />
                <em>
                  A community
                  <br />
                  sticks around.
                </em>
              </h2>
              <p>
                Give people more than a place to post. Bring them into projects, get together at
                events and turn shared experiences into a passport they carry with them.
              </p>
              <a className="m-text-link" href={start}>
                Make a place worth coming back to
                <ArrowUpRightIcon size={21} />
              </a>
            </div>
          </div>
        </section>

        <section className="recognition wrap" aria-labelledby="recognition-title">
          <div className="recognition__copy">
            <p className="m-eyebrow">Good people. Well earned credit.</p>
            <h2 id="recognition-title">
              Make helping
              <br />
              feel <em>good.</em>
            </h2>
            <p>
              The person who finds the fix. The one who makes the introduction. The contributor who
              keeps showing up. Build a community that recognises its people.
            </p>
            <ul className="recognition__list">
              <li>
                <CheckIcon size={19} /> Share reputation between the people who helped
              </li>
              <li>
                <CheckIcon size={19} /> Let contributions unlock trusted roles
              </li>
              <li>
                <CheckIcon size={19} /> Give every profile a little personality
              </li>
            </ul>
          </div>
          <div className="recognition__art">
            <img
              src="/landing/badges.webp"
              alt="Collectible red star and blue code contributor badges"
              width="1536"
              height="1024"
              loading="lazy"
            />
          </div>
        </section>

        <section className="developer-band wrap" aria-labelledby="developer-title">
          <div className="developer-band__symbol" aria-hidden="true">
            <CodeIcon size={72} weight="bold" />
          </div>
          <div>
            <p className="m-eyebrow">Developer friendly, by design</p>
            <h2 id="developer-title">Feels like your kind of place.</h2>
            <p>
              GitHub at the door. Repositories in your spaces. Proper code blocks in your
              conversations. And a community agent that learns from your approved knowledge.
            </p>
          </div>
          <a className="m-button m-button--white" href={start}>
            Find your people
            <ArrowRightIcon size={18} />
          </a>
        </section>

        <section className="faq wrap" id="questions" aria-labelledby="faq-title">
          <div>
            <p className="m-eyebrow">Before you jump in</p>
            <h2 id="faq-title">
              Good
              <br /> questions.
            </h2>
            <p>And a few useful answers.</p>
          </div>
          <div className="faq__items">
            {questions.map(([question, answer]) => (
              <details key={question}>
                <summary>
                  {question}
                  <PlusIcon size={20} aria-hidden="true" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="closing" aria-labelledby="closing-title">
          <div className="wrap closing__inner">
            <p className="m-eyebrow">There’s something here to build on</p>
            <h2 id="closing-title">
              Your next chapter
              <br />
              starts with <em>your people.</em>
            </h2>
            <div className="closing__actions">
              <a className="m-button m-button--red" href={start}>
                Start your community
                <ArrowRightIcon size={20} />
              </a>
              <a className="m-text-link" href={join}>
                Have an invite?
                <ArrowUpRightIcon size={19} />
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="marketing__footer wrap">
        <Brand />
        <p>A home for people who build.</p>
        <a href="#product">Explore Saibi</a>
        <a href={session ? '/app' : '/login'}>
          {session ? 'Open Saibi' : 'Log in'}
          <ArrowUpRightIcon size={15} />
        </a>
        <span>© {new Date().getFullYear()} Saibi</span>
      </footer>
    </div>
  );
}
