import { useEffect, useMemo, useState } from 'react';
import {
  CheckIcon,
  CopyIcon,
  GearSixIcon,
  PuzzlePieceIcon,
  XIcon,
} from '@phosphor-icons/react';

import {
  customSpaceBootstrapPrompt,
  getCustomSpace,
  publishCustomSpace,
  subscribeCustomSpace,
  unpublishCustomSpace,
  updateCustomSpaceBrief,
} from '../../adapters/customSpaces';
import { memberById } from '../../data/members';
import { serverById } from '../../data/servers';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../state/store';
import type { CustomSpaceInstall, CustomSpaceRecord, Space } from '../../types/domain';
import { Button, Chip, EmptyState, IconButton } from '../ui/primitives';
import { CustomSpaceApp } from './CustomSpaceApp';
import './custom-space.css';

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'Not set';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(displayValue).join('\n');
  return JSON.stringify(value);
}

export function CustomSpace({ space }: { space: Space }) {
  const { state, dispatch } = useStore();
  const server = serverById(space.serverId);
  const permissions = usePermissions(space.id);
  const [install, setInstall] = useState<CustomSpaceInstall | null>(null);
  const [records, setRecords] = useState<CustomSpaceRecord[]>([]);
  const [brief, setBrief] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [developerToolsOpen, setDeveloperToolsOpen] = useState(false);
  const [previewRevision, setPreviewRevision] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const load = (showLoading: boolean) => {
      if (showLoading) setLoading(true);
      void getCustomSpace(space.id)
        .then((result) => {
          if (cancelled) return;
          setInstall(result.install);
          setRecords(result.records);
          setBrief(result.install.agentInstructions);
          setError(null);
        })
        .catch((cause) => {
          if (!cancelled) {
            setError(cause instanceof Error ? cause.message : 'Could not load this custom space.');
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    };
    const unsubscribe = subscribeCustomSpace(space.id, () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => load(false), 120);
    });
    load(true);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      unsubscribe();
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

  const publish = async () => {
    setPublishing(true);
    setError(null);
    try {
      const next = await publishCustomSpace(space.id);
      setInstall(next);
      setPreviewRevision(null);
      setDeveloperToolsOpen(false);
      dispatch({
        type: 'push-toast',
        toast: { title: `${space.name} v${next.publishedVersion} is live`, tone: 'success' },
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not publish this custom space.');
    } finally {
      setPublishing(false);
    }
  };

  const unpublish = async () => {
    setUnpublishing(true);
    setError(null);
    try {
      const next = await unpublishCustomSpace(space.id);
      setInstall(next);
      setPreviewRevision(null);
      setDeveloperToolsOpen(false);
      dispatch({
        type: 'push-toast',
        toast: { title: `${space.name} is now unpublished`, tone: 'success' },
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not unpublish this custom space.');
    } finally {
      setUnpublishing(false);
    }
  };

  if (loading) return <div className="customspace__loading">Loading custom space…</div>;

  if (error && !install) {
    return <EmptyState icon={<PuzzlePieceIcon />} title="Custom space unavailable" body={error} />;
  }

  if (!install) return null;

  const manifest = install.manifest;
  const isApp = manifest.schemaVersion === 2;
  const display = manifest.schemaVersion === 1 ? manifest.display : null;
  const fields = [
    ...new Map(
      manifest.recordTypes
        .flatMap((type) => type.fields)
        .map((field) => [field.name, field]),
    ).values(),
  ];
  const canManage = permissions.can('manage.spaces');
  const isPublished = install.status === 'published';
  const previewUnpublished = previewRevision === install.updatedAt;
  const showUnpublishedPreview = canManage && !isPublished && previewUnpublished;
  const viewer = memberById(state.currentMemberId);
  const recordDetails = (record: CustomSpaceRecord) => {
    const recordType = manifest.recordTypes.find((type) => type.name === record.recordType);
    const displayFields = new Set([
      display?.titleField,
      display?.summaryField,
      display?.statusField,
    ].filter(Boolean));
    return (recordType?.fields ?? fields).filter(
      (field) => !displayFields.has(field.name) && record.data[field.name] !== undefined,
    );
  };

  return (
    <div
      className="customspace"
      data-layout={display?.layout ?? 'app'}
      data-runtime={isApp ? 'app' : 'records'}
      data-status={install.status}
      data-visible={isPublished || showUnpublishedPreview ? 'true' : 'false'}
    >
      {canManage && !developerToolsOpen && (
        <IconButton
          className="customspace__tools-trigger"
          label="Open custom space developer tools"
          onClick={() => setDeveloperToolsOpen(true)}
        >
          <GearSixIcon size={17} />
        </IconButton>
      )}

      {canManage && developerToolsOpen && (
        <section className="customspace__setup" data-overlay>
          <div className="customspace__setup-head">
            <div>
              <p className="customspace__eyebrow">Developer setup</p>
              <h3>Build this space with an agent</h3>
              <p>
                Save the brief, then paste the generated prompt into Codex or another MCP client.
                Agent changes appear here automatically; publish only after you have reviewed them.
              </p>
            </div>
            <Chip tone={install.status === 'published' ? 'positive' : 'warning'}>
              {install.status} · v{install.publishedVersion}
            </Chip>
            <IconButton
              className="customspace__tools-close"
              label="Close custom space developer tools"
              onClick={() => setDeveloperToolsOpen(false)}
            >
              <XIcon size={17} />
            </IconButton>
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

          {!isPublished && (
            <p className="customspace__draft-note">
              Members see the Under Construction screen until this space is published.
            </p>
          )}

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
            {!isPublished && (
              <Button
                size="sm"
                onClick={() => {
                  setPreviewRevision(previewUnpublished ? null : install.updatedAt);
                  setDeveloperToolsOpen(false);
                }}
              >
                {previewUnpublished ? 'Show construction screen' : 'Preview unpublished app'}
              </Button>
            )}
            {!isPublished ? (
              <Button
                size="sm"
                variant="primary"
                loading={publishing}
                onClick={() => void publish()}
              >
                Publish v{install.publishedVersion + 1}
              </Button>
            ) : (
              <Button
                size="sm"
                variant="danger"
                loading={unpublishing}
                onClick={() => void unpublish()}
              >
                Unpublish
              </Button>
            )}
          </div>

          <details className="customspace__prompt">
            <summary>Preview generated prompt</summary>
            <pre>{prompt}</pre>
          </details>
        </section>
      )}

      <section className="customspace__content" aria-label={`${space.name} custom space`}>
        {!isPublished && !showUnpublishedPreview ? (
          <div className="customspace__construction" role="status">
            <img
              src="https://img.itch.zone/aW1hZ2UvNjY5Njc3LzM2NTIxNzcuZ2lm/original/jhrXYp.gif"
              alt=""
              draggable={false}
              referrerPolicy="no-referrer"
            />
            <p>Under Construction</p>
          </div>
        ) : isApp ? (
          <CustomSpaceApp
            space={space}
            install={install}
            manifest={manifest}
            records={records}
            viewer={viewer}
            onRecordUpserted={(record) => {
              setRecords((current) => [
                record,
                ...current.filter((item) => item.id !== record.id),
              ]);
            }}
            onRecordDeleted={(key) => {
              const externalKey = `member:${viewer.id}:${key}`;
              setRecords((current) => current.filter((record) => !(
                record.createdBy === viewer.id && record.externalKey === externalKey
              )));
            }}
            onToast={(title, tone) => dispatch({
              type: 'push-toast',
              toast: { title, tone },
            })}
          />
        ) : records.length === 0 ? (
          <EmptyState
            icon={<PuzzlePieceIcon />}
            title="The layout is ready; it needs a record"
            body={
              canManage
                ? `The ${manifest.recordTypes.map((type) => type.label).join(' and ')} manifest is loaded. Ask the connected agent to add a representative record, then it will appear here automatically.`
                : 'The community team has not added any content yet.'
            }
          />
        ) : display?.layout === 'table' ? (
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
          <div className={`customspace__records customspace__records--${display?.layout ?? 'cards'}`}>
            {records.map((record) => (
              <article className="customspace__record" key={record.id}>
                {display?.statusField && record.data[display.statusField] !== undefined && (
                  <Chip>{displayValue(record.data[display.statusField])}</Chip>
                )}
                <h4>{displayValue(record.data[display?.titleField ?? 'title'])}</h4>
                {display?.summaryField && <p>{displayValue(record.data[display.summaryField])}</p>}
                {recordDetails(record).length > 0 && (
                  <dl className="customspace__record-fields">
                    {recordDetails(record).map((field) => (
                      <div key={field.name}>
                        <dt>{field.label ?? field.name}</dt>
                        <dd>{displayValue(record.data[field.name])}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
