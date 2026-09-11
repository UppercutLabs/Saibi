import { useEffect, useRef } from 'react';
import { SpeakerHighIcon } from '@phosphor-icons/react';

export function Companion({
  className = '',
  pose = 'wave',
}: {
  className?: string;
  pose?: 'wave' | 'sit' | 'sneak';
}) {
  return (
    <div className={`companion ${className}`} aria-hidden="true">
      <img
        className="companion__frame companion__frame--open"
        src={`/sib/poses/${pose}-open.webp`}
        alt=""
        width="900"
        height="900"
      />
      <img
        className="companion__frame companion__frame--blink"
        src={`/sib/poses/${pose}-blink.webp`}
        alt=""
        width="900"
        height="900"
      />
    </div>
  );
}

/** Each plane has its own depth, float timing and object. Pointer motion never re-renders React. */
export function HeroScene({ motion }: { motion: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scene = ref.current;
    if (!scene || !motion || !window.matchMedia('(hover: hover)').matches) return;
    let frame = 0;
    const move = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      const bounds = scene.getBoundingClientRect();
      const x = ((event.clientX - bounds.left) / bounds.width - 0.5) * 18;
      const y = ((event.clientY - bounds.top) / bounds.height - 0.5) * 14;
      frame = requestAnimationFrame(() => {
        scene.style.setProperty('--drift-x', `${x}px`);
        scene.style.setProperty('--drift-y', `${y}px`);
      });
    };
    const reset = () => {
      cancelAnimationFrame(frame);
      scene.style.setProperty('--drift-x', '0px');
      scene.style.setProperty('--drift-y', '0px');
    };
    scene.addEventListener('pointermove', move);
    scene.addEventListener('pointerleave', reset);
    return () => {
      reset();
      scene.removeEventListener('pointermove', move);
      scene.removeEventListener('pointerleave', reset);
    };
  }, [motion]);

  return (
    <div
      className="hero-scene"
      ref={ref}
      aria-label="Example Saibi community home and a preview of planned voice rooms, with Sib waving nearby"
      role="img"
    >
      <div className="hero-scene__orbit hero-scene__orbit--one" aria-hidden="true" />
      <div className="hero-scene__orbit hero-scene__orbit--two" aria-hidden="true" />
      <div className="hero-scene__far" aria-hidden="true">
        <img src="/landing/key-braces.webp" alt="" width="768" height="512" />
      </div>
      <div className="hero-scene__window-plane">
        <div className="hero-scene__window">
          <div className="scene-chrome" aria-hidden="true">
            <span />
            <span />
            <span />
            <b>your team and community, connected</b>
          </div>
          <img
            src="/landing/community-home.webp"
            alt=""
            width="1600"
            height="1000"
            fetchPriority="high"
          />
        </div>
      </div>
      <div className="hero-scene__voice-plane" aria-hidden="true">
        <div className="hero-scene__voice-card">
          <div className="hero-scene__voice-head">
            <span className="hero-scene__voice-icon">
              <SpeakerHighIcon size={16} weight="fill" />
            </span>
            <span>
              <strong>The studio</strong>
              <small>Voice preview · 3 here</small>
            </span>
          </div>
          <div className="hero-scene__voice-people">
            {['amara', 'leo', 'eli'].map((name) => (
              <img
                key={name}
                src={`/concept/portraits/${name}.webp`}
                alt=""
                width="64"
                height="64"
              />
            ))}
            <span>Amara, Leo and Eli are catching up.</span>
          </div>
        </div>
      </div>
      <div className="hero-scene__key-plane" aria-hidden="true">
        <img
          src="/landing/code-key.webp"
          className="hero-scene__key"
          alt=""
          width="1254"
          height="1254"
        />
      </div>
      <div className="hero-scene__bot-plane">
        <Companion />
      </div>
      <span className="hero-scene__floor" aria-hidden="true" />
    </div>
  );
}
