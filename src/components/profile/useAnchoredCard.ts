import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Positioning and dismissal for a card hung off something that was clicked.
 *
 * Shared because the fiddly parts — flipping to the other side when there is no
 * room, clamping to the viewport, closing on Escape or an outside pointer —
 * are the same for a member's card and an agent's, and two copies would drift.
 */
export function useAnchoredCard(anchor: DOMRect, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: -9999, top: -9999 });

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const margin = 12;
    // Prefer the left of the anchor; flip to the right when it will not fit.
    let left = anchor.left - rect.width - 10;
    if (left < margin) left = anchor.right + 10;
    let top = anchor.top - 8;
    if (top + rect.height + margin > window.innerHeight) {
      top = Math.max(margin, window.innerHeight - rect.height - margin);
    }
    setPosition({ left, top });
  }, [anchor]);

  useEffect(() => {
    ref.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [onClose]);

  return { ref, position };
}
