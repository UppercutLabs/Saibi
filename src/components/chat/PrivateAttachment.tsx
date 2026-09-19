import { useEffect, useState } from 'react';
import { DownloadSimpleIcon, FileIcon } from '@phosphor-icons/react';
import { downloadAttachment, getAttachment, type PrivateAttachment as Attachment } from '../../adapters/attachments';

export function PrivateAttachment({ id }: { id: string }) {
  const [file, setFile] = useState<Attachment | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void getAttachment(id).then((result) => {
      if (active) { setFile(result); setLoading(false); }
    }).catch(() => { if (active) { setLoading(false); setError('Couldn’t load this file.'); } });
    return () => { active = false; };
  }, [id]);
  const download = async () => {
    if (!file || busy) return;
    setBusy(true); setError(null);
    try { await downloadAttachment(file); }
    catch { setError('Download failed. Check your connection and whether you still have access.'); }
    finally { setBusy(false); }
  };
  if (loading) return <span className="private-attachment" role="status">Loading file…</span>;
  if (!file) return <span className="private-attachment">{error ?? 'This file is no longer available to you.'}</span>;
  return <span className="private-attachment">
    <FileIcon size={22} />
    <span><strong>{file.filename}</strong><small>{(file.byte_size / 1024).toLocaleString(undefined, { maximumFractionDigits: 1 })} KB · Private attachment</small>{error && <small role="alert">{error}</small>}</span>
    <button type="button" onClick={() => void download()} disabled={busy} aria-label={`Download ${file.filename}`}><DownloadSimpleIcon size={19} />{busy ? 'Downloading…' : 'Download'}</button>
  </span>;
}
