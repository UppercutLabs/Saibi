import { useEffect, useState } from 'react';
import {
  listOwnAttachments,
  removeOwnAttachment,
  type PrivateAttachment,
} from '../../adapters/attachments';
import { useStore } from '../../state/store';
import { Button, EmptyState, Modal } from '../ui/primitives';
export function AttachmentStorage({ onClose }: { onClose: () => void }) {
  const { state } = useStore();
  const demo = state.currentMemberId === 'demo-viewer';
  const [files, setFiles] = useState<PrivateAttachment[]>([]),
    [loading, setLoading] = useState(!demo),
    [error, setError] = useState(''),
    [revision, setRevision] = useState(0),
    [selected, setSelected] = useState<PrivateAttachment | null>(null),
    [removing, setRemoving] = useState(false);
  useEffect(() => {
    if (demo) return;
    let active = true;
    setLoading(true);
    void listOwnAttachments()
      .then((rows) => {
        if (active) {
          setFiles(rows);
          setError('');
        }
      })
      .catch((e) => {
        if (active) setError(e.message ?? 'Could not load files');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [demo, revision]);
  const remove = async () => {
    if (!selected) return;
    setRemoving(true);
    try {
      await removeOwnAttachment(selected.id);
      setSelected(null);
      setRevision((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove file');
    } finally {
      setRemoving(false);
    }
  };
  return (
    <Modal title="Your files and storage" onClose={onClose} width={620}>
      <p>
        {(
          files.reduce((sum, file) => sum + Number(file.byte_size), 0) / 1048576
        ).toFixed(1)}{' '}
        MB of 100 MB used · {files.length} of 100 files. Each file can be up to
        10 MB.
      </p>
      <p>
        Files stay private to their conversation. Removing one makes it
        unavailable wherever you shared it.
      </p>
      {error && (
        <p role="alert">
          {error}{' '}
          <Button onClick={() => setRevision((v) => v + 1)}>Retry</Button>
        </p>
      )}
      {selected ? (
        <section className="library__review">
          <p>
            Remove <strong>{selected.filename}</strong> permanently?
          </p>
          <Button
            variant="danger"
            loading={removing}
            onClick={() => void remove()}
          >
            Remove file
          </Button>{' '}
          <Button disabled={removing} onClick={() => setSelected(null)}>
            Keep file
          </Button>
        </section>
      ) : null}
      {loading ? (
        <p role="status">Loading your files…</p>
      ) : files.length ? (
        <ul>
          {files.map((file) => (
            <li key={file.id} className="library__review">
              <p>
                <strong>{file.filename}</strong> ·{' '}
                {(Number(file.byte_size) / 1024).toFixed(0)} KB
              </p>
              <Button
                size="sm"
                disabled={removing}
                onClick={() => setSelected(file)}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title="No uploaded files"
          body="Your message attachments will appear here."
        />
      )}
    </Modal>
  );
}
