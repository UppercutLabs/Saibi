/** Date and time formatting, fixed to en-GB so the prototype reads consistently. */

const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
const dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' });
const dayMonthYear = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const weekdayTime = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
});

/**
 * The prototype has a fixed "now" so the fixtures always read as today. A real
 * client would use the wall clock.
 */
/**
 * "Now" used to be frozen so the fixtures always read the same way. Against
 * live data that made every timestamp wrong — a message sent a minute ago
 * rendered as months old — so it is the real clock, read per call.
 */
/** Retained only so date-formatting tests have a fixed reference point. */
export const NOW = new Date('2026-09-03T12:00:00Z');

const now = () => new Date();

export const formatTime = (iso: string) => time.format(new Date(iso));

export const formatEventTime = (iso: string) => weekdayTime.format(new Date(iso));

export function formatDayDivider(iso: string): string {
  const date = new Date(iso);
  const days = daysBetween(date, NOW);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return date.getFullYear() === now().getFullYear() ? dayMonth.format(date) : dayMonthYear.format(date);
}

export function formatRelative(iso: string): string {
  const then = new Date(iso).getTime();
  const diff = now().getTime() - then;
  const minutes = Math.round(diff / 60000);

  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.round(months / 12)}y ago`;
}

export function formatCountdown(iso: string): string {
  const diff = new Date(iso).getTime() - now().getTime();
  if (diff < 0) return 'Happening now';
  const hours = Math.round(diff / 3600000);
  if (hours < 24) return `In ${hours} hours`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'Tomorrow' : `In ${days} days`;
}

export function sameDay(a: string, b: string): boolean {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

/** Minutes between two ISO timestamps, used to group consecutive messages. */
export function minutesBetween(a: string, b: string): number {
  return Math.abs(new Date(a).getTime() - new Date(b).getTime()) / 60000;
}

function daysBetween(a: Date, b: Date): number {
  const startA = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  const startB = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
  return Math.round((startB - startA) / 86400000);
}

export const formatDuration = (minutes: number): string => {
  if (minutes < 60) return `${minutes} minutes`;
  const hours = minutes / 60;
  return hours === 1 ? '1 hour' : `${Number.isInteger(hours) ? hours : hours.toFixed(1)} hours`;
};


/**
 * The other direction: how long until something happens. Used by invite
 * expiries, where a negative result means it has already lapsed.
 */
export function relativeTime(iso: string): string {
  const target = new Date(iso).getTime();
  const diff = target - now().getTime();
  if (diff <= 0) return 'already';

  const minutes = Math.round(diff / 60000);
  if (minutes < 60) return `in ${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `in ${hours}h`;
  const days = Math.round(hours / 24);
  if (days < 30) return `in ${days}d`;
  return `in ${Math.round(days / 30)}mo`;
}
