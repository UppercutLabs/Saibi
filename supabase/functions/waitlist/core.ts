export interface WaitlistInput {
  email: string;
  source: string;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  referrer: string | null;
  website: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function optionalText(value: unknown, maximum: number): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim().slice(0, maximum);
  return clean || null;
}

export function normaliseWaitlistInput(value: unknown): WaitlistInput {
  if (!value || typeof value !== 'object') throw new Error('Enter a valid email address.');
  const input = value as Record<string, unknown>;
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (email.length > 254 || !EMAIL.test(email)) throw new Error('Enter a valid email address.');

  return {
    email,
    source: optionalText(input.source, 80) ?? 'landing-page',
    utmSource: optionalText(input.utmSource, 120),
    utmMedium: optionalText(input.utmMedium, 120),
    utmCampaign: optionalText(input.utmCampaign, 120),
    referrer: optionalText(input.referrer, 500),
    website: optionalText(input.website, 200) ?? '',
  };
}

export async function requestFingerprint(ip: string, salt: string): Promise<string> {
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${salt}:${ip || 'unknown'}`),
  );
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
