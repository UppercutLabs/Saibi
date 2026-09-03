import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';

import type { Role, RoleStyleId } from '../../types/domain';
import './primitives.css';
import './role-style.css';

/* ------------------------------------------------------------------ button */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  icon?: ReactNode;
  loading?: boolean;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  loading,
  children,
  className,
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      className={`btn btn--${variant} btn--${size}${className ? ` ${className}` : ''}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="btn__spinner" aria-hidden="true" /> : icon}
      {children}
    </button>
  );
}

/** Square icon-only button. The label is required and becomes the accessible name. */
export function IconButton({
  label,
  active,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean }) {
  return (
    <button
      type="button"
      className={`iconbtn${className ? ` ${className}` : ''}`}
      data-active={active || undefined}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      title={label}
      {...rest}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ badges */

/**
 * Role and reputation are shown in visibly different shapes so they are never
 * mistaken for one another: a role is a coloured square-cornered tag carrying a
 * name, reputation is a monospace number in a neutral pill.
 */
/**
 * The CSS custom properties a role's styling needs. Kept in one place so the
 * badge, the member list, the message author line and the editor preview all
 * paint a role identically.
 */
export function roleStyleVars(
  color: string | null | undefined,
  colorSecondary?: string | null,
): React.CSSProperties {
  const primary = color ?? 'var(--text-secondary)';
  return {
    '--role-color': primary,
    '--role-color-2': colorSecondary ?? primary,
  } as React.CSSProperties;
}

/**
 * A role's name painted in that role's style. `flat` is a plain colour; the
 * premium styles clip a moving gradient to the glyphs, which is why this has to
 * be its own element rather than a colour on whatever is already there.
 */
export function RoleName({
  name,
  color,
  colorSecondary,
  style = 'flat',
  className,
}: {
  name: string;
  color: string | null | undefined;
  colorSecondary?: string | null;
  style?: RoleStyleId;
  className?: string;
}) {
  return (
    <span
      className={className ? `rolename ${className}` : 'rolename'}
      data-style={style}
      style={roleStyleVars(color, colorSecondary)}
    >
      {name}
    </span>
  );
}

export function RoleBadge({ role, size = 'md' }: { role: Role; size?: 'sm' | 'md' }) {
  return (
    <span
      className={`rolebadge rolebadge--${size}`}
      style={roleStyleVars(role.color ?? 'var(--text-muted)', role.colorSecondary)}
    >
      <span className="rolebadge__dot" aria-hidden="true" />
      <RoleName
        name={role.name}
        color={role.color ?? 'var(--text-muted)'}
        colorSecondary={role.colorSecondary}
        style={role.style ?? 'flat'}
      />
    </span>
  );
}

export function ReputationBadge({
  value,
  label = 'reputation',
  size = 'md',
}: {
  value: number;
  label?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <span className={`repbadge repbadge--${size}`} title={`${value} ${label} in this server`}>
      <span className="repbadge__value">{value.toLocaleString('en-GB')}</span>
      <span className="repbadge__label">{label}</span>
    </span>
  );
}

export function Chip({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: 'neutral' | 'accent' | 'positive' | 'warning' | 'danger' | 'agent';
  className?: string;
}) {
  return <span className={`chip chip--${tone}${className ? ` ${className}` : ''}`}>{children}</span>;
}

/* ------------------------------------------------------------------ layout */

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      {icon && (
        <div className="empty__icon" aria-hidden="true">
          {icon}
        </div>
      )}
      <p className="empty__title">{title}</p>
      <p className="empty__body">{body}</p>
      {action && <div className="empty__action">{action}</div>}
    </div>
  );
}

/** Skeleton shaped like the content it stands in for, not a generic spinner. */
export function Skeleton({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={`skeleton${className ? ` ${className}` : ''}`} aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className="skeleton__line" style={{ width: `${92 - i * 14}%` }} />
      ))}
    </div>
  );
}

export function SectionLabel({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="sectionlabel">
      <span>{children}</span>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------- modal */

export function Modal({
  title,
  description,
  onClose,
  children,
  width = 720,
  footer,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  width?: number;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !ref.current) return;

      // Focus stays inside the dialog while it is open.
      const focusable = ref.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      previous?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="modal__scrim" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={{ maxWidth: width }}
      >
        <header className="modal__head">
          <div>
            <h2 id={titleId} className="modal__title">
              {title}
            </h2>
            {description && <p className="modal__description">{description}</p>}
          </div>
          <IconButton label="Close" onClick={onClose} className="modal__close">
            <span aria-hidden="true">✕</span>
          </IconButton>
        </header>
        <div className="modal__body">{children}</div>
        {footer && <footer className="modal__foot">{footer}</footer>}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- tabs */

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: { id: T; label: string; count?: number }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          id={`tab-${tab.id}`}
          aria-selected={value === tab.id}
          aria-controls={`panel-${tab.id}`}
          className="tabs__tab"
          data-active={value === tab.id || undefined}
          onClick={() => onChange(tab.id)}
          onKeyDown={(event) => {
            const index = tabs.findIndex((t) => t.id === value);
            if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
              event.preventDefault();
              const step = event.key === 'ArrowRight' ? 1 : -1;
              onChange(tabs[(index + step + tabs.length) % tabs.length].id);
            }
          }}
        >
          {tab.label}
          {tab.count !== undefined && <span className="tabs__count">{tab.count}</span>}
        </button>
      ))}
    </div>
  );
}
