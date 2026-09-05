import { useEffect, useRef, useSyncExternalStore } from 'react';

const KEY = 'saibi.marketing.motion';
const EVENT = 'saibi:motion';
let fallbackEnabled = true;
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)');
function snapshot() {
  if (reducedMotion()?.matches) return false;
  try {
    return localStorage.getItem(KEY) !== 'paused';
  } catch {
    return fallbackEnabled;
  }
}
function subscribe(callback: () => void) {
  const media = reducedMotion();
  media?.addEventListener('change', callback);
  window.addEventListener(EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    media?.removeEventListener('change', callback);
    window.removeEventListener(EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}
export function useMotion() {
  const enabled = useSyncExternalStore(subscribe, snapshot, () => false);
  const reduced = Boolean(reducedMotion()?.matches);
  const toggle = () => {
    fallbackEnabled = !enabled;
    try {
      localStorage.setItem(KEY, enabled ? 'paused' : 'playing');
    } catch {
      /* optional preference */
    }
    window.dispatchEvent(new Event(EVENT));
  };
  return { enabled, reduced, toggle };
}

/** Animate entry once; content remains visible if JS or IntersectionObserver is unavailable. */
export function useReveals(enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || !enabled || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
      },
      { threshold: 0.12 },
    );
    root.classList.add('has-reveals');
    root.querySelectorAll('[data-reveal]').forEach((element) => observer.observe(element));
    return () => {
      observer.disconnect();
      root.classList.remove('has-reveals');
    };
  }, [enabled]);
  return ref;
}
