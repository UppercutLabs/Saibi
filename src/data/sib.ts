export interface SibSticker {
  id: 'wave' | 'approve' | 'thinking' | 'celebrate' | 'error' | 'heart';
  name: string;
  src: string;
}

/** The core Sib pack ships with every account. */
export const sibStickers: SibSticker[] = [
  { id: 'wave', name: 'Sib says hello', src: '/sib/stickers/wave.webp' },
  { id: 'approve', name: 'Sib approves', src: '/sib/stickers/approve.webp' },
  { id: 'thinking', name: 'Sib is thinking', src: '/sib/stickers/thinking.webp' },
  { id: 'celebrate', name: 'Sib celebrates', src: '/sib/stickers/celebrate.webp' },
  { id: 'error', name: 'Sib found a bug', src: '/sib/stickers/error.webp' },
  { id: 'heart', name: 'Sib sends some love', src: '/sib/stickers/heart.webp' },
];

const STICKER_MESSAGE = /^\[\[sib-sticker:([a-z-]+)\]\]$/;

export function sibStickerMessage(sticker: SibSticker): string {
  return `[[sib-sticker:${sticker.id}]]`;
}

export function sibStickerFromMessage(body: string): SibSticker | undefined {
  const id = body.trim().match(STICKER_MESSAGE)?.[1];
  return sibStickers.find((sticker) => sticker.id === id);
}
