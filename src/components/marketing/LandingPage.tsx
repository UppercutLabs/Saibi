import { useEffect, useRef, useState } from 'react';
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CaretDownIcon,
  CheckIcon,
  GithubLogoIcon,
  ListIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useAuth } from '../../auth/AuthContext';
import { Brand } from './Brand';
import { Companion, HeroScene } from './Scene';
import { useMotion, useReveals } from './useMotion';
import './marketing.css';

const previews = [
  {
    id: 'community-home',
    label: 'Community home',
    title: 'A front door that always feels alive.',
    description:
      'Give every member a clear view of what is happening, who is around and where they can take part.',
    alt: 'Orbit community home in Saibi with updates, gatherings, conversations and active members',
  },
  {
    id: 'conversation',
    label: 'Conversations',
    title: 'The conversations people come back for.',
    description:
      'Create familiar spaces for product talk, useful feedback, local chapters and the everyday moments that build real relationships.',
    alt: 'A busy Orbit conversation in Saibi with member photos, reactions, spaces and voice rooms',
  },
  {
    id: 'gatherings',
    label: 'Gatherings',
    title: 'Turn users into familiar faces.',
    description:
      'Host first looks, online sessions and local meetups. Give people shared experiences that make your product mean more.',
    alt: 'Orbit gatherings in Saibi showing an upcoming online event and community calendar',
  },
];
const capabilityGroups = [
  {
    title: 'Keep people close to the product',
    items: [
      ['Founder updates', 'Turn releases and product activity into stories people understand.'],
      ['Projects and repositories', 'Bring GitHub context into the community without losing the human story.'],
      ['Feedback and support', 'Give questions, useful answers and customer insight a lasting home.'],
      ['Community agent', 'Answer from knowledge you approve, with clear sources and human handoff.'],
    ],
  },
  {
    title: 'Turn participation into belonging',
    items: [
      ['Digital and IRL gatherings', 'Host first looks, workshops and local meetups in one calendar.'],
      ['Drop-in voice rooms', 'Planned rooms will make time together feel easier than another call.'],
      ['Chapters and spaces', 'Give local groups and shared interests somewhere distinct to grow.'],
      ['Profiles and passports', 'Let roles, recognition and shared moments become part of someone’s identity.'],
    ],
  },
];

