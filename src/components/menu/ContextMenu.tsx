import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';

import { isAction, type MenuSpec } from './types';
import './context-menu.css';

interface OpenMenu {
  spec: MenuSpec;
  x: number;
  y: number;
  /** the element the menu was opened from, so focus can return to it */
  origin: HTMLElement | null;
}

interface ContextMenuValue {
  open: (spec: MenuSpec, at: { x: number; y: number }, origin?: HTMLElement | null) => void;
  close: () => void;
  /**
   * Builds an `onContextMenu` handler that opens `spec`, while leaving the
   * native menu alone anywhere it would be harmful to replace.
   */
  handler: (build: () => MenuSpec) => (event: ReactMouseEvent) => void;
}

const Ctx = createContext<ContextMenuValue | null>(null);

/**
 * Places where the browser's own menu must survive: text inputs and editable
 * regions (cut, paste, spelling, dictionary), links (open in new tab, copy
 * address), images, and any element that opts out. Holding Shift also falls
 * through to the native menu everywhere, as a universal escape hatch.
 */
function shouldPreserveNative(event: ReactMouseEvent): boolean {
  if (event.shiftKey) return true;
  const target = event.target as HTMLElement | null;
  if (!target) return false;
  return Boolean(
    target.closest(
      'input, textarea, [contenteditable="true"], a[href], img, video, audio, [data-native-menu]',
    ),
  );
}

export function ContextMenuProvider({ children }: { children: ReactNode }) {
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const listRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ x: 0, y: 0 });

  const close = useCallback(() => {
    setMenu((current) => {
      current?.origin?.focus?.();
      return null;
    });
    setActiveIndex(-1);
  }, []);

  const open = useCallback<ContextMenuValue['open']>((spec, at, origin) => {
    setMenu({ spec, x: at.x, y: at.y, origin: origin ?? null });
    setPosition(at);
    setActiveIndex(-1);
  }, []);

  const handler = useCallback<ContextMenuValue['handler']>(
    (build) => (event) => {
      if (shouldPreserveNative(event)) return;
      event.preventDefault();
      event.stopPropagation();
      open(build(), { x: event.clientX, y: event.clientY }, event.currentTarget as HTMLElement);
    },
    [open],
  );

  // Keep the menu inside the viewport, flipping rather than clamping so the
  // cursor never lands on top of an item.
  useLayoutEffect(() => {
    if (!menu || !listRef.current) return;
    const rect = listRef.current.getBoundingClientRect();
    const margin = 8;
    let { x, y } = menu;
    if (x + rect.width + margin > window.innerWidth) x = Math.max(margin, x - rect.width);
    if (y + rect.height + margin > window.innerHeight) y = Math.max(margin, y - rect.height);
    setPosition({ x, y });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const actions = menu.spec.items.filter(isAction);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setActiveIndex((current) => {
          let next = current;
          for (let i = 0; i < actions.length; i++) {
            next = (next + step + actions.length) % actions.length;
            if (!actions[next].disabled) return next;
          }
          return current;
        });
        return;
      }
      if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        setActiveIndex(event.key === 'Home' ? 0 : actions.length - 1);
        return;
      }
      if (event.key === 'Enter' || event.key === ' ') {
        const action = actions[activeIndex];
        if (action && !action.disabled) {
          event.preventDefault();
          close();
          action.onSelect();
        }
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (!listRef.current?.contains(event.target as Node)) close();
    };

    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('resize', close);
    window.addEventListener('blur', close);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('blur', close);
    };
  }, [menu, activeIndex, close]);

  // Move DOM focus onto the menu so a screen reader announces it and the
  // arrow-key handling above has somewhere to report from.
  useEffect(() => {
    if (menu) listRef.current?.focus();
  }, [menu]);

  const value = useMemo(() => ({ open, close, handler }), [open, close, handler]);

  // Action items are numbered up front rather than counted during render, so
  // the arrow-key index and the rendered order can never disagree.
  const actionIndexById = new Map<string, number>();
  menu?.spec.items.filter(isAction).forEach((item, index) => actionIndexById.set(item.id, index));

  return (
    <Ctx.Provider value={value}>
      {children}
      {menu && (
        <div
          ref={listRef}
          className="ctxmenu"
          role="menu"
          tabIndex={-1}
          aria-label={menu.spec.title ?? 'Actions'}
          style={{ left: position.x, top: position.y }}
          onContextMenu={(e) => e.preventDefault()}
        >
          {menu.spec.title && <div className="ctxmenu__title">{menu.spec.title}</div>}
          {menu.spec.items.map((item) => {
            if (item.kind === 'separator') return <div key={item.id} className="ctxmenu__rule" role="separator" />;
            if (item.kind === 'heading')
              return (
                <div key={item.id} className="ctxmenu__heading" role="presentation">
                  {item.label}
                </div>
              );

            const index = actionIndexById.get(item.id) ?? -1;
            return (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                className="ctxmenu__item"
                data-danger={item.danger || undefined}
                data-active={index === activeIndex || undefined}
                disabled={item.disabled}
                title={item.disabled ? item.disabledReason : undefined}
                aria-keyshortcuts={item.shortcut}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => {
                  close();
                  item.onSelect();
                }}
              >
                <span className="ctxmenu__icon" aria-hidden="true">
                  {item.icon}
                </span>
                <span className="ctxmenu__label">{item.label}</span>
                {item.checked && (
                  <span className="ctxmenu__check" aria-hidden="true">
                    ✓
                  </span>
                )}
                {item.shortcut && <span className="ctxmenu__shortcut">{item.shortcut}</span>}
              </button>
            );
          })}
        </div>
      )}
    </Ctx.Provider>
  );
}

export function useContextMenu(): ContextMenuValue {
  const value = useContext(Ctx);
  if (!value) throw new Error('useContextMenu must be used inside ContextMenuProvider');
  return value;
}
