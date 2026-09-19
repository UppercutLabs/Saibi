// Pages Functions apply headers to both static assets and SPA fallbacks. The
// sandbox gets its own document policy rather than inheriting the app's CSP.
const APP_POLICY = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https: data: blob:", "font-src 'self' data:",
  "media-src 'self' https://*.supabase.co blob:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.github.com https://raw.githubusercontent.com",
  "frame-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');
const SANDBOX_POLICY = [
  "default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'",
  'img-src data: blob:', 'font-src data:', 'media-src data: blob:',
  "connect-src 'none'", "frame-src 'none'", "object-src 'none'",
  "form-action 'none'", "base-uri 'none'", "frame-ancestors 'self'", 'sandbox allow-scripts allow-forms',
].join('; ');

export async function onRequest(context) {
  const upstream = await context.next();
  const response = new Response(upstream.body, upstream);
  // Pages redirects static .html assets to their extensionless canonical URL.
  const pathname = new URL(context.request.url).pathname;
  const sandbox = pathname === '/custom-sandbox.html' || pathname === '/custom-sandbox';
  response.headers.set('Content-Security-Policy', sandbox ? SANDBOX_POLICY : APP_POLICY);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', sandbox ? 'SAMEORIGIN' : 'DENY');
  response.headers.set('Referrer-Policy', sandbox ? 'no-referrer' : 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', sandbox
    ? 'camera=(), microphone=(), display-capture=(), geolocation=()'
    : 'camera=(self), microphone=(self), display-capture=(self), geolocation=()');
  return response;
}
