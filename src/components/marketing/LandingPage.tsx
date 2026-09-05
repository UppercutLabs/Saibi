import { useEffect, useRef, useState } from 'react';
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckIcon,
  GithubLogoIcon,
  ListIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useAuth } from '../../auth/AuthContext';
import { Stamp } from '../passport/Stamp';
import type { Stamp as StampModel } from '../../types/domain';
import { Brand } from './Brand';
import { Companion, HeroScene } from './Scene';
import { useMotion, useReveals } from './useMotion';
import './marketing.css';

const previews = [
  {
    id: 'chat',
    label: 'Conversations',
    title: 'Less catching up. More building together.',
    description:
      'A place for the team chat, the tricky question and the idea that turns into your next release. Give every conversation the space it needs.',
    alt: 'Saibi chat with code, replies, community spaces and an upcoming event',
  },
  {
    id: 'repository',
    label: 'Code & projects',
    title: 'The code. The context. The people behind it.',
    description:
      'Bring GitHub repositories, source files, issues and pull requests into your community. Keep everyone close to what’s being built.',
    alt: 'A Saibi repository space showing source code, issues and pull requests',
  },
  {
    id: 'support',
    label: 'Shared knowledge',
    title: 'Find the fix. Keep the knowledge.',
    description:
      'Solve problems together, share credit between the people who helped and turn useful answers into knowledge your whole community can use.',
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
    'Continue with GitHub, then create a community or join one with an invite. A new community starts with a general chat and a member role. Add your own spaces, roles and branding as you go.',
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
const passportExamples: StampModel[] = [
  {
    id: 'landing-build',
    serverId: 'example',
    issuer: 'Example community',
    name: 'Builder Night',
    place: 'London',
    glyph: '',
    shape: 'hex',
    mark: 'build-night',
    ink: '#2837cc',
    inkSoft: '#edf0ff',
    issuedOn: '2026-09-04',
  },
  {
    id: 'landing-meet',
    serverId: 'example',
    issuer: 'Example community',
    name: 'First Meetup',
    place: 'Berlin',
    glyph: '',
    shape: 'round',
    mark: 'breakfast',
    ink: '#d81036',
    inkSoft: '#fff0f3',
    issuedOn: '2026-09-04',
  },
];

function ProductShowcase({ motion }: { motion: boolean }) {
  const [selected, setSelected] = useState(0);
  const [manual, setManual] = useState(false);
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const active = previews[selected];
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      threshold: 0.25,
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!motion || manual || !visible) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setSelected((value) => (value + 1) % previews.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [motion, manual, visible]);
  const select = (index: number) => {
    setSelected(index);
    setManual(true);
  };
  return (
    <div className="product-tour" ref={ref}>
      <div className="product-tour__visual">
        <div className="product-tour__tabs" role="tablist" aria-label="Explore Saibi">
          {previews.map((item, index) => (
            <button
              key={item.id}
              id={`tab-${item.id}`}
              role="tab"
              aria-selected={selected === index}
              aria-controls={`panel-${item.id}`}
              tabIndex={selected === index ? 0 : -1}
              onClick={() => select(index)}
              onKeyDown={(event) => {
                let next = index;
                if (event.key === 'ArrowRight') next = (index + 1) % previews.length;
                else if (event.key === 'ArrowLeft')
                  next = (index + previews.length - 1) % previews.length;
                else if (event.key === 'Home') next = 0;
                else if (event.key === 'End') next = previews.length - 1;
                else return;
                event.preventDefault();
                select(next);
                document.getElementById(`tab-${previews[next].id}`)?.focus();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div
          className="product-tour__screen"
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
        <p className="product-tour__caption">
          Inside Saibi <span>Example community: Hermes Labs</span>
        </p>
      </div>
      <div className="product-tour__copy" aria-live={manual ? 'polite' : 'off'}>
        <p className="m-eyebrow">A space for every way you build</p>
        <h2 key={active.id}>{active.title}</h2>
        <p>{active.description}</p>
        <div className="product-tour__pagination" aria-hidden="true">
          {previews.map((item, i) => (
            <span key={item.id} className={i === selected ? 'active' : ''}>
              <i
                key={`${selected}-${motion}-${manual}-${visible}`}
                className={i === selected && motion && !manual && visible ? 'is-running' : ''}
              />
            </span>
          ))}
        </div>
        {manual && motion && (
          <button className="product-tour__resume" onClick={() => setManual(false)}>
            <PlayIcon size={12} weight="fill" />
            Play the tour
          </button>
        )}
      </div>
    </div>
  );
}

export function LandingPage() {
  const { session } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const { enabled, reduced, toggle } = useMotion();
  const root = useReveals(enabled);
  const start = session ? '/app?intent=create' : '/login?intent=create';
  const join = session ? '/app?intent=join' : '/login?intent=join';
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        document.getElementById('navigation-toggle')?.focus();
      }
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [menuOpen]);

  return (
    <div className="marketing" data-motion={enabled ? 'on' : 'off'} ref={root}>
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
        <div className="launch">
          <div className="launch__atmosphere" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>

          <section className="hero wrap" aria-labelledby="hero-title">
            <div className="hero__copy">
              <p className="m-eyebrow">A home for people who build</p>
              <h1 id="hero-title">
                Your product.
                <br />
                <span>Your people.</span>
                <br />
                One place.
              </h1>
              <p className="hero__description">
                Bring your team and community together around the things you build. Chat, share
                code, solve problems. Make something worth coming back to.
              </p>
              <div className="hero__actions">
                <a className="m-button m-button--white" href={start}>
                  <GithubLogoIcon size={21} weight="fill" />
                  Start your community
                  <ArrowRightIcon size={18} />
                </a>
                <a className="hero__tour" href="#product">
                  Explore Saibi
                  <ArrowUpRightIcon size={18} />
                </a>
              </div>
            </div>
            <HeroScene motion={enabled} />
          </section>
          <div className="launch__bottom wrap">
            <p>
              Built for your team.
              <br />
              <strong>Room for your whole community.</strong>
            </p>
            <button
              className="motion-control"
              onClick={toggle}
              disabled={reduced}
              aria-label={
                reduced
                  ? 'Reduced motion enabled by your system'
                  : enabled
                    ? 'Pause animations'
                    : 'Play animations'
              }
            >
              {enabled ? (
                <PauseIcon size={13} weight="fill" />
              ) : (
                <PlayIcon size={13} weight="fill" />
              )}
              {reduced ? 'Reduced motion' : enabled ? 'Pause motion' : 'Play motion'}
            </button>
          </div>
        </div>

        <section
          className="product-section wrap"
          id="product"
          aria-label="Explore the product"
          data-reveal
        >
          <ProductShowcase motion={enabled} />
        </section>

        <section
          className="community-section wrap"
          id="community"
          aria-labelledby="community-title"
        >
          <div className="community-section__heading" data-reveal>
            <h2 id="community-title">
              Don’t just build an audience.
              <br />
              <span>Build a reason to stay.</span>
            </h2>
            <p>People come for the product. They stay for what they become part of.</p>
          </div>
          <div className="community-grid">
            <article className="community-card community-card--credit" data-reveal>
              <div className="community-card__copy">
                <h3>
                  Good contributions.
                  <br />
                  Well earned credit.
                </h3>
                <p>
                  Share reputation between the people who helped. Let useful contributions unlock
                  trusted roles. Make showing up mean something.
                </p>
              </div>
              <div className="credit-visual">
                <img
                  src="/landing/support.webp"
                  alt="Saibi’s support thread showing an accepted solution and reputation awards"
                  width="3200"
                  height="2000"
                  loading="lazy"
                />
              </div>
              <span className="community-card__caption">Help each other. Grow together.</span>
            </article>
            <article className="community-card community-card--passport" data-reveal>
              <div className="community-card__copy">
                <h3>
                  Make it more
                  <br />
                  than a username.
                </h3>
                <p>
                  Build nights, local chapters, shared projects. Collect the moments that made you
                  part of it, in a passport that goes with you.
                </p>
              </div>
              <div className="passport-visual" aria-label="Example community passport stamps">
                <div className="passport-visual__page">
                  <div className="passport-visual__heading">
                    <span>Pass[port]</span>
                    <span>Made by showing up.</span>
                  </div>
                  <div className="passport-visual__stamps">
                    {passportExamples.map((stamp) => (
                      <Stamp key={stamp.id} stamp={stamp} size={116} />
                    ))}
                  </div>
                  <div className="passport-visual__rule" />
                </div>
              </div>
              <span className="community-card__caption">Your identity. A little more you.</span>
            </article>
          </div>
        </section>

        <section className="agent-section wrap" aria-labelledby="agent-title" data-reveal>
          <div className="agent-section__scene" aria-hidden="true">
            <div className="agent-section__orbit" />
            <Companion />
            <img
              className="agent-section__key"
              src="/landing/code-key.webp"
              alt=""
              width="1254"
              height="1254"
              loading="lazy"
            />
          </div>
          <div className="agent-section__copy">
            <p className="m-eyebrow">A little help goes a long way</p>
            <h2 id="agent-title">
              Your community.
              <br />
              Its own copilot.
            </h2>
            <p>
              Give your people a helpful first stop. Your community’s agent answers from the
              knowledge you approve, with sources and a clear place for humans to step in.
            </p>
            <ul>
              <li>
                <CheckIcon size={17} />
                One agent for your community
              </li>
              <li>
                <CheckIcon size={17} />
                Grounded in your approved knowledge
              </li>
              <li>
                <CheckIcon size={17} />
                People always have the final say
              </li>
            </ul>
          </div>
        </section>

        <section className="faq wrap" id="questions" aria-labelledby="faq-title" data-reveal>
          <div>
            <h2 id="faq-title">
              Before you
              <br />
              make yourself
              <br />
              <span>at home.</span>
            </h2>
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
          <div className="closing__orb" aria-hidden="true" />
          <div className="wrap closing__inner" data-reveal>
            <p className="m-eyebrow">There’s something here to build on</p>
            <h2 id="closing-title">
              Great things start
              <br />
              with <span>your people.</span>
            </h2>
            <div className="closing__actions">
              <a className="m-button m-button--white" href={start}>
                Start your community
                <ArrowRightIcon size={20} />
              </a>
              <a className="m-text-link" href={join}>
                Have an invite?
                <ArrowUpRightIcon size={19} />
              </a>
            </div>
          </div>
          <img
            className="closing__key"
            src="/landing/code-key.webp"
            alt=""
            width="1254"
            height="1254"
            loading="lazy"
          />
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
