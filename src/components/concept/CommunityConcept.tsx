import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  BellIcon,
  CalendarBlankIcon,
  CheckIcon,
  ChatCircleIcon,
  GearSixIcon,
  HouseIcon,
  MapPinIcon,
  MegaphoneIcon,
  PlusIcon,
  PlanetIcon,
  SparkleIcon,
  UsersIcon,
  VideoCameraIcon,
  GithubLogoIcon,
} from '@phosphor-icons/react';
import { navigate, useLocation } from '../../auth/navigation';
import './concept.css';
import { people } from './conceptData';
import { Person } from './Members';
import {
  ActivityPanel,
  CommunityRail,
  Spaces,
  HomeActivity,
  Conversation,
  VoiceRoom,
} from './CommunityActivity';

type View =
  | 'home'
  | 'updates'
  | 'update'
  | 'events'
  | 'event'
  | 'people'
  | 'profile'
  | 'manage'
  | 'chat'
  | 'voice';
const views: View[] = [
  'home',
  'updates',
  'update',
  'events',
  'event',
  'people',
  'profile',
  'manage',
  'chat',
  'voice',
];
const gatherings = [
  {
    title: 'A first look. With the people building it.',
    date: '18',
    month: 'SEP',
    when: 'Friday, 18 September · 17:00 BST',
    place: 'Online · live demo + conversation',
    type: 'digital',
  },
  {
    title: 'Orbit, offline. London edition.',
    date: '24',
    month: 'SEP',
    when: 'Thursday, 24 September · 18:30 BST',
    place: 'Shoreditch, London · community meetup',
    type: 'irl',
  },
];
function Button({
  children,
  onClick,
  secondary = false,
}: {
  children: ReactNode;
  onClick: () => void;
  secondary?: boolean;
}) {
  return (
    <button className={`oc-button ${secondary ? 'oc-button--secondary' : ''}`} onClick={onClick}>
      {children}
    </button>
  );
}
function Cover({ small = false }: { small?: boolean }) {
  return (
    <div
      className={`oc-cover ${small ? 'oc-cover--small' : ''}`}
      aria-label="Orbit Sessions: a first look at shared projects"
    >
      <div className="oc-cover__top">
        <span>ORBIT / SESSIONS</span>
        <span>SEP 18</span>
      </div>
      <div className="oc-orbits" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <strong>
        Good things
        <br />
        take shape
        <br />
        <em>together.</em>
      </strong>
      <span className="oc-cover__foot">A first look at shared projects.</span>
    </div>
  );
}

