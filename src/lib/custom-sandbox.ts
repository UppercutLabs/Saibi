export const CUSTOM_APP_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'img-src data: blob:',
  'font-src data:',
  'media-src data: blob:',
  "connect-src 'none'",
  "frame-src 'none'",
  "object-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ');

/** The host writes the first head and policy; app markup can never precede it. */
export function sandboxDocument(source: string): string {
  const parsed = new DOMParser().parseFromString(source, 'text/html');
  // The app cannot weaken our policy, refresh to an external page, or supply a base URL.
  parsed.querySelectorAll('base, meta[http-equiv]').forEach((node) => node.remove());
  return `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${CUSTOM_APP_CSP}"><meta name="viewport" content="width=device-width,initial-scale=1">${parsed.head.innerHTML}</head><body>${parsed.body.innerHTML}</body></html>`;
}
