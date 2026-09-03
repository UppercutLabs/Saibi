import { useEffect } from 'react';
import { CheckCircleIcon, InfoIcon, WarningIcon, XIcon } from '@phosphor-icons/react';

import { useStore } from '../../state/store';
import { IconButton } from '../ui/primitives';

const TONE = {
  info: { color: 'var(--accent-text)', Icon: InfoIcon },
  success: { color: 'var(--positive)', Icon: CheckCircleIcon },
  warning: { color: 'var(--warning)', Icon: WarningIcon },
} as const;

/**
 * Toasts confirm actions that change shared state: a solution accepted, a role
 * unlocked, a room closed. They live in a polite live region so the
 * confirmation reaches a screen reader as well as the eye.
 */
export function Toasts() {
  const { state, dispatch } = useStore();

  useEffect(() => {
    if (state.toasts.length === 0) return;
    const timers = state.toasts.map((toast) =>
      setTimeout(() => dispatch({ type: 'dismiss-toast', id: toast.id }), 6000),
    );
    return () => timers.forEach(clearTimeout);
  }, [state.toasts, dispatch]);

  if (state.toasts.length === 0) return null;

  return (
    <div className="toasts" role="status" aria-live="polite">
      {state.toasts.slice(-4).map((toast) => {
        const { color, Icon } = TONE[toast.tone];
        return (
          <div key={toast.id} className="toast" style={{ '--toast-color': color } as React.CSSProperties}>
            <Icon size={17} weight="fill" style={{ color, flex: 'none' }} aria-hidden="true" />
            <div className="toast__text">
              <p className="toast__title">{toast.title}</p>
              {toast.detail && <p className="toast__detail">{toast.detail}</p>}
            </div>
            <IconButton
              label="Dismiss"
              onClick={() => dispatch({ type: 'dismiss-toast', id: toast.id })}
            >
              <XIcon size={13} />
            </IconButton>
          </div>
        );
      })}
    </div>
  );
}
