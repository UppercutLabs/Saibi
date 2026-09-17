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
import { Brand } from './Brand';
import { Companion, HeroScene } from './Scene';
import { useMotion, useReveals } from './useMotion';
import { WaitlistForm } from './WaitlistForm';
import './marketing.css';

const previews = [
  {
    id: 'community-home',
    label: 'Community home',
    title: 'Find your way into the community.',
    description:
      'See the latest product update, find the next gathering and pick a conversation to join. A clear starting point for your first visit and every one after.',
    alt: 'Orbit community home in Saibi with updates, gatherings, conversations and active members',
  },
  {
    id: 'conversation',
    label: 'Conversations',
    title: 'Get closer to the people behind it.',
    description:
      'Ask the team a question, share something you made or dig into a code snippet together. Line comments and suggested changes keep technical discussions easy to follow.',
    alt: 'A busy Orbit conversation in Saibi with member photos, reactions, spaces and voice rooms',
  },
  {
    id: 'gatherings',
    label: 'Gatherings',
    title: 'Go from a username to “see you there”.',
    description:
      'RSVP to a first look, meet the founders or find a local meetup. Come back to the same community afterwards, with a few more people you know.',
    alt: 'Orbit gatherings in Saibi showing an upcoming online event and community calendar',
  },
];
const capabilityGroups = [
  {
    title: 'For the team behind the product',
    items: [
      ['Private team spaces', 'Keep internal conversations and project work in spaces only the right roles can access. Choose what your community sees.'],
      ['Code you can discuss', 'Highlight lines in a snippet to comment or suggest a change. Keep the detail beside the code and the conversation readable.'],
      ['GitHub where you work', 'Browse connected repositories and attach selected releases, commits or merged pull requests to a product update.'],
      ['Answers you can reuse', 'Mark helpful answers, share credit and turn resolved questions into approved knowledge for the next person.'],
    ],
  },
  {
    title: 'For the people who love it',
    items: [
      ['Updates worth following', 'See what shipped, hear why it matters and talk with the people making the product you use.'],
      ['Digital and IRL gatherings', 'Join a demo or meet up in person. Keep the event, its RSVPs and the community around it together.'],
      ['Local chapters and shared interests', 'Find people nearby or a group that is into the same things. Make a big community feel more like your own.'],
      ['A history that is yours', 'Show earned roles, recognition and event stamps on your profile. Let people see how you have been part of it.'],
    ],
  },
];

