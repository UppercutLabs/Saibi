import type { ReactNode } from 'react';

export interface MenuAction {
  kind?: 'action';
  id: string;
  label: string;
  icon?: ReactNode;
  shortcut?: string;
  onSelect: () => void;
  disabled?: boolean;
  /** why the item is disabled, shown as a hint rather than hiding the item */
  disabledReason?: string;
  danger?: boolean;
  /** rendered as a checkmark, for toggle-style items */
  checked?: boolean;
}

export interface MenuSeparator {
  kind: 'separator';
  id: string;
}

export interface MenuHeading {
  kind: 'heading';
  id: string;
  label: string;
}

export type MenuItem = MenuAction | MenuSeparator | MenuHeading;

export interface MenuSpec {
  /** shown at the top of the menu so the target of the actions is never in doubt */
  title?: string;
  items: MenuItem[];
}

export const isAction = (item: MenuItem): item is MenuAction =>
  item.kind === undefined || item.kind === 'action';
