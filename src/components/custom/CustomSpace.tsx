import { useEffect, useMemo, useState } from 'react';
import { CheckIcon, CopyIcon, PuzzlePieceIcon } from '@phosphor-icons/react';

import {
  customSpaceBootstrapPrompt,
  getCustomSpace,
  updateCustomSpaceBrief,
} from '../../adapters/customSpaces';
import { serverById } from '../../data/servers';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../state/store';
import type { CustomSpaceInstall, CustomSpaceRecord, Space } from '../../types/domain';
import { Button, Chip, EmptyState } from '../ui/primitives';
import './custom-space.css';

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

export function CustomSpace({ space }: { space: Space }) {
  const { dispatch } = useStore();
  const server = serverById(space.serverId);
  const permissions = usePermissions(space.id);
  const [install, setInstall] = useState<CustomSpaceInstall | null>(null);
  const [records, setRecords] = useState<CustomSpaceRecord[]>([]);
  const [brief, setBrief] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getCustomSpace(space.id)
      .then((result) => {
        if (cancelled) return;
        setInstall(result.install);
        setRecords(result.records);
        setBrief(result.install.agentInstructions);
      })
      .catch((cause) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : 'Could not load this custom space.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [space.id]);

  const prompt = useMemo(
    () =>
      customSpaceBootstrapPrompt({
        origin: window.location.origin,
        serverId: server.id,
        serverName: server.name,
        spaceId: space.id,
        spaceName: space.name,
        topic: space.topic,
        agentInstructions: brief,
      }),
    [brief, server.id, server.name, space.id, space.name, space.topic],
  );

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      dispatch({
        type: 'push-toast',
        toast: { title: 'Agent setup prompt copied', tone: 'success' },
      });
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const saveBrief = async () => {
    setSaving(true);
    setError(null);
    try {
      const next = await updateCustomSpaceBrief(space.id, brief);
      setInstall(next);
      dispatch({ type: 'push-toast', toast: { title: 'Developer brief saved', tone: 'success' } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the developer brief.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="customspace__loading">Loading custom space…</div>;

  if (error && !install) {
    return <EmptyState icon={<PuzzlePieceIcon />} title="Custom space unavailable" body={error} />;
  }

  if (!install) return null;

  const { display } = install.manifest;
  const fields = install.manifest.recordTypes.flatMap((type) => type.fields);

  return (
    <div className="customspace" data-layout={display.layout}>
      {permissions.can('manage.spaces') && (
        <section className="customspace__setup">
          <div className="customspace__setup-head">
            <div>
              <p className="customspace__eyebrow">Developer setup</p>
              <h3>Build this space with an agent</h3>
              <p>
                Save the brief, then paste the generated prompt into Codex or another MCP client.
                It is locked to this community and space; credentials are handled by browser OAuth.
              </p>
            </div>
            <Chip tone={install.status === 'published' ? 'positive' : 'warning'}>
              {install.status} · v{install.publishedVersion}
            </Chip>
          </div>

          <label className="field customspace__brief">
            <span className="field__label">What should the developer agent build?</span>
            <textarea
              className="field__input"
              rows={4}
              maxLength={10000}
              value={brief}
              placeholder="Example: A component request board where members propose, discuss and track UI work."
              onChange={(event) => setBrief(event.target.value)}
            />
          </label>

          {error && <p className="customspace__error">{error}</p>}

          <div className="customspace__actions">
            <Button
              size="sm"
              onClick={() => void saveBrief()}
              loading={saving}
              disabled={brief.trim() === install.agentInstructions.trim()}
            >
              Save brief
            </Button>
            <Button
              size="sm"
              variant="primary"
              icon={copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
              onClick={() => void copyPrompt()}
            >
              {copied ? 'Copied' : 'Copy agent setup prompt'}
            </Button>
          </div>

          <details className="customspace__prompt">
            <summary>Preview generated prompt</summary>
            <pre>{prompt}</pre>
          </details>
        </section>
      )}

      <section className="customspace__content">
        <div className="customspace__content-head">
          <div>
            <p className="customspace__eyebrow">Custom space</p>
            <h3>{space.name}</h3>
          </div>
          <Chip>{display.layout}</Chip>
        </div>

        {records.length === 0 ? (
          <EmptyState
            icon={<PuzzlePieceIcon />}
            title="Nothing here yet"
            body={
              permissions.can('manage.spaces')
                ? 'Connect a developer agent with the setup prompt above. It can define the manifest and add the first records through Saibi MCP.'
                : 'The community team is still building this space.'
            }
          />
        ) : display.layout === 'table' ? (
          <div className="customspace__table-wrap">
            <table className="customspace__table">
              <thead>
                <tr>{fields.map((field) => <th key={field.name}>{field.label ?? field.name}</th>)}</tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.id}>
                    {fields.map((field) => <td key={field.name}>{displayValue(record.data[field.name])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className={`customspace__records customspace__records--${display.layout}`}>
            {records.map((record) => (
              <article className="customspace__record" key={record.id}>
                {display.statusField && record.data[display.statusField] !== undefined && (
                  <Chip>{displayValue(record.data[display.statusField])}</Chip>
                )}
                <h4>{displayValue(record.data[display.titleField])}</h4>
                {display.summaryField && <p>{displayValue(record.data[display.summaryField])}</p>}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
