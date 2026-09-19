import { useEffect, useState } from 'react';
import { previewInvite, type InvitePreview } from '../adapters/invites';
import { normalizeInvite } from '../auth/navigation';

export function useInvitePreview(code?: string) {
  const normalized = normalizeInvite(code ?? '');
  const [result, setResult] = useState<{
    code: string; preview: InvitePreview | null; error: string | null;
  } | null>(null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!normalized) return;
    let active = true;
    void previewInvite(normalized).then(
      (preview) => { if (active) setResult({ code: normalized, preview, error: null }); },
      () => { if (active) setResult({ code: normalized, preview: null, error: 'We couldn’t check this invitation. Please try again.' }); },
    );
    return () => { active = false; };
  }, [normalized, attempt]);
  const current = result?.code === normalized ? result : null;
  return {
    preview: current?.preview ?? null,
    loading: Boolean(normalized && !current),
    invalid: Boolean(normalized && current && !current.preview && !current.error),
    error: current?.error ?? null,
    retry: () => { setResult(null); retry((n) => n + 1); },
  };
}