export default function CommunityConcept() {
  const location = useLocation();
  const raw = new URLSearchParams(location.split('?')[1]).get('view') as View;
  const view = views.includes(raw) ? raw : 'home';
  const selectedChannel = new URLSearchParams(location.split('?')[1]).get('space') ?? 'general';
  const openChat = (id = 'general') => navigate(`/concept?view=chat&space=${id}`);
  const go = (next: View) => navigate(`/concept?view=${next}`);
  const [going, setGoing] = useState(false);
  const [following, setFollowing] = useState(false);
  const [liked, setLiked] = useState(false);
  const [notice, setNotice] = useState('');
  const [reply, setReply] = useState('');
  const [replies, setReplies] = useState<string[]>([]);
  const [interests, setInterests] = useState(['Design', 'London']);
  const [draft, setDraft] = useState('A few things we learned from you this month');
  const [body, setBody] = useState(
    'Your conversations shaped our next chapter. Join us on Friday for an early look at shared projects.',
  );
  const [published, setPublished] = useState<{ title: string; body: string } | null>(null);
  const [editor, setEditor] = useState(false);
  const [welcome, setWelcome] = useState(false);
  useEffect(() => {
    document.title = 'Orbit community · Saibi concept';
    document.querySelector('.oc-main')?.scrollTo?.(0, 0);
    document.getElementById('oc-title')?.focus();
  }, [view]);
  const nav = [
    { id: 'home', label: 'Home', icon: HouseIcon },
    { id: 'updates', label: 'Updates', icon: MegaphoneIcon },
    { id: 'events', label: 'Gatherings', icon: CalendarBlankIcon },
    { id: 'people', label: 'People', icon: UsersIcon },
  ] as const;
  const active =
    view === 'update'
      ? 'updates'
      : view === 'event'
        ? 'events'
        : view === 'profile'
          ? 'people'
          : view;
  const replyForm = (
    <form
      className="oc-reply"
      onSubmit={(e) => {
        e.preventDefault();
        if (reply.trim()) {
          setReplies([...replies, reply.trim()]);
          setReply('');
        }
      }}
    >
      <label htmlFor="oc-reply">Join the conversation</label>
      <textarea
        id="oc-reply"
        value={reply}
        onChange={(e) => setReply(e.target.value)}
        placeholder="A thought, a question, something you're excited about…"
        required
        maxLength={2000}
      />
      <button className="oc-button" type="submit">
        Post reply <ArrowRightIcon size={15} />
      </button>
    </form>
  );
  const eventCard = (index: number) => {
    const e = gatherings[index];
    return (
      <button
        className="oc-event-row"
        onClick={() => {
          if (index === 0) go('event');
          else
            setNotice(
              'London meetup · 24 September, 18:30 BST. Hosted by Amara in Shoreditch: bring something you’re making, or just come for the conversation. Full meetup booking is outside this concept.',
            );
        }}
      >
        <span className="oc-date">
          <small>{e.month}</small>
          {e.date}
        </span>
        <span>
          <strong>{e.title}</strong>
          <small>{e.place}</small>
        </span>
        <ArrowUpRightIcon size={19} />
      </button>
    );
  };
  return (
    <div className="oc">
      <div className="oc-preview">
        <span>
          <strong>Saibi / next chapter</strong>
          <span className="oc-preview__note">
            Interactive concept · fictional community · changes reset on reload
          </span>
        </span>
        <a href="/app">
          Current app <ArrowUpRightIcon size={13} />
        </a>
      </div>
      <div className="oc-layout">
        <CommunityRail />
        <aside className="oc-sidebar">
          <a className="oc-saibi" href="/">
            <img src="/saibi-wordmark-dark.png" alt="Saibi" />
          </a>
          <div className="oc-community">
            <span className="oc-mark">
              <PlanetIcon size={29} weight="duotone" />
            </span>
            <div>
              <strong>Orbit</strong>
              <small>
                <span className="oc-online-dot" /> 128 online · 2,847 members
              </small>
            </div>
          </div>
          <nav aria-label="Community">
            {nav.map((n) => (
              <button
                key={n.id}
                aria-current={active === n.id ? 'page' : undefined}
                onClick={() => go(n.id)}
              >
                <n.icon size={19} weight={active === n.id ? 'fill' : 'regular'} />
                {n.label}
                {n.id === 'updates' && <span className="oc-dot" />}
              </button>
            ))}
          </nav>
          <Spaces
            selected={view === 'chat' ? selectedChannel : ''}
            onSelect={openChat}
            onVoice={() => go('voice')}
          />
          <div className="oc-sidebar__bottom">
            <button className={view === 'manage' ? 'is-active' : ''} onClick={() => go('manage')}>
              <GearSixIcon size={18} />
              Founder view <span>Preview</span>
            </button>
            <button className="oc-self" onClick={() => go('profile')}>
              <Person small />
              <span>
                <strong>Maya Chen</strong>
                <small>Your place in Orbit</small>
              </span>
            </button>
          </div>
        </aside>
        <main className="oc-main">
          <header className="oc-topbar">
            <span>
              Orbit <span>/</span>{' '}
              {view === 'manage'
                ? 'Manage community'
                : view === 'chat'
                  ? 'Conversations'
                  : view === 'voice'
                    ? 'The studio'
                    : nav.find((n) => n.id === active)?.label}
            </span>
            <button
              onClick={() =>
                setNotice('You’re caught up. Your next gathering is Friday’s shared projects demo.')
              }
              aria-label="Your notifications"
            >
              <BellIcon size={19} />
              <span className="oc-dot" />
            </button>
          </header>
          {notice && (
            <div className="oc-notice" role="status">
              {notice}
              <button onClick={() => setNotice('')} aria-label="Dismiss notification">
                ×
              </button>
            </div>
          )}
          <div className="oc-content" key={view + selectedChannel}>
            {view === 'chat' && (
              <Conversation
                key={selectedChannel}
                channel={selectedChannel}
                onEvent={() => go('event')}
              />
            )}
            {view === 'voice' && <VoiceRoom />}
            {view === 'home' && (
              <>
                <div className="oc-page-head">
                  <div>
                    <p className="oc-label">FRIDAY, 11 SEPTEMBER · YOUR COMMUNITY</p>
                    <h1 id="oc-title" tabIndex={-1}>
                      Good to have you here, Maya.
                    </h1>
                    <p>A little closer to what’s next. A little closer to your people.</p>
                  </div>
                  <button className="oc-profile-link" onClick={() => go('profile')}>
                    <Person />
                    Your community profile <ArrowRightIcon size={16} />
                  </button>
                </div>
                <HomeActivity onChat={() => openChat()} onVoice={() => go('voice')} />
                <div className="oc-home-grid">
                  <section>
                    <div className="oc-section-head">
                      <h2>From the people building Orbit</h2>
                      <button onClick={() => go('updates')}>
                        All updates <ArrowRightIcon size={14} />
                      </button>
                    </div>
                    <article className="oc-feature">
                      <div className="oc-feature__art">
                        <span>THE NEXT CHAPTER</span>
                        <div className="oc-project-art" aria-hidden="true">
                          <i>
                            Ideas worth keeping.<span>Shared projects / early look</span>
                          </i>
                          <i>
                            Room for everyone.<span>Maya, Jonah + you</span>
                          </i>
                        </div>
                        <strong>
                          Yours.
                          <br />
                          Ours.
                          <br />
                          <em>What’s next.</em>
                        </strong>
                      </div>
                      <div className="oc-feature__body">
                        <div className="oc-byline">
                          <Person index={1} small />
                          <span>
                            Jonah, co-founder <small>Yesterday · 3 min read</small>
                          </span>
                        </div>
                        <h2>{published?.title ?? 'A more shared kind of workspace.'}</h2>
                        <p>
                          {published?.body ??
                            'You’ve been showing us what happens when an idea has room to grow. Now we’re making more room for the people around it.'}
                        </p>
                        <button className="oc-text-action" onClick={() => go('update')}>
                          Read Jonah’s update <ArrowRightIcon size={16} />
                        </button>
                      </div>
                    </article>
                  </section>
                  <aside className="oc-home-aside">
                    <div className="oc-section-head">
                      <h2>Make time for your people</h2>
                    </div>
                    <article className="oc-gathering">
                      <Cover small />
                      <div className="oc-gathering__body">
                        <p className="oc-label">LIVE DEMO + CONVERSATION</p>
                        <h3>A first look, together.</h3>
                        <p>18 September · 17:00 BST</p>
                        <div className="oc-attendees">
                          <Person small />
                          <Person index={1} small />
                          <Person index={2} small />
                          <span>{going ? 'You + 42 others' : '42 people are going'}</span>
                        </div>
                        <Button onClick={() => go('event')}>
                          {going ? 'View your gathering' : 'You’re invited'}
                          <ArrowRightIcon size={16} />
                        </Button>
                      </div>
                    </article>
                    <div className="oc-note">
                      <MapPinIcon size={20} />
                      <div>
                        <strong>Your people, a little closer.</strong>
                        <p>London’s next meetup is on 24 September.</p>
                        <button onClick={() => go('events')}>
                          Explore gatherings <ArrowRightIcon size={14} />
                        </button>
                      </div>
                    </div>
                  </aside>
                </div>
                <section className="oc-made">
                  <div className="oc-section-head">
                    <h2>Made by someone here</h2>
                    <span>Good ideas travel between people.</span>
                  </div>
                  <button className="oc-showcase" onClick={() => go('profile')}>
                    <div className="oc-showcase__art">
                      <span>FIELD NOTES</span>
                      <strong>
                        A small book
                        <br />
                        of everyday
                        <br />
                        <em>possibilities.</em>
                      </strong>
                      <span>BY MAYA CHEN / MADE WITH ORBIT</span>
                    </div>
                    <div>
                      <p className="oc-label">COMMUNITY SPOTLIGHT</p>
                      <h3>“I finally made room for the ideas I kept putting off.”</h3>
                      <p>
                        Maya’s weekly creative practice started in Orbit. In August, she shared it
                        with everyone at our studio session.
                      </p>
                      <span className="oc-text-action">
                        Meet Maya <ArrowRightIcon size={15} />
                      </span>
                    </div>
                  </button>
                </section>
                <p className="oc-end">
                  <CheckIcon size={16} /> You’re caught up. Stay a while, or go make something.
                </p>
              </>
            )}
            {view === 'updates' && (
              <>
                <PageHeading
                  title="The story, as it happens."
                  label="UPDATES FROM ORBIT"
                  description="What’s changing, what we’re learning, and where we’re going together."
                />
                <div className="oc-update-list">
                  {[
                    published?.title ?? 'A more shared kind of workspace.',
                    'Small improvements. Made from your everyday.',
                    'What a month of making looks like.',
                  ].map((title, i) => (
                    <button
                      key={title}
                      onClick={() => {
                        if (i === 0) go('update');
                        else
                          setNotice(
                            i === 1
                              ? '4 September: quicker search, clearer sharing and a calmer project view. Thanks to everyone who shared the little things getting in their way.'
                              : '28 August: 26 people joined our studio session. Maya shared Field Notes, and Amara brought the first London meetup stories back to the group.',
                          );
                      }}
                    >
                      <span className={`oc-update-tile oc-update-tile--${i}`}>
                        {['Next, together.', 'A little better.', 'Made here.'][i]}
                      </span>
                      <span>
                        <small>
                          {
                            [
                              '10 SEP · FROM THE FOUNDERS',
                              '04 SEP · PRODUCT NOTES',
                              '28 AUG · COMMUNITY',
                            ][i]
                          }
                        </small>
                        <h2>{title}</h2>
                        <p>
                          {
                            [
                              'Our next chapter starts with the people around your ideas.',
                              'The details you asked us to pay attention to.',
                              'Your projects, your experiments, your first meetups.',
                            ][i]
                          }
                        </p>
                        <span className="oc-text-action">
                          Read the update <ArrowRightIcon size={14} />
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
            {view === 'update' && (
              <>
                <Back onClick={() => go('updates')}>All updates</Back>
                <div className="oc-reading-grid">
                  <article className="oc-story">
                    <p className="oc-label">FROM THE FOUNDERS · 10 SEPTEMBER 2026</p>
                    <h1 id="oc-title" tabIndex={-1}>
                      {published?.title ?? 'A more shared kind of workspace.'}
                    </h1>
                    <div className="oc-byline">
                      <Person index={1} />
                      <span>
                        Jonah Ellis <small>Co-founder, Orbit · 3 min read</small>
                      </span>
                    </div>
                    <p className="oc-story__lead">
                      {published?.body ??
                        'Your best ideas rarely happen alone. We want Orbit to feel that way, too.'}
                    </p>
                    <p>
                      Over the last month, we’ve watched you use Orbit for all sorts of things:
                      collecting inspiration, shaping a new business, finding a little space for a
                      creative habit.
                    </p>
                    <p>
                      Something kept coming up in our conversations. You wanted to bring someone
                      into an idea earlier, while it was still a little unfinished.
                    </p>
                    <blockquote>
                      “I don’t want to present a finished thing. I want to invite someone into it.”
                      <cite>Maya, at our August studio session</cite>
                    </blockquote>
                    <h2>Here’s what we’re trying.</h2>
                    <p>
                      Shared projects give your ideas a place to grow with other people. Invite
                      someone in, collect things together, and keep the context close. We’re
                      starting small and learning as we go.
                    </p>
                    <p>
                      On Friday, we’ll walk through an early version, talk about the decisions
                      behind it, and leave plenty of time for your questions. You don’t need to be
                      technical. Bring your curiosity.
                    </p>
                    <div className="oc-story__actions">
                      <Button secondary onClick={() => setLiked(!liked)}>
                        {liked ? <CheckIcon /> : <SparkleIcon />}
                        {liked ? 'You and 28 people appreciate this' : 'Appreciate this · 28'}
                      </Button>
                      <Button secondary onClick={() => setFollowing(!following)}>
                        {following ? <CheckIcon /> : <BellIcon />}
                        {following ? 'Following this story' : 'Keep me in the loop'}
                      </Button>
                    </div>
                    <section className="oc-discussion">
                      <h2>A conversation, not a broadcast.</h2>
                      <div className="oc-comment">
                        <Person index={2} small />
                        <p>
                          <strong>
                            Amara <small>Yesterday</small>
                          </strong>
                          This is exactly what we were talking about at the London meetup. Bringing
                          a friend on Friday!
                        </p>
                      </div>
                      {replies.map((r, i) => (
                        <div className="oc-comment" key={i}>
                          <Person small />
                          <p>
                            <strong>
                              Maya <small>Just now</small>
                            </strong>
                            {r}
                          </p>
                        </div>
                      ))}
                      {replyForm}
                    </section>
                  </article>
                  <aside className="oc-story-aside">
                    <Cover small />
                    <h3>See it with us.</h3>
                    <p>
                      Friday, 18 September
                      <br />
                      17:00–18:00 BST · Online
                    </p>
                    <Button onClick={() => go('event')}>
                      Come to the demo <ArrowRightIcon size={16} />
                    </Button>
                    <div className="oc-aside-note">
                      <GithubLogoIcon size={20} />
                      <p>
                        Behind this update
                        <br />
                        <strong>Shared projects · preview release</strong>
                      </p>
                      <small>
                        Product activity becomes a story for everyone. Founder-reviewed, before it’s
                        shared.
                      </small>
                    </div>
                  </aside>
                </div>
              </>
            )}
            {view === 'events' && (
              <>
                <PageHeading
                  title="See you here. Or out there."
                  label="GATHERINGS"
                  description="Small conversations, first looks and familiar faces. Find a reason to get together."
                />
                <div className="oc-events-grid">
                  <Cover />
                  <div>
                    <p className="oc-label">NEXT UP · ONLINE</p>
                    <h2>A first look. With the people building it.</h2>
                    <p>
                      See shared projects before launch, meet the team and ask what’s on your mind.
                    </p>
                    <p>18 September · 17:00 BST</p>
                    <Button onClick={() => go('event')}>
                      Explore the gathering <ArrowRightIcon size={16} />
                    </Button>
                  </div>
                </div>
                <div className="oc-section-head">
                  <h2>On the calendar</h2>
                  <span>September 2026</span>
                </div>
                {eventCard(0)}
                {eventCard(1)}
                <div className="oc-past">
                  <p className="oc-label">WE WERE HERE</p>
                  <h2>A month of familiar faces.</h2>
                  <p>
                    Our August studio session brought 26 people together. Maya shared her field
                    notes; Amara announced our next London meetup.
                  </p>
                  <button className="oc-text-action" onClick={() => go('profile')}>
                    A little history, on Maya’s passport <ArrowRightIcon size={15} />
                  </button>
                </div>
              </>
            )}
            {view === 'event' && (
              <>
                <Back onClick={() => go('events')}>All gatherings</Back>
                <div className="oc-event-grid">
                  <article>
                    <Cover />
                    <p className="oc-label oc-spaced">ORBIT SESSIONS / 04 · DIGITAL GATHERING</p>
                    <h1 id="oc-title" tabIndex={-1}>
                      A first look. With the people building it.
                    </h1>
                    <p className="oc-story__lead">
                      An hour together, before shared projects goes out into the world.
                    </p>
                    <p>
                      Join Jonah and the team for an early demo. We’ll show you what we’ve been
                      making, share what’s still rough, and open the floor. Come to listen, ask a
                      question or just put a face to a familiar name.
                    </p>
                    <h2 className="oc-spaced">An easy hour.</h2>
                    <ol className="oc-agenda">
                      <li>
                        <time>17:00</time>
                        <span>Settle in. Say hello.</span>
                      </li>
                      <li>
                        <time>17:10</time>
                        <span>A look inside shared projects</span>
                      </li>
                      <li>
                        <time>17:30</time>
                        <span>Your questions, our honest answers</span>
                      </li>
                      <li>
                        <time>17:55</time>
                        <span>What happens next</span>
                      </li>
                    </ol>
                    <div className="oc-note">
                      <ChatCircleIcon size={23} />
                      <div>
                        <strong>Something you’d like us to cover?</strong>
                        <p>Leave a question in the announcement conversation.</p>
                        <button onClick={() => go('update')}>
                          Join the conversation <ArrowRightIcon size={14} />
                        </button>
                      </div>
                    </div>
                  </article>
                  <aside className="oc-rsvp">
                    <p className="oc-label">MAKE A LITTLE SPACE</p>
                    <h2>Friday, 18 September</h2>
                    <p>
                      17:00–18:00 BST
                      <br />
                      Your local time: Europe/London
                    </p>
                    <p className="oc-icon-line">
                      <VideoCameraIcon size={19} />
                      Online · link shared with attendees
                    </p>
                    <div className="oc-attendees">
                      <Person index={1} small />
                      <Person index={2} small />
                      <Person small />
                      <span>{going ? 'You + 42 others' : '42 people are going'}</span>
                    </div>
                    <Button onClick={() => setGoing(!going)}>
                      {going ? (
                        <>
                          <CheckIcon size={18} />
                          You’re going · cancel RSVP
                        </>
                      ) : (
                        <>
                          I’ll be there <ArrowRightIcon size={16} />
                        </>
                      )}
                    </Button>
                    <p className="oc-rsvp__status" role="status">
                      {going
                        ? 'You’re on the sample guest list. Your RSVP also appears on Home.'
                        : 'Free to join. Cameras optional. Curiosity encouraged.'}
                    </p>
                    <hr />
                    <div className="oc-byline">
                      <Person index={1} />
                      <span>
                        Hosted by Jonah <small>Co-founder · Orbit</small>
                      </span>
                    </div>
                    <div className="oc-event-stamp">
                      <span>O / 04</span>
                      <div>
                        <strong>A moment for your passport.</strong>
                        <p>
                          Attend the session to receive its stamp. An RSVP alone doesn’t earn it.
                        </p>
                      </div>
                    </div>
                    <button className="oc-text-action" onClick={() => go('update')}>
                      The story behind this gathering <ArrowRightIcon size={14} />
                    </button>
                  </aside>
                </div>
              </>
            )}
            {view === 'people' && (
              <>
                <PageHeading
                  title="The people make the place."
                  label="YOUR ORBIT"
                  description="Different things brought us here. There’s usually something we share."
                />
                <div className="oc-people">
                  {people.map((p, i) => (
                    <button
                      onClick={() => {
                        if (i === 0) go('profile');
                        else
                          setNotice(
                            i === 1
                              ? 'Jonah Ellis · Co-founder of Orbit, based in Bristol. Hosting Friday’s shared projects demo. You can talk with Jonah under his latest update.'
                              : i === 2
                                ? 'Amara Okafor · London chapter host. Brings people together over things they’re making. Next gathering: Shoreditch, 24 September.'
                                : `${p.name} · ${p.role}. ${p.status}.`,
                          );
                      }}
                      key={p.name}
                    >
                      <Person index={i} />
                      <h2>{p.name}</h2>
                      <p>{p.role}</p>
                      <span>
                        {['Design · London', 'Product · Bristol', 'Community · London', 'Illustration · Barcelona', 'Design · London', 'Creative coding · Berlin'][i]}
                      </span>
                      <span className="oc-text-action">
                        Meet a member <ArrowRightIcon size={15} />
                      </span>
                    </button>
                  ))}
                </div>
                <div className="oc-past">
                  <MapPinIcon size={25} />
                  <h2>A familiar face, closer to home.</h2>
                  <p>
                    The London chapter meets once a month. It starts with a shared interest and
                    usually ends with a few new friends.
                  </p>
                  <Button secondary onClick={() => go('events')}>
                    Find the next gathering <ArrowRightIcon size={16} />
                  </Button>
                </div>
              </>
            )}
            {view === 'profile' && (
              <>
                <Back onClick={() => go('people')}>People in Orbit</Back>
                <div className="oc-profile-cover">
                  <span>PART OF THE STORY.</span>
                  <span>ORBIT / MAYA</span>
                </div>
                <div className="oc-profile-head">
                  <Person />
                  <div>
                    <p className="oc-label">YOUR COMMUNITY PROFILE</p>
                    <h1 id="oc-title" tabIndex={-1}>
                      Maya Chen
                    </h1>
                    <p>Designer, collector of ideas, occasional maker of actual things.</p>
                    <span>
                      <MapPinIcon size={14} />
                      London · Here since June 2026
                    </span>
                  </div>
                </div>
                <div className="oc-profile-grid">
                  <article>
                    <h2>Your place in Orbit</h2>
                    <p>
                      “I came for somewhere to put my ideas. I stayed for the people who encouraged
                      me to do something with them.”
                    </p>
                    <div className="oc-interest">
                      <p>
                        Things you connect over <small>Select to edit your sample profile</small>
                      </p>
                      {['Design', 'London', 'Creative habits', 'Indie business'].map((t) => (
                        <button
                          key={t}
                          aria-pressed={interests.includes(t)}
                          onClick={() =>
                            setInterests(
                              interests.includes(t)
                                ? interests.filter((i) => i !== t)
                                : [...interests, t],
                            )
                          }
                        >
                          {interests.includes(t) ? <CheckIcon size={13} /> : <PlusIcon size={13} />}{' '}
                          {t}
                        </button>
                      ))}
                    </div>
                    <h2 className="oc-spaced">A little history together.</h2>
                    <div className="oc-history">
                      {[
                        [
                          '10 SEP',
                          'A voice in what’s next',
                          'Jonah featured your idea in the shared projects update.',
                        ],
                        [
                          '28 AUG',
                          'A little courage, shared',
                          'You showed Field Notes at our studio session.',
                        ],
                        ['20 AUG', 'Your people, offline', 'Your first London community evening.'],
                        ['12 JUN', 'You found your Orbit', 'Joined before our public launch.'],
                      ].map(([date, title, text]) => (
                        <div key={date}>
                          <span>{date}</span>
                          <div>
                            <strong>{title}</strong>
                            <p>{text}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                    <Button secondary onClick={() => go('update')}>
                      Read the update you’re part of <ArrowRightIcon size={15} />
                    </Button>
                  </article>
                  <aside className="oc-passport">
                    <p className="oc-label">YOUR SAIBI PASSPORT</p>
                    <h2>You were here.</h2>
                    <p>Shared moments. Yours to keep.</p>
                    <div className="oc-stamps">
                      <div>
                        <span>
                          ORBIT
                          <br />
                          <b>LONDON</b>
                          <small>20 AUG 2026</small>
                        </span>
                      </div>
                      <div>
                        <span>
                          STUDIO
                          <br />
                          <b>SESSION</b>
                          <small>28 AUG 2026</small>
                        </span>
                      </div>
                    </div>
                    <p className="oc-passport__note">
                      Awarded by the hosts after attendance. These moments travel with your Saibi
                      profile.
                    </p>
                    <hr />
                    <h3>Recognition in this community</h3>
                    <p className="oc-recognition">
                      <SparkleIcon size={18} /> Founding member
                    </p>
                    <p className="oc-recognition">
                      <MegaphoneIcon size={18} /> Community spotlight
                    </p>
                    <small>
                      Recognition tells your story. It doesn’t grant moderation permissions.
                    </small>
                  </aside>
                </div>
              </>
            )}
            {view === 'manage' && (
              <>
                <PageHeading
                  title="Make people feel part of it."
                  label="FOUNDER VIEW"
                  description="A few thoughtful things to do for your community today."
                />
                <div className="oc-manage-actions">
                  <Button onClick={() => setEditor(!editor)}>
                    <PlusIcon size={18} />
                    Share an update
                  </Button>
                  <Button secondary onClick={() => go('event')}>
                    <CalendarBlankIcon size={18} />
                    Review your next gathering
                  </Button>
                </div>
                {editor && (
                  <form
                    className="oc-editor"
                    onSubmit={(e) => {
                      e.preventDefault();
                      setPublished({ title: draft.trim(), body: body.trim() });
                      setEditor(false);
                      setNotice(
                        'Published in this concept. Open Updates or Home to see your story.',
                      );
                    }}
                  >
                    <h2>A note from the team</h2>
                    <label>
                      Title
                      <input
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        required
                        maxLength={120}
                      />
                    </label>
                    <label>
                      Your update
                      <textarea
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        required
                        maxLength={3000}
                      />
                    </label>
                    <button className="oc-button" type="submit">
                      Publish sample update <ArrowRightIcon size={15} />
                    </button>
                  </form>
                )}
                <div className="oc-manage-grid">
                  <section>
                    <h2>A little attention goes a long way.</h2>
                    <div className="oc-task">
                      <Person index={2} />
                      <div>
                        <strong>Three new people joined this week.</strong>
                        <p>
                          Amara introduced them in the London chapter. A hello from you would mean a
                          lot.
                        </p>
                        <Button secondary onClick={() => setWelcome(!welcome)}>
                          {welcome ? (
                            <>
                              <CheckIcon size={15} />
                              Welcome drafted
                            </>
                          ) : (
                            'Draft a personal welcome'
                          )}
                        </Button>
                        {welcome && (
                          <p className="oc-draft-note">
                            “Welcome to Orbit! What brought you here, and what are you hoping to
                            make?”
                            <br />
                            <small>Sample draft only · no message sent.</small>
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="oc-task">
                      <SparkleIcon size={25} />
                      <div>
                        <strong>Maya shared something worth seeing.</strong>
                        <p>Field Notes is a lovely example of what people make with Orbit.</p>
                        <button className="oc-text-action" onClick={() => go('profile')}>
                          See Maya’s community story <ArrowRightIcon size={14} />
                        </button>
                      </div>
                    </div>
                    <div className="oc-task">
                      <ChatCircleIcon size={25} />
                      <div>
                        <strong>The next chapter has people talking.</strong>
                        <p>
                          Amara is bringing a friend to the demo. Join the conversation before
                          Friday.
                        </p>
                        <button className="oc-text-action" onClick={() => go('update')}>
                          Read and reply <ArrowRightIcon size={14} />
                        </button>
                      </div>
                    </div>
                  </section>
                  <aside className="oc-launch-plan">
                    <p className="oc-label">ONE CONNECTED EXPERIENCE</p>
                    <h2>The shared projects preview</h2>
                    <ol>
                      <li>
                        <CheckIcon />{' '}
                        <button onClick={() => go('update')}>
                          Tell the story <small>Published 10 September</small>
                        </button>
                      </li>
                      <li>
                        <CalendarBlankIcon />
                        <button onClick={() => go('event')}>
                          Bring people together <small>18 September · 42 RSVPs</small>
                        </button>
                      </li>
                      <li>
                        <ChatCircleIcon />
                        <span>
                          Keep the conversation going<small>Questions attached to the update</small>
                        </span>
                      </li>
                      <li>
                        <SparkleIcon />
                        <span>
                          Remember the moment<small>Hosts award attendance stamps</small>
                        </span>
                      </li>
                      <li>
                        <MegaphoneIcon />
                        <span>
                          Share what comes next<small>Recap draft after the session</small>
                        </span>
                      </li>
                    </ol>
                  </aside>
                </div>
                <div className="oc-integration">
                  <GithubLogoIcon size={27} />
                  <div>
                    <h3>Your product gives you a starting point.</h3>
                    <p>
                      Example: a GitHub release becomes an update draft. Add the story, choose the
                      audience, then publish. Integration setup is a future implementation.
                    </p>
                  </div>
                  <Button
                    secondary
                    onClick={() => {
                      setEditor(true);
                      setDraft('Shared projects: your early look is here');
                      setBody(
                        'We’ve prepared an early version of shared projects. Here’s what it means for the things you make with Orbit…',
                      );
                      setNotice(
                        'Example release draft prepared. Review it above before publishing.',
                      );
                    }}
                  >
                    Try a release draft <ArrowRightIcon size={15} />
                  </Button>
                </div>
              </>
            )}
          </div>
        </main>
        <ActivityPanel
          onChat={() => openChat()}
          onVoice={() => go('voice')}
          onProfile={() => go('people')}
        />
      </div>
    </div>
  );
}
function PageHeading({
  title,
  label,
  description,
}: {
  title: string;
  label: string;
  description: string;
}) {
  return (
    <div className="oc-page-head">
      <div>
        <p className="oc-label">{label}</p>
        <h1 id="oc-title" tabIndex={-1}>
          {title}
        </h1>
        <p>{description}</p>
      </div>
    </div>
  );
}
function Back({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button className="oc-back" onClick={onClick}>
      <ArrowLeftIcon size={15} />
      {children}
    </button>
  );
}
