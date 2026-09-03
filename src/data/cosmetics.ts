import type { Cosmetic } from '../types/domain';

/**
 * The cosmetic catalogue.
 *
 * Every item is a template plus at most two palette colours plus an optional
 * whitelisted accent. That is the entire expressive surface. A creator cannot
 * submit CSS, a selector, an image or a size, which is what stops a cosmetic
 * from covering a moderation control or impersonating a role colour.
 *
 * Items are global to the member who owns them, so cosmetics earned in one
 * server can be worn in another. `serverId` records where an item came from,
 * not where it may be used.
 */
export const cosmetics: Cosmetic[] = [
  /* ------------------------------------------------------------- frames */
  {
    id: 'cos-frame-founder',
    kind: 'frame',
    name: 'Founder crest',
    serverId: 'srv-hermes',
    source: { kind: 'role', roleName: 'Founder' },
    owned: false,
    style: { template: 'crest', colors: ['#ef143e', '#f0a202'], accent: 'star' },
  },
  {
    id: 'cos-frame-orbit',
    kind: 'frame',
    name: 'Orbit',
    serverId: 'srv-hermes',
    source: { kind: 'achievement', requirement: 'Fifty accepted answers in this server' },
    owned: true,
    style: { template: 'orbit', colors: ['#4f5fef', '#4fd1e0'], accent: 'orbit' },
  },
  {
    id: 'cos-frame-ring',
    kind: 'frame',
    name: 'Hairline ring',
    serverId: null,
    source: { kind: 'purchase', price: 120 },
    owned: true,
    style: { template: 'ring', colors: ['#a4abc2'], accent: 'none' },
  },
  {
    id: 'cos-frame-dual',
    kind: 'frame',
    name: 'Double band',
    serverId: null,
    source: { kind: 'purchase', price: 180 },
    owned: true,
    style: { template: 'dual-ring', colors: ['#8b5cf6', '#ec4899'], accent: 'none' },
  },
  {
    id: 'cos-frame-notch',
    kind: 'frame',
    name: 'Notch',
    serverId: 'srv-halyard',
    source: { kind: 'event', eventName: 'Halyard 1.0 release stream' },
    owned: true,
    style: { template: 'notch', colors: ['#10736e', '#4fd6c9'], accent: 'wave' },
  },
  {
    id: 'cos-frame-crest',
    kind: 'frame',
    name: 'Chapter crest',
    serverId: 'srv-hermes',
    source: { kind: 'achievement', requirement: 'Host five chapter events' },
    owned: false,
    style: { template: 'crest', colors: ['#f0a202', '#ef143e'], accent: 'spark' },
  },

  /* ------------------------------------------------------------ banners */
  {
    id: 'cos-banner-ember',
    kind: 'banner',
    name: 'Ember',
    serverId: 'srv-hermes',
    source: { kind: 'role', roleName: 'Founder' },
    owned: false,
    style: { template: 'linear', colors: ['#3a1620', '#d81339'] },
  },
  {
    id: 'cos-banner-dusk',
    kind: 'banner',
    name: 'Dusk',
    serverId: null,
    source: { kind: 'purchase', price: 240 },
    owned: true,
    style: { template: 'arc', colors: ['#1b2049', '#4f5fef'] },
  },
  {
    id: 'cos-banner-london',
    kind: 'banner',
    name: 'London chapter',
    serverId: 'srv-hermes',
    source: { kind: 'event', eventName: 'Hermes Run Club, fifty mornings' },
    owned: true,
    style: { template: 'split', colors: ['#2f2326', '#f0a202'] },
  },
  {
    id: 'cos-banner-tessel',
    kind: 'banner',
    name: 'Grid proof',
    serverId: 'srv-tessel',
    source: { kind: 'event', eventName: 'Tessel Mono launch' },
    owned: true,
    style: { template: 'grid', colors: ['#241a3d', '#8b5cf6'] },
  },
  {
    id: 'cos-banner-slate',
    kind: 'banner',
    name: 'Halyard slate',
    serverId: 'srv-halyard',
    source: { kind: 'purchase', price: 200 },
    owned: false,
    style: { template: 'flat', colors: ['#0e2b2b'] },
  },

  /* ------------------------------------------- custom emoji and stickers */
  {
    id: 'cos-emoji-shipit',
    kind: 'emoji',
    name: 'shipit',
    serverId: 'srv-hermes',
    source: { kind: 'role', roleName: 'Member' },
    owned: true,
    glyph: '🚢',
    style: { template: 'flat', colors: ['#d81339'] },
  },
  {
    id: 'cos-emoji-trace',
    kind: 'emoji',
    name: 'trace',
    serverId: 'srv-hermes',
    source: { kind: 'role', roleName: 'Member' },
    owned: true,
    glyph: '🧵',
    style: { template: 'flat', colors: ['#4f5fef'] },
  },
  {
    id: 'cos-emoji-flake',
    kind: 'emoji',
    name: 'flaky',
    serverId: 'srv-hermes',
    source: { kind: 'role', roleName: 'Member' },
    owned: true,
    glyph: '🎲',
    style: { template: 'flat', colors: ['#f0a202'] },
  },
  {
    id: 'cos-sticker-lgtm',
    kind: 'sticker',
    name: 'Looks good',
    serverId: 'srv-hermes',
    source: { kind: 'achievement', requirement: 'Complete ten reviews' },
    owned: true,
    glyph: '✅',
    style: { template: 'flat', colors: ['#12b886'] },
  },
  {
    id: 'cos-sticker-morning',
    kind: 'sticker',
    name: 'Run club morning',
    serverId: 'srv-hermes',
    source: { kind: 'event', eventName: 'Hermes Run Club' },
    owned: false,
    glyph: '🌅',
    style: { template: 'flat', colors: ['#f0a202'] },
  },

  /* ------------------------------------------------------------- badges */
  {
    id: 'cos-badge-founder',
    kind: 'badge',
    name: 'Founder',
    serverId: 'srv-hermes',
    source: { kind: 'role', roleName: 'Founder' },
    owned: false,
    glyph: '★',
    style: { template: 'flat', colors: ['#ef143e'] },
  },
  {
    id: 'cos-badge-helper',
    kind: 'badge',
    name: 'Hundred answers',
    serverId: 'srv-hermes',
    source: { kind: 'achievement', requirement: 'Hundred accepted answers' },
    owned: true,
    glyph: '◆',
    style: { template: 'flat', colors: ['#12b886'] },
  },
  {
    id: 'cos-badge-chapter',
    kind: 'badge',
    name: 'Chapter regular',
    serverId: 'srv-hermes',
    source: { kind: 'event', eventName: 'Twenty chapter events attended' },
    owned: true,
    glyph: '◉',
    style: { template: 'flat', colors: ['#f0a202'] },
  },
];

export const cosmeticById = (id: string | null): Cosmetic | undefined =>
  id ? cosmetics.find((c) => c.id === id) : undefined;

/** Custom emoji available in the composer picker for a given server. */
export const serverEmoji = (serverId: string): Cosmetic[] =>
  cosmetics.filter((c) => c.kind === 'emoji' && c.serverId === serverId);


export function replaceCosmetics(next: Cosmetic[]) {
  cosmetics.splice(0, cosmetics.length, ...next);
}
