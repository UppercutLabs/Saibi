import { createClient } from 'npm:@supabase/supabase-js@2.115.0';
import { normaliseWaitlistInput, requestFingerprint } from './core.ts';

const env = (key: string) => Deno.env.get(key) ?? '';
const admin = () => createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});

function cors(req: Request) {
  const origin = req.headers.get('origin') ?? '*';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

function json(req: Request, value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { ...cors(req), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

async function submitToLoops(email: string, source: string): Promise<boolean> {
  const endpoint = env('LOOPS_FORM_ENDPOINT');
  if (!endpoint) return false;
  const url = new URL(endpoint);
  if (url.origin !== 'https://app.loops.so' || !url.pathname.startsWith('/api/newsletter-form/')) {
    throw new Error('The Loops form endpoint is invalid.');
  }
  const body = new URLSearchParams({ email, source, userGroup: 'Saibi launch waitlist' });
  const mailingList = env('LOOPS_MAILING_LIST_ID');
  if (mailingList) body.set('mailingLists', mailingList);
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error('Loops rejected the waitlist submission.');
  const result = await response.json().catch(() => null);
  return result?.success === true;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return json(req, { error: 'Method not allowed.' }, 405);

  try {
    const length = Number(req.headers.get('content-length') ?? 0);
    if (length > 8_000) return json(req, { error: 'Request too large.' }, 413);
    const input = normaliseWaitlistInput(await req.json());

    // A filled honeypot receives the same public response without storing data.
    if (input.website) return json(req, { success: true, confirmationRequired: false });

    const ip = req.headers.get('cf-connecting-ip')
      ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
      ?? 'unknown';
    const fingerprint = await requestFingerprint(ip, env('WAITLIST_HASH_SALT') || env('SUPABASE_URL'));
    const db = admin();
    const { data: accepted, error: attemptError } = await db
      .rpc('claim_launch_waitlist_attempt', { p_fingerprint: fingerprint });
    if (attemptError) throw attemptError;
    if (!accepted) {
      return json(req, { error: 'Too many attempts. Please try again shortly.' }, 429);
    }

    const now = new Date().toISOString();
    const { error: signupError } = await db.from('launch_waitlist').upsert({
      email: input.email,
      source: input.source,
      utm_source: input.utmSource,
      utm_medium: input.utmMedium,
      utm_campaign: input.utmCampaign,
      referrer: input.referrer,
      consented_at: now,
      updated_at: now,
      provider: env('LOOPS_FORM_ENDPOINT') ? 'loops' : null,
      provider_status: 'stored',
    }, { onConflict: 'email' });
    if (signupError) throw signupError;

    let submitted = false;
    try {
      submitted = await submitToLoops(input.email, input.source);
    } catch {
      // The first-party record is retained for a later retry or export.
    }
    if (env('LOOPS_FORM_ENDPOINT')) {
      await db.from('launch_waitlist').update({
        provider_status: submitted ? 'submitted' : 'provider-error',
        updated_at: new Date().toISOString(),
      }).eq('email', input.email);
    }

    return json(req, { success: true, confirmationRequired: submitted });
  } catch (error) {
    const message = error instanceof Error && error.message === 'Enter a valid email address.'
      ? error.message
      : 'The waitlist could not be reached. Please try again.';
    return json(req, { error: message }, message.startsWith('Enter') ? 400 : 500);
  }
});