const plans = [
  {
    id: 'free',
    name: 'Free',
    price: '£0',
    period: 'forever',
    blurb: 'A real community home. Belonging is not paywalled.',
    cta: 'Start free',
    hrefKey: 'start' as const,
    featured: false,
    features: [
      'Unlimited members & first-party spaces',
      'Chat, DMs, forum, knowledge, repos, events',
      'Roles, private spaces, reputation',
      'Server branding & theme library',
      'Human support loop — no AI agent on Free',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    price: '£39',
    period: '/ month per server',
    blurb: 'Customise the platform and raise the ceilings.',
    cta: 'Start free — upgrade when ready',
    hrefKey: 'start' as const,
    featured: true,
    features: [
      'Everything in Free',
      'Community support agent (always on)',
      'Spaces Library — install custom spaces',
      'Theme authoring studio',
      'GitHub write actions (when shipping)',
      'Priority docs & publisher review',
    ],
  },
  {
    id: 'business',
    name: 'Business',
    price: '£99',
    period: '/ month per server',
    blurb: 'Product hooks and the full agent set for serious teams.',
    cta: 'Talk to us',
    hrefKey: 'contact' as const,
    featured: false,
    features: [
      'Everything in Pro',
      'Product account integration',
      'Extra agents — connector, host, insights',
      'Private / org extension packages',
      'Higher storage & live-media budget',
      'Early access to SSO & audit exports',
    ],
  },
];

const questions = [
  [
    'Who is Saibi for?',
    'Founders and product teams building with a community around them. Bring your teammates, early users, advocates and most engaged customers into a place they can make their own.',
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
  [
    'What does paid unlock?',
    'Free covers belonging: spaces, roles, reputation, events, and human support forums. Pro adds a community support agent, Spaces Library, and theme authoring. Business adds product integration and extra agents. Members can join Saibi Club for identity and Community Fuel. Billing is not live yet — start free today.',
  ],
];

const journeyStages = [
  {
    label: 'Start',
    title: 'Begin with what you’re building.',
    description: 'Sign in with GitHub and turn a product into a community home in a few deliberate steps.',
  },
  {
    label: 'Create',
    title: 'Give your product a place of its own.',
    description: 'Set the name, identity and first spaces. The structure starts simple and grows with you.',
  },
  {
    label: 'Gather',
    title: 'Turn early users into familiar people.',
    description: 'Bring in customers, contributors and believers. Let conversation, roles and shared context build up.',
  },
  {
    label: 'Meet',
    title: 'Make moments happen online and IRL.',
    description: 'Run first looks, build nights and local meetups, with one community around them before and after.',
  },
  {
    label: 'Belong',
    title: 'Let participation become identity.',
    description: 'Recognition, roles and passport stamps give members a visible history with the product and each other.',
  },
  {
    label: 'Advocate',
    title: 'Build a community that carries the story.',
    description: 'The people closest to your product welcome newcomers, share releases and keep the energy moving.',
  },
];

function CommunityJourney({ motion }: { motion: boolean }) {
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = ref.current;
    if (
      !section ||
      typeof IntersectionObserver === 'undefined' ||
      window.matchMedia('(max-width: 980px)').matches
    )
      return;
    const steps = Array.from(section.querySelectorAll<HTMLElement>('[data-journey-step]'));
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (!visible) return;
        setActive(Number((visible.target as HTMLElement).dataset.journeyStep));
      },
      { rootMargin: '-28% 0px -42% 0px', threshold: [0.1, 0.35, 0.65] },
    );
    steps.forEach((step) => observer.observe(step));
    return () => observer.disconnect();
  }, []);

  return (
    <section
      className="journey"
      aria-labelledby="journey-title"
      ref={ref}
      data-motion={motion ? 'on' : 'off'}
    >
      <div className="journey__intro wrap" data-reveal>
        <p className="m-eyebrow">From product to belonging</p>
        <h2 id="journey-title">See what grows when people have somewhere to stay.</h2>
        <p>A community is not one launch. It is a history you build together.</p>
      </div>

      <div className="journey__body wrap">
        <div className="journey__visual" aria-live="polite">
          <div className="journey-scene" data-stage={active}>
            <span className="journey-scene__glow" aria-hidden="true" />

            <div className={`journey-scene__stage journey-scene__stage--start ${active === 0 ? 'is-active' : ''}`} aria-hidden={active !== 0}>
              <div className="journey-auth-card">
                <img src="/saibi-icon-dark.png" alt="" width="80" height="80" />
                <span>Your community starts here</span>
                <strong>Bring your product and your people together.</strong>
                <div><GithubLogoIcon size={18} weight="fill" /> Continue with GitHub</div>
              </div>
              <img className="journey-object journey-object--create" src="/landing/journey-create-key.webp" alt="" width="900" height="847" loading="lazy" />
            </div>

            <div className={`journey-scene__stage journey-scene__stage--create ${active === 1 ? 'is-active' : ''}`} aria-hidden={active !== 1}>
              <div className="journey-create-card">
                <span className="journey-create-card__logo">O</span>
                <small>NEW COMMUNITY</small>
                <strong>Orbit</strong>
                <p>A home for the people building the future of local software.</p>
                <div className="journey-create-card__spaces"><span># welcome</span><span># product</span><span>+ add a space</span></div>
                <button type="button" tabIndex={-1}>Create community <ArrowRightIcon size={15} /></button>
              </div>
              <div className="journey-orbit" aria-hidden="true"><i /><i /><i /></div>
            </div>

            <div className={`journey-scene__stage journey-scene__stage--members ${active === 2 ? 'is-active' : ''}`} aria-hidden={active !== 2}>
              <div className="journey-browser">
                <span className="journey-browser__bar">Orbit · community home</span>
                <img src="/landing/community-home.webp" alt="" width="1600" height="1000" loading="lazy" />
              </div>
              <div className="journey-members-card">
                <small>YOUR PEOPLE</small>
                <strong>1,204 members</strong>
                <div>{['maya', 'amara', 'leo', 'eli', 'priya'].map((name) => <img key={name} src={`/concept/portraits/${name}.webp`} alt="" width="52" height="52" loading="lazy" />)}</div>
                <span>38 active now</span>
              </div>
            </div>

            <div className={`journey-scene__stage journey-scene__stage--events ${active === 3 ? 'is-active' : ''}`} aria-hidden={active !== 3}>
              <div className="journey-browser">
                <span className="journey-browser__bar">Orbit · gatherings</span>
                <img src="/landing/gatherings.webp" alt="" width="1600" height="1000" loading="lazy" />
              </div>
              <img className="journey-object journey-object--ticket" src="/landing/journey-build-night-ticket.webp" alt="" width="900" height="600" loading="lazy" />
              <div className="journey-rsvp"><span>24</span><small>people going</small></div>
            </div>

            <div className={`journey-scene__stage journey-scene__stage--identity ${active === 4 ? 'is-active' : ''}`} aria-hidden={active !== 4}>
              <div className="journey-browser">
                <span className="journey-browser__bar">Maya · community passport</span>
                <img src="/landing/community-profile.webp" alt="" width="1600" height="1000" loading="lazy" />
              </div>
              <img className="journey-object journey-object--token" src="/landing/journey-recognition-token.webp" alt="" width="900" height="822" loading="lazy" />
              <div className="journey-stamps"><span>FOUNDER Q&amp;A</span><span>BUILD NIGHT 03</span><span>EARLY MEMBER</span></div>
            </div>

            <div className={`journey-scene__stage journey-scene__stage--advocacy ${active === 5 ? 'is-active' : ''}`} aria-hidden={active !== 5}>
              <div className="journey-browser">
                <span className="journey-browser__bar">Orbit · the community carries it forward</span>
                <img src="/landing/conversation.webp" alt="" width="1600" height="1000" loading="lazy" />
              </div>
              <img className="journey-object journey-object--broadcast" src="/landing/journey-broadcast-key.webp" alt="" width="900" height="822" loading="lazy" />
              <div className="journey-impact"><small>COMMUNITY MOMENTUM</small><strong>4.8×</strong><span>more member-led welcomes this month</span></div>
            </div>

            <div className="journey-scene__progress" aria-hidden="true">
              {journeyStages.map((stage, index) => <span key={stage.label} className={index <= active ? 'is-past' : ''} />)}
            </div>
          </div>
          <p className="journey__caption"><span>{String(active + 1).padStart(2, '0')}</span> / 06 · {journeyStages[active].label}</p>
        </div>

        <ol className="journey__steps">
          {journeyStages.map((stage, index) => (
            <li key={stage.label} data-journey-step={index} className={active === index ? 'is-active' : ''}>
              <button type="button" onClick={() => setActive(index)} aria-current={active === index ? 'step' : undefined}>
                <span>{String(index + 1).padStart(2, '0')}</span>
                <small>{stage.label}</small>
                <strong>{stage.title}</strong>
                <p>{stage.description}</p>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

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
            width="1600"
            height="1000"
            loading="lazy"
          />
        </div>
        <p className="product-tour__caption">
          Inside Saibi <span>Example community: Orbit</span>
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
  const [devOpen, setDevOpen] = useState(false);
  const devRef = useRef<HTMLDivElement>(null);
  const { enabled, reduced, toggle } = useMotion();
  const root = useReveals(enabled);
  const start = session ? '/app?intent=create' : '/login?intent=create';
  const join = session ? '/app?intent=join' : '/login?intent=join';
  useEffect(() => {
    if (!menuOpen && !devOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (devOpen) {
        setDevOpen(false);
        return;
      }
      setMenuOpen(false);
      document.getElementById('navigation-toggle')?.focus();
    };
    const onPointer = (event: MouseEvent) => {
      if (!devRef.current?.contains(event.target as Node)) setDevOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
    };
  }, [menuOpen, devOpen]);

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
          <a href="#pricing" onClick={() => setMenuOpen(false)}>
            Pricing
          </a>
          <div
            className={devOpen ? 'marketing__dropdown is-open' : 'marketing__dropdown'}
            ref={devRef}
          >
            <button
              type="button"
              className="marketing__dropdown-trigger"
              aria-expanded={devOpen}
              aria-haspopup="menu"
              aria-controls="developer-menu"
              id="developer-trigger"
              onClick={() => setDevOpen((open) => !open)}
            >
              Developer
              <CaretDownIcon size={14} aria-hidden="true" />
            </button>
            <div
              className="marketing__dropdown-menu"
              role="menu"
              id="developer-menu"
              aria-labelledby="developer-trigger"
              hidden={!devOpen}
            >
              <a
                href="/docs"
                role="menuitem"
                onClick={() => {
                  setDevOpen(false);
                  setMenuOpen(false);
                }}
              >
                Docs
              </a>
            </div>
          </div>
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
                Bring builders and believers together. Share what’s happening, gather your people
                and give them reasons to stay.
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

        <CommunityJourney motion={enabled} />

        <section
          className="product-section wrap"
          id="product"
          aria-label="Explore the product"
          data-reveal
        >
          <ProductShowcase motion={enabled} />
        </section>

        <section className="feature-walkthrough wrap" aria-label="What communities can do in Saibi">
          <article className="feature-chapter feature-chapter--release" data-reveal>
            <div className="feature-chapter__copy">
              <p>Product updates</p>
              <h2>Keep everyone close to what you’re building.</h2>
              <p>
                Turn releases, GitHub activity and founder context into updates the whole community
                can follow, discuss and care about.
              </p>
              <div className="feature-chapter__facts" aria-label="Product update features">
                <span>Founder-reviewed stories</span>
                <span>Product activity with context</span>
                <span>Discussion beside every update</span>
              </div>
            </div>
            <div className="feature-chapter__frame">
              <img
                src="/landing/product-story.webp"
                alt="An Orbit founder update in Saibi with a linked gathering, GitHub context and member discussion"
                width="1600"
                height="1000"
                loading="lazy"
              />
            </div>
          </article>

          <article className="feature-chapter feature-chapter--voice feature-chapter--flip" data-reveal>
            <div className="feature-chapter__copy">
              <p>Coming next: drop-in voice</p>
              <h2>A room people can simply join.</h2>
              <p>
                We’re building a low-pressure place to work alongside each other, ask something or
                stay for the company.
              </p>
            </div>
            <div className="feature-chapter__frame">
              <img
                src="/landing/voice.webp"
                alt="An active Orbit voice room in Saibi with three community members and a conversation"
                width="1600"
                height="1000"
                loading="lazy"
              />
            </div>
          </article>

          <article className="feature-chapter feature-chapter--gatherings" data-reveal>
            <div className="feature-chapter__copy">
              <p>Online and in person</p>
              <h2>Make moments people remember.</h2>
              <p>
                Run demos, founder conversations and local meetups. Keep the story and the people
                connected before and after.
              </p>
            </div>
            <div className="feature-chapter__frame">
              <img
                src="/landing/gatherings.webp"
                alt="Orbit’s community gathering calendar in Saibi with online and London events"
                width="1600"
                height="1000"
                loading="lazy"
              />
            </div>
          </article>
        </section>

        <section className="capability-section wrap" aria-labelledby="capability-title" data-reveal>
          <img
            className="capability-section__key"
            src="/landing/key-branch.webp"
            alt=""
            width="768"
            height="768"
            loading="lazy"
          />
          <div className="capability-section__heading">
            <h2 id="capability-title">One place for the whole relationship.</h2>
            <p>
              From the first release note to the fifth meetup, Saibi keeps product activity and
              community life connected.
            </p>
          </div>
          <div className="capability-groups">
            {capabilityGroups.map((group) => (
              <section key={group.title}>
                <h3>{group.title}</h3>
                <div>
                  {group.items.map(([title, description]) => (
                    <article key={title}>
                      <h4>{title}</h4>
                      <p>{description}</p>
                    </article>
                  ))}
                </div>
              </section>
            ))}
          </div>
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
                  src="/landing/conversation.webp"
                  alt="A busy Orbit community conversation in Saibi with member photos and reactions"
                  width="1600"
                  height="1000"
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
              <div className="identity-visual">
                <img
                  src="/landing/community-profile.webp"
                  alt="Maya’s Orbit community profile in Saibi with her passport, recognition and shared history"
                  width="1600"
                  height="1000"
                  loading="lazy"
                />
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
              src="/landing/key-terminal.webp"
              alt=""
              width="768"
              height="702"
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

        <section className="pricing wrap" id="pricing" aria-labelledby="pricing-title" data-reveal>
          <img
            className="pricing__key"
            src="/landing/key-api.webp"
            alt=""
            width="768"
            height="720"
            loading="lazy"
          />
          <div className="pricing__intro">
            <p className="m-eyebrow">Pricing</p>
            <h2 id="pricing-title">
              Free for belonging.
              <br />
              Paid for power.
            </h2>
            <p>
              Build a real community on Free. Upgrade to Pro when you want a community agent,
              Spaces Library, or theme authoring — or Business to plug your product in. Billing
              is coming — prices below are the plan we are building toward.
            </p>
          </div>
          <div className="pricing__grid">
            {plans.map((plan) => (
              <article
                key={plan.id}
                className={plan.featured ? 'pricing-card pricing-card--featured' : 'pricing-card'}
              >
                {plan.featured ? <p className="pricing-card__badge">Recommended</p> : null}
                <h3>{plan.name}</h3>
                <p className="pricing-card__price">
                  <span>{plan.price}</span>
                  <small>{plan.period}</small>
                </p>
                <p className="pricing-card__blurb">{plan.blurb}</p>
                <ul>
                  {plan.features.map((feature) => (
                    <li key={feature}>
                      <CheckIcon size={16} />
                      {feature}
                    </li>
                  ))}
                </ul>
                <a
                  className={
                    plan.featured
                      ? 'm-button m-button--white pricing-card__cta'
                      : 'm-button m-button--small m-button--ghost pricing-card__cta'
                  }
                  href={
                    plan.hrefKey === 'contact'
                      ? 'mailto:ted.murdoch95@gmail.com?subject=Saibi%20Business'
                      : start
                  }
                >
                  {plan.cta}
                  <ArrowRightIcon size={18} />
                </a>
              </article>
            ))}
          </div>
          <p className="pricing__footnote">
            Support agent ships with Pro (not Free). Spaces Library and theme authoring are Pro
            when they ship. Saibi Club is a separate member plan for cosmetics, passport, and
            Community Fuel. Member seats stay unlimited unless abuse forces a soft cap.
          </p>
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

      </main>
      <div className="marketing__footer-band">
        <img
          className="marketing__footer-clouds"
          src="/landing/footer-clouds.webp"
          alt=""
          width="1531"
          height="642"
          loading="lazy"
          decoding="async"
        />
        <div className="marketing__footer-overlay">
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
      </div>
    </div>
  );
}
