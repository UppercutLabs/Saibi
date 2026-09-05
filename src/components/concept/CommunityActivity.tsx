import { useState } from 'react';
import {
  ArrowRightIcon,
  HashIcon,
  HeadphonesIcon,
  MicrophoneIcon,
  SpeakerHighIcon,
} from '@phosphor-icons/react';
import { people, channels, conversation } from './conceptData';
import { Person } from './Members';
export function CommunityRail() {
  return (
    <aside className="oc-rail" aria-label="Your communities">
      <a href="/" className="oc-rail__home" aria-label="Saibi home">
        <img src="/saibi-wordmark-dark.png" alt="Saibi" />
      </a>
      <span className="oc-rail__rule" />
      <span className="oc-rail__selected" title="Orbit · current community">
        <img src="/concept/communities/orbit.svg" alt="Orbit community" />
        <span className="oc-rail__unread">12</span>
      </span>
      {['prism', 'notch', 'cinder', 'looma'].map((name, i) => (
        <span
          className="oc-rail__community"
          key={name}
          title={`${name[0].toUpperCase() + name.slice(1)} · sample community`}
        >
          <img src={`/concept/communities/${name}.svg`} alt={`${name} community logo`} />
          {i === 0 || i === 2 ? <i aria-label="Unread activity" /> : null}
        </span>
      ))}
      <span className="oc-rail__plus" aria-hidden="true">
        +
      </span>
    </aside>
  );
}
export function Spaces({
  selected,
  onSelect,
  onVoice,
}: {
  selected: string;
  onSelect: (id: string) => void;
  onVoice: () => void;
}) {
  return (
    <div className="oc-spaces">
      <div className="oc-spaces__group">
        <h2>
          CONVERSATIONS <span>⌄</span>
        </h2>
        {channels.slice(0, 4).map((c) => (
          <button
            key={c.id}
            onClick={() => onSelect(c.id)}
            aria-current={selected === c.id ? 'page' : undefined}
          >
            <HashIcon size={15} />
            <span>{c.name}</span>
            {c.unread > 0 && <small>{c.unread}</small>}
          </button>
        ))}
      </div>
      <div className="oc-spaces__group">
        <h2>
          AROUND THE PRODUCT <span>⌄</span>
        </h2>
        {channels.slice(4, 6).map((c) => (
          <button
            key={c.id}
            onClick={() => onSelect(c.id)}
            aria-current={selected === c.id ? 'page' : undefined}
          >
            <HashIcon size={15} />
            <span>{c.name}</span>
            {c.unread > 0 && <small>{c.unread}</small>}
          </button>
        ))}
      </div>
      <div className="oc-spaces__group">
        <h2>
          CLOSER TO HOME <span>⌄</span>
        </h2>
        {channels.slice(6).map((c) => (
          <button
            key={c.id}
            onClick={() => onSelect(c.id)}
            aria-current={selected === c.id ? 'page' : undefined}
          >
            <HashIcon size={15} />
            <span>{c.name}</span>
            {c.unread > 0 && <small>{c.unread}</small>}
          </button>
        ))}
      </div>
      <div className="oc-spaces__group">
        <h2>
          HANG OUT <span>⌄</span>
        </h2>
        <button className="oc-voice-link" onClick={onVoice}>
          <SpeakerHighIcon size={16} />
          <span>The studio</span>
          <small>3</small>
        </button>
        <div className="oc-voice-people">
          {[2, 3, 5].map((i) => (
            <button key={i} onClick={onVoice}>
              <Person index={i} small />
              <span>{people[i].name.split(' ')[0]}</span>
              <MicrophoneIcon size={11} />
            </button>
          ))}
        </div>
        <button onClick={onVoice}>
          <HeadphonesIcon size={15} />
          <span>Quiet company</span>
          <small>6</small>
        </button>
      </div>
    </div>
  );
}
export function ActivityPanel({
  onChat,
  onVoice,
  onProfile,
}: {
  onChat: () => void;
  onVoice: () => void;
  onProfile: () => void;
}) {
  return (
    <aside className="oc-presence">
      <div className="oc-presence__head">
        <span className="oc-online-dot" />
        128 here now <small>2,847 members</small>
      </div>
      <button className="oc-happening" onClick={onVoice}>
        <span className="oc-label">HAPPENING RIGHT NOW</span>
        <strong>
          <SpeakerHighIcon size={16} />A little company.
        </strong>
        <div className="oc-attendees">
          {[2, 3, 5].map((i) => (
            <Person key={i} index={i} small />
          ))}
        </div>
        <p>Amara, Leo and Eli are making things in The studio.</p>
        <span className="oc-text-action">
          Take a look <ArrowRightIcon size={13} />
        </span>
      </button>
      <h2>THE TEAM — 2</h2>
      {[1, 2].map((i) => (
        <MemberRow key={i} index={i} onClick={onProfile} />
      ))}
      <h2>AROUND TODAY — 126</h2>
      {[0, 3, 4, 5].map((i) => (
        <MemberRow key={i} index={i} onClick={onProfile} />
      ))}
      <p className="oc-presence__more">+ 122 more people around</p>
      <div className="oc-presence__recent">
        <h2>A FEW MOMENTS AGO</h2>
        <p>
          <strong>Priya</strong> joined the London chapter <small>8 minutes ago</small>
        </p>
        <p>
          <strong>Jonah</strong> replied to the release conversation <small>12 minutes ago</small>
        </p>
        <button onClick={onChat}>
          Catch up in the lounge <ArrowRightIcon size={13} />
        </button>
      </div>
    </aside>
  );
}
function MemberRow({ index, onClick }: { index: number; onClick: () => void }) {
  const p = people[index];
  return (
    <button className="oc-member-row" onClick={onClick}>
      <span className="oc-member-photo">
        <Person index={index} small />
        <i />
      </span>
      <span>
        <strong>{p.name}</strong>
        <small>{p.status}</small>
      </span>
    </button>
  );
}
export function HomeActivity({ onChat, onVoice }: { onChat: () => void; onVoice: () => void }) {
  return (
    <div className="oc-home-activity">
      <button onClick={onChat}>
        <div className="oc-attendees">
          {[3, 4, 0].map((i) => (
            <Person key={i} index={i} small />
          ))}
        </div>
        <div>
          <strong>The lounge is catching up.</strong>
          <p>“Is ‘a vague idea and a coffee’ a valid reason to come?”</p>
          <small>12 new messages · join the conversation</small>
        </div>
        <ArrowRightIcon size={17} />
      </button>
      <button onClick={onVoice}>
        <span className="oc-voice-symbol">
          <SpeakerHighIcon size={22} />
        </span>
        <div>
          <strong>A few familiar voices.</strong>
          <p>The studio · 3 people hanging out</p>
          <small>Making things, together.</small>
        </div>
        <ArrowRightIcon size={17} />
      </button>
    </div>
  );
}
export function Conversation({ channel, onEvent }: { channel: string; onEvent: () => void }) {
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState<string[]>([]);
  const [reacted, setReacted] = useState<number[]>([]);
  const name = channels.find((c) => c.id === channel)?.name ?? 'the-lounge';
  const special: Record<string, string> = {
    introductions: 'New around here? Tell us a little about yourself. What brought you to Orbit?',
    showcase:
      'A home for your finished things, unfinished things and brave first attempts. Show us what you’re making.',
    feedback: 'What’s working for you? What could feel better? The team reads every conversation.',
    help: 'A little stuck? Ask your people. Chances are someone has been there too.',
    london: 'London people! Our next gathering is 24 September. New faces always welcome.',
    berlin:
      'Hallo Berlin. Coffee, creative projects and a few familiar faces. Who’s around this weekend?',
    'little-wins':
      'Finished a first draft? Finally opened that project? Small things count. Tell us about yours.',
  };
  return (
    <section className="oc-conversation">
      <header>
        <div>
          <p className="oc-label">ORBIT / CONVERSATIONS</p>
          <h1 id="oc-title" tabIndex={-1}>
            # {name}
          </h1>
          <p>
            {special[channel] ??
              'A familiar place to catch up. Product tangents, weekend plans and everything in between.'}
          </p>
        </div>
        <span>
          <span className="oc-online-dot" /> {channel === 'general' ? 86 : 24} around
        </span>
      </header>
      <button className="oc-pinned" onClick={onEvent}>
        <span>PINNED BY JONAH</span>Friday’s first look: shared projects, with the people building
        it.
        <ArrowRightIcon size={15} />
      </button>
      <div className="oc-messages">
        {channel !== 'general' && (
          <div className="oc-message">
            <Person index={channel === 'london' ? 2 : 1} />
            <div>
              <strong>
                {channel === 'london' ? 'Amara Okafor' : 'Jonah Ellis'} <time>09:00</time>
              </strong>
              <p>{special[channel]}</p>
            </div>
          </div>
        )}
        {conversation.map((m, i) => (
          <div key={i}>
            {(i === 0 || i === 4) && (
              <div className="oc-day">
                <span>{i === 0 ? 'Yesterday · 10 September' : 'Today · 11 September'}</span>
              </div>
            )}
            <div className="oc-message">
              <Person index={m.person} />
              <div>
                <strong>
                  {people[m.person].name}
                  {m.person === 1 && <span className="oc-role">TEAM</span>}
                  {m.person === 2 && <span className="oc-role oc-role--host">HOST</span>}
                  <time>{m.time}</time>
                </strong>
                <p>{m.text}</p>
                {m.reactions && (
                  <button
                    className="oc-message-reactions"
                    aria-pressed={reacted.includes(i)}
                    onClick={() =>
                      setReacted(
                        reacted.includes(i) ? reacted.filter((n) => n !== i) : [...reacted, i],
                      )
                    }
                  >
                    {m.reactions}
                    {reacted.includes(i) ? '   · you ♥' : ''}
                  </button>
                )}
                {i === 8 && (
                  <button className="oc-message-event" onClick={onEvent}>
                    <CalendarBlank />
                    <span>
                      <strong>A first look, together.</strong>
                      <small>18 September · 17:00 BST · 42 going</small>
                    </span>
                    <ArrowRightIcon size={16} />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
        {sent.map((m, i) => (
          <div className="oc-message" key={`sent-${i}`}>
            <Person />
            <div>
              <strong>
                Maya Chen <time>Just now</time>
              </strong>
              <p>{m}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="oc-composer">
        <div className="oc-typing">
          <i />
          <i />
          <i />
          <span>
            Priya and Leo are typing <small>· sample activity</small>
          </span>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (message.trim()) {
              setSent([...sent, message.trim()]);
              setMessage('');
            }
          }}
        >
          <label className="sr-only" htmlFor="oc-message-input">
            Message {name}
          </label>
          <input
            id="oc-message-input"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={`Message #${name}`}
            maxLength={3000}
          />
          <button type="submit" disabled={!message.trim()} aria-label="Send sample message">
            <ArrowRightIcon size={19} />
          </button>
        </form>
        <p>Be kind. Be curious. You’re among your people.</p>
      </div>
    </section>
  );
}
function CalendarBlank() {
  return (
    <span className="oc-message-date">
      SEP<strong>18</strong>
    </span>
  );
}
export function VoiceRoom() {
  return (
    <section className="oc-voice-room">
      <p className="oc-label">HANG OUT / THE STUDIO</p>
      <h1 id="oc-title" tabIndex={-1}>
        A little company while you make.
      </h1>
      <p>No agenda. No presentation. Just a few people doing their thing.</p>
      <div className="oc-voice-grid">
        {[2, 3, 5].map((i, n) => (
          <div className={n === 0 ? 'is-speaking' : ''} key={i}>
            <Person index={i} />
            <strong>{people[i].name}</strong>
            <span>
              {n === 0 ? 'Speaking' : 'Listening'}
              <MicrophoneIcon size={14} />
            </span>
          </div>
        ))}
      </div>
      <div className="oc-voice-preview">
        <HeadphonesIcon size={22} />
        <div>
          <strong>You’re previewing a room with people in it.</strong>
          <p>
            Sample participants and speaking state. No microphone, audio connection or call is
            started.
          </p>
        </div>
      </div>
      <div className="oc-voice-chat">
        <h2>Alongside the conversation</h2>
        <div className="oc-message">
          <Person index={3} small />
          <div>
            <strong>
              Leo Martínez <time>09:38</time>
            </strong>
            <p>Quiet making hour? I’m working on that little Barcelona guide.</p>
          </div>
        </div>
        <div className="oc-message">
          <Person index={5} small />
          <div>
            <strong>
              Eli Morgan <time>09:39</time>
            </strong>
            <p>Yes please. I’ve got a blank page and extremely optimistic intentions.</p>
          </div>
        </div>
        <div className="oc-message">
          <Person index={2} small />
          <div>
            <strong>
              Amara Okafor <time>09:40</time>
            </strong>
            <p>That’s all you need. Come as you are.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
