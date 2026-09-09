import { supabase } from '../lib/supabase';

export interface WaitlistSubmission {
  email: string;
  source: string;
  website?: string;
}

export interface WaitlistResult {
  success: true;
  confirmationRequired: boolean;
}

export async function joinLaunchWaitlist(input: WaitlistSubmission): Promise<WaitlistResult> {
  const params = new URLSearchParams(window.location.search);
  const { data, error } = await supabase.functions.invoke('waitlist', {
    body: {
      ...input,
      utmSource: params.get('utm_source'),
      utmMedium: params.get('utm_medium'),
      utmCampaign: params.get('utm_campaign'),
      referrer: document.referrer || null,
    },
  });

  if (error) {
    let message = 'We could not save your place. Please try again.';
    const context = error.context as Response | undefined;
    if (context) {
      const result = await context.clone().json().catch(() => null) as { error?: string } | null;
      if (result?.error) message = result.error;
    }
    throw new Error(message);
  }
  if (!data?.success) throw new Error('We could not save your place. Please try again.');
  return data as WaitlistResult;
}