const plans = [
  {
    id: 'free',
    name: 'Free',
    price: '£0',
    period: 'forever',
    blurb: 'A home for your team, with room for everyone who wants to join.',
    cta: 'Start free',
    hrefKey: 'start' as const,
    featured: false,
    features: [
      'Unlimited members & built-in spaces',
      'Chat, DMs, repositories & events',
      'Private spaces, roles & earned reputation',
      'Your branding & a library of themes',
      'Support forums & shared knowledge',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    price: '£39',
    period: '/ month per server',
    blurb: 'Give your community its own look, tools and helpful agent.',
    cta: 'Start free, upgrade when ready',
    hrefKey: 'start' as const,
    featured: true,
    features: [
      'Everything in Free',
      'Community support agent',
                    'Custom Spaces developer preview',
      'Theme authoring studio (planned)',
      'Community affiliation badges',
      'GitHub write actions (planned)',
      'Priority docs & publisher review (planned)',
    ],
  },
  {
    id: 'business',
    name: 'Business',
    price: '£99',
    period: '/ month per server',
    blurb: 'Connect your product more deeply as your community grows.',
    cta: 'Talk to us',
    hrefKey: 'contact' as const,
    featured: false,
    features: [
      'Everything in Pro',
      'Product account integration (planned)',
      'Connector, host & insights agents (planned)',
      'Private extensions for your team (planned)',
      'Higher storage & media limits (planned)',
      'SSO & audit exports (planned)',
    ],
  },
];

const questions = [
  [
    'Who is Saibi for?',
    'Software teams who want to work together and build lasting relationships with the people using their product. And those people: the early adopters, regulars and curious newcomers who want to meet the team, get useful help and find others who share their interests. You do not have to write code to belong here.',
  ],
  [
    'Why use Saibi if we already have Slack or Discord?',
    'Saibi connects your team’s workspace with your product community. Attach a GitHub release to an update with a discussion and a linked launch gathering. Reuse solved support questions as approved knowledge, and recognise the members who helped. Private spaces keep internal work separate while your team stays close to customers.',
  ],
  [
    'Will our community see our private team work?',
    'You control access through roles and private spaces, and choose the audience for each product update. Connecting a private GitHub repository does not make it public. When you attach changes from it, you review the titles and links you are sharing; opening the source on GitHub still requires repository access.',
  ],
  [
    'Do we have to move everyone at once?',
    'Start with one product, a few teammates and your early users. Share an update, run a gathering and see how people use the space before expanding it. You can add more spaces and roles as you need them. Saibi runs in the browser, so members do not need to install an app.',
  ],
  [
    'Do I need to connect my repositories?',
    'No. GitHub sign-in uses your profile and email to create your identity. Connecting a repository is a separate choice. Private repository access is requested only when you choose to connect one.',
  ],
  [
    'When can I try it, and what is still being built?',
    'Saibi is in private development. Join the waitlist for access news and launch updates. The current build includes chat, code comments and suggestions, GitHub connections, product updates, support, knowledge, private spaces, events and passports. Voice and video, custom extensions, GitHub write actions and billing are still ahead. The page shows Orbit, an example community, rather than a live customer.',
  ],
  [
    'Will members have to pay to join?',
    'Joining a community is planned to be free. Server plans fund extra tools for the teams running them, including a support agent on Pro and deeper product integrations on Business. Core community features stay on Free. The prices shown are planned; billing is not open yet.',
  ],
];

const journeyStages = [
  {
    label: 'Start',
    title: 'Start with a product and a few people.',
    description: 'Sign in with GitHub and create a home for your team and early users. You can build the community while you build the product.',
  },
  {
    label: 'Create',
    title: 'Make room for work and community.',
    description: 'Give the place your identity. Keep team work in private spaces and open others for updates, questions and getting to know each other.',
  },
  {
    label: 'Gather',
    title: 'Give people something to join in on.',
    description: 'Share what you shipped and why it matters. Invite questions, show what is coming and give early users a way to stay close to the team.',
  },
  {
    label: 'Meet',
    title: 'Meet the people behind the profiles.',
    description: 'Host a first look or a local meetup. Members RSVP in the community and have a place to keep talking when the event is over.',
  },
  {
    label: 'Belong',
    title: 'Make being part of it mean something.',
    description: 'Recognise useful answers with reputation and earned roles. Award event stamps when people attend, so their profile tells a story of being here.',
  },
  {
    label: 'Advocate',
    title: 'Give your regulars a reason to spread the word.',
    description: 'Give people recognition and a team that listens. Build the kind of place members want to bring friends into and help newcomers feel at home.',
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
        <p className="m-eyebrow">From first visit to familiar faces</p>
        <h2 id="journey-title">Give people a reason to come back.</h2>
        <p>An update starts a conversation. Shared experiences give people a history together. See how that could grow in Orbit, our example community.</p>
      </div>

      <div className="journey__body wrap">
        <div className="journey__visual" aria-live="polite">
          <div className="journey-scene" data-stage={active}>
            <span className="journey-scene__glow" aria-hidden="true" />

            <div className={`journey-scene__stage journey-scene__stage--start ${active === 0 ? 'is-active' : ''}`} aria-hidden={active !== 0}>
              <div className="journey-auth-card">
                <img src="/saibi-icon-dark.png" alt="" width="80" height="80" />
                <span>Your community starts here</span>
                <strong>A place for your team and your first fans.</strong>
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
              <div className="journey-impact"><small>FROM ONE MEMBER TO ANOTHER</small><strong>Welcome in.</strong><span>A familiar face helps someone new find their feet.</span></div>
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
        <p className="m-eyebrow">Your way into the community</p>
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const devRef = useRef<HTMLDivElement>(null);
  const { enabled, reduced, toggle } = useMotion();
  const root = useReveals(enabled);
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
          <a className="m-button m-button--small m-button--white" href="#waitlist" onClick={() => setMenuOpen(false)}>
            Join the waitlist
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
              <p className="m-eyebrow">Team workspace meets product community</p>
              <h1 id="hero-title">
                Build it.
                <br />
                <span>Bring people</span>
                <br />
                closer.
              </h1>
              <p className="hero__description">
                Saibi brings your team’s work and your product’s community into one home.
                Discuss code in private, share releases and host gatherings that turn new faces
                into familiar ones.
              </p>
              <div className="hero__actions" id="waitlist">
                <WaitlistForm source="landing-hero" />
                <a className="hero__tour" href="#product">
                  See how it works
                  <ArrowUpRightIcon size={18} />
                </a>
              </div>
            </div>
            <HeroScene motion={enabled} />
          </section>
          <div className="launch__bottom wrap">
            <p>
              Private spaces for your team.
              <br />
              <strong>Shared moments for your community.</strong>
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
              <p>From GitHub to your community</p>
              <h2>You shipped it. Bring people into the story.</h2>
              <p>
                Pick a release, commit or merged pull request from your connected GitHub. Add why
                it matters, publish an update and link the demo. Members can follow the progress
                and ask the team about it in the same place.
              </p>
              <div className="feature-chapter__facts" aria-label="Product update features">
                <span>You choose what gets shared</span>
                <span>GitHub changes attached</span>
                <span>Discussion and event connected</span>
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
              <p>In development: drop-in voice</p>
              <h2>“Got a minute?” Meet you in the studio.</h2>
              <p>
                We’re building rooms for a quick team catch-up, a founder hangout or just some
                company while you work. Somewhere to spend time with the people you keep seeing
                in the chat.
              </p>
            </div>
            <div className="feature-chapter__frame">
              <img
                src="/landing/voice.webp"
                alt="Preview of a planned Orbit voice room in Saibi with three members and a conversation"
                width="1600"
                height="1000"
                loading="lazy"
              />
            </div>
          </article>

          <article className="feature-chapter feature-chapter--gatherings" data-reveal>
            <div className="feature-chapter__copy">
              <p>Online and in person</p>
              <h2>Next time, you’ll know a few faces.</h2>
              <p>
                Host a first look, take questions from your users or get the local chapter together.
                RSVPs live beside the conversation. Attendance can earn a passport stamp, so the
                time you spent together becomes part of your shared history.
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
            <h2 id="capability-title">Work on the product. Stay close to its people.</h2>
            <p>
              Keep your team’s daily work and your community in the same home, with a clear say
              over what stays private and what brings everyone together.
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
          <Companion pose="sneak" className="community-section__sib" />
          <div className="community-section__heading" data-reveal>
            <h2 id="community-title">
              You found a product you love.
              <br />
              <span>Find your people here.</span>
            </h2>
            <p>Meet the team, get a first look at what’s next and spend time with people who get why you’re excited about it.</p>
          </div>
          <div className="community-grid">
            <article className="community-card community-card--credit" data-reveal>
              <div className="community-card__copy">
                <h3>
                  Your help matters.
                  <br />
                  People can see it.
                </h3>
                <p>
                  Help someone get unstuck and share the credit with others who pitched in.
                  Useful answers earn reputation and can unlock trusted roles in your community.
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
              <span className="community-card__caption">Good help deserves shared credit.</span>
            </article>
            <article className="community-card community-card--passport" data-reveal>
              <div className="community-card__copy">
                <h3>
                  You were there.
                  <br />
                  Make it part of you.
                </h3>
                <p>
                  Collect a stamp from the first demo or the meetup where you finally met.
                  Your passport keeps those moments on your profile, wherever you go in Saibi.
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
              <span className="community-card__caption">Your people. Your shared history.</span>
            </article>
          </div>
        </section>

        <section className="agent-section wrap" aria-labelledby="agent-title" data-reveal>
          <div className="agent-section__scene" aria-hidden="true">
            <div className="agent-section__orbit" />
            <Companion pose="sit" />
          </div>
          <div className="agent-section__copy">
            <p className="m-eyebrow">Meet Sib, your community agent</p>
            <h2 id="agent-title">
              Help with the questions.
              <br />
              Time for the people.
            </h2>
            <p>
              Give members answers from knowledge your team approves, with sources they can check
              and a way to ask a person. Your team gets more room for the conversations that need them.
            </p>
            <ul>
              <li>
                <CheckIcon size={17} />
                A support agent on Pro
              </li>
              <li>
                <CheckIcon size={17} />
                Answers grounded in approved knowledge
              </li>
              <li>
                <CheckIcon size={17} />
                Human handoff when help is needed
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
            <p className="m-eyebrow">Planned pricing</p>
            <h2 id="pricing-title">
              Free for belonging.
              <br />
              Paid for power.
            </h2>
            <p>
              Start with a free home for your team and community. Paid plans add tools for the
              people running it, without charging for every member. These are the plans we’re
              building towards; billing is not open yet.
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
                      : '#waitlist'
                  }
                >
                  {plan.hrefKey === 'contact' ? plan.cta : 'Join the waitlist'}
                  <ArrowRightIcon size={18} />
                </a>
              </article>
            ))}
          </div>
          <p className="pricing__footnote">
            Community plans are priced per server. Features marked planned are still in development.
            Optional Saibi Club member extras will be separate from these plans.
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
              <p className="m-eyebrow">Be here from the beginning</p>
              <h2 id="closing-title">
                Great things start
                <br />
                with <span>your people.</span>
              </h2>
              <div className="closing__actions">
                <WaitlistForm source="landing-footer" compact />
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
          <p>Where product teams and communities meet.</p>
          <a href="#product">Explore Saibi</a>
          <a href="#waitlist">Join the waitlist</a>
          <span>© {new Date().getFullYear()} Saibi</span>
          </footer>
        </div>
      </div>
    </div>
  );
}
