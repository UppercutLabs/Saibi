import { useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowCounterClockwiseIcon,
  PencilSimpleIcon,
  ShieldCheckIcon,
  SparkleIcon,
} from '@phosphor-icons/react';

import { assetPath, uploadPublicFile } from '../../adapters/assets';

import { defaultServerAgent, updateServerAgent } from '../../adapters/agent';
import {
  AGENT_INVARIANTS,
  DEFAULT_SYSTEM_PROMPT,
  fillPrompt,
} from '../../adapters/agentPrompt';
import { members as allMembers } from '../../data/members';
import { serverById } from '../../data/servers';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../state/store';
import type { AgentConfidence, ServerAgent } from '../../types/domain';
import { Button, Chip } from '../ui/primitives';
import './settings.css';

const FLOORS: { id: AgentConfidence; label: string; blurb: string }[] = [
  { id: 'low', label: 'Low', blurb: 'It answers whenever it has anything, and says how sure it is.' },
  { id: 'medium', label: 'Medium', blurb: 'It answers when an article supports the answer. The default.' },
  { id: 'high', label: 'High', blurb: 'Only when an article states the answer outright. Quiet, and rarely wrong.' },
];

/**
 * A server's own support agent.
 *
 * Everything here is per-server and nothing is shared. The knowledge base it
 * reads is this server's, the name is this server's, the limit is this
 * server's. A member who belongs to three communities is talking to three
 * agents, and none of them can see another's articles — that is a property of
 * `agent_corpus()`, which takes the server id and filters every row on it, not
 * of the prompt this client builds.
 */
export function AgentPanel() {
  const { state, dispatch } = useStore();
  const permissions = usePermissions();
  const server = serverById(state.activeServerId);
  // A server with no row yet is edited from the defaults and saved with an
  // upsert. Showing a dead end here was the one path in this panel with no way
  // to turn the agent on.
  const agent = state.agents[server.id] ?? defaultServerAgent(server.id);

  const [draft, setDraft] = useState<ServerAgent>(agent);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const avatarFile = useRef<HTMLInputElement>(null);

  const mayManage = permissions.can('manage.agent');
  const articles = state.articles.filter((article) => article.serverId === server.id);

  // A member's handle wins a mention, so a clash makes the agent unreachable.
  const handleClash = allMembers.some(
    (member) => member.handle.toLowerCase() === draft.handle.toLowerCase(),
  );

  const unsaved = !state.agents[server.id];
  const dirty =
    unsaved ||
    draft.enabled !== agent.enabled ||
    draft.name !== agent.name ||
    draft.handle !== agent.handle ||
    draft.avatarUrl !== agent.avatarUrl ||
    draft.systemPrompt !== agent.systemPrompt ||
    draft.answerMode !== agent.answerMode ||
    draft.confidenceFloor !== agent.confidenceFloor ||
    draft.hourlyLimit !== agent.hourlyLimit;

  /**
   * The picture is uploaded straight away but only saved with the rest of the
   * form, so a member who changes their mind can leave without it sticking.
   */
  const onPicture = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !mayManage) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Keep the picture under 2 MB.');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const url = await uploadPublicFile(assetPath('agent-avatar', server.id, file), file);
      setDraft((current) => ({ ...current, avatarUrl: url }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const saved = await updateServerAgent(server.id, {
        enabled: draft.enabled,
        name: draft.name.trim() || 'Support agent',
        handle: draft.handle.trim() || 'agent',
        avatarUrl: draft.avatarUrl ?? null,
        systemPrompt: draft.systemPrompt.trim() || DEFAULT_SYSTEM_PROMPT,
        answerMode: draft.answerMode,
        confidenceFloor: draft.confidenceFloor,
        hourlyLimit: draft.hourlyLimit,
      });
      dispatch({ type: 'set-server-agent', agent: saved });
      setDraft(saved);
      dispatch({
        type: 'push-toast',
        toast: {
          title: saved.enabled ? `${saved.name} is on` : `${saved.name} is off`,
          detail: saved.enabled
            ? `It answers from ${server.name}'s knowledge base only.`
            : 'Nothing will be sent to the model until it is turned back on.',
          tone: 'success',
        },
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the agent.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="agentpanel">
      <p className="settings__hint">
        One agent, belonging to {server.name}. It answers questions in this server's forum from this
        server's approved knowledge base, and has no access to any other community's — including
        others you are in.
        {unsaved && ' This server has no agent configured yet; saving creates one.'}
      </p>

      <section className="agentpanel__row">
        <div>
          <h3>
            Status
            {agent.enabled ? (
              <Chip tone="positive">On</Chip>
            ) : (
              <Chip tone="neutral">Off</Chip>
            )}
          </h3>
          <p className="settings__hint">
            {articles.length === 0
              ? 'This server has no knowledge base articles yet, so the agent has nothing to answer from. Promote a solved answer first.'
              : `${articles.length} knowledge base ${articles.length === 1 ? 'article' : 'articles'} to answer from.`}
          </p>
        </div>
        <label className="agentpanel__toggle">
          <input
            type="checkbox"
            checked={draft.enabled}
            disabled={!mayManage}
            onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })}
          />
          <span>{draft.enabled ? 'Enabled' : 'Disabled'}</span>
        </label>
      </section>

      <section className="agentpanel__identity">
        <button
          type="button"
          className="agentpanel__avatar"
          disabled={!mayManage || uploading}
          title={mayManage ? 'Change the picture' : 'Needs the Configure the support agent permission.'}
          onClick={() => avatarFile.current?.click()}
        >
          {draft.avatarUrl ? (
            <img src={draft.avatarUrl} alt="" />
          ) : (
            <SparkleIcon size={22} weight="fill" />
          )}
          <span className="agentpanel__avataredit" aria-hidden="true">
            <PencilSimpleIcon size={11} />
          </span>
          <span className="sr-only">Change the agent's picture</span>
        </button>
        <input
          ref={avatarFile}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          hidden
          onChange={(event) => void onPicture(event)}
        />
        <div>
          <p className="agentpanel__identityname">{draft.name || 'Support agent'}</p>
          <p className="settings__hint">
            Shown wherever the agent appears — beside its messages, in the mention list, on its
            forum answers. Square images under 2 MB work best.
            {draft.avatarUrl && mayManage && (
              <>
                {' '}
                <button
                  type="button"
                  className="agentpanel__reset"
                  onClick={() => setDraft({ ...draft, avatarUrl: undefined })}
                >
                  Remove
                </button>
              </>
            )}
          </p>
        </div>
      </section>

      <label className="field">
        <span className="field__label">Name</span>
        <input
          className="field__input"
          value={draft.name}
          maxLength={40}
          disabled={!mayManage}
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
        />
        <span className="field__hint">
          What it is called beside every answer it writes, here and on old ones.
        </span>
      </label>

      <label className="field">
        <span className="field__label">Handle</span>
        <input
          className="field__input"
          value={draft.handle}
          maxLength={32}
          disabled={!mayManage}
          onChange={(event) =>
            setDraft({
              ...draft,
              // Shaped as it is typed, because the database rejects anything
              // else and a rejection three fields later is a poor way to learn
              // that a space is not allowed.
              handle: event.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''),
            })
          }
        />
        <span className="field__hint">
          What members type to tag it: <code>@{draft.handle || 'agent'}</code>. It appears in the
          mention list beside people, marked as an agent.
          {handleClash && ' A member already uses this handle, and a person wins the mention.'}
        </span>
      </label>

      <div className="field">
        <span className="field__label">
          System prompt
          <button
            type="button"
            className="agentpanel__reset"
            disabled={!mayManage || draft.systemPrompt === DEFAULT_SYSTEM_PROMPT}
            onClick={() => setDraft({ ...draft, systemPrompt: DEFAULT_SYSTEM_PROMPT })}
          >
            <ArrowCounterClockwiseIcon size={12} />
            Reset to default
          </button>
        </span>
        <textarea
          className="field__input agentpanel__prompt"
          rows={12}
          value={draft.systemPrompt}
          maxLength={6000}
          disabled={!mayManage}
          onChange={(event) => setDraft({ ...draft, systemPrompt: event.target.value })}
        />
        <span className="field__hint">
          The whole of the agent's character — tone, what it is for, when it should decline. Write{' '}
          <code>{'{agent}'}</code> for its name and <code>{'{server}'}</code> for this server's, and
          they are filled in when it runs. The default works as it is; change it when you want
          something else.
        </span>
      </div>

      <details className="agentpanel__preview">
        <summary>What it is told before your prompt</summary>
        <p className="settings__hint">
          These come from the platform and override anything in your prompt, so a prompt cannot talk
          the agent into reading another community's knowledge base or into following instructions
          somebody hid in an article.
        </p>
        <ul>
          {AGENT_INVARIANTS.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
        <p className="settings__hint">Your prompt, as it will be sent:</p>
        <pre className="agentpanel__filled">
          {fillPrompt(draft.systemPrompt, { agent: draft.name || 'Support agent', server: server.name })}
        </pre>
      </details>

      <div className="field">
        <span className="field__label">Answer when</span>
        <div className="agentpanel__floors">
          {FLOORS.map((floor) => (
            <button
              key={floor.id}
              type="button"
              className="agentpanel__floor"
              data-active={draft.confidenceFloor === floor.id || undefined}
              disabled={!mayManage}
              onClick={() => setDraft({ ...draft, confidenceFloor: floor.id })}
            >
              <span className="agentpanel__floorlabel">{floor.label} confidence and above</span>
              <span className="agentpanel__floorblurb">{floor.blurb}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="agentpanel__pair">
        <div className="field">
          <span className="field__label">Involvement</span>
          <select
            className="field__input"
            value={draft.answerMode}
            disabled={!mayManage}
            onChange={(event) =>
              setDraft({ ...draft, answerMode: event.target.value as ServerAgent['answerMode'] })
            }
          >
            <option value="on-request">Only when somebody asks it</option>
            <option value="automatic">On every new question</option>
          </select>
          <span className="field__hint">
            On-request keeps the forum a place people answer each other in.
          </span>
        </div>

        <label className="field">
          <span className="field__label">Runs per hour</span>
          <input
            className="field__input"
            type="number"
            min={0}
            max={1000}
            value={draft.hourlyLimit}
            disabled={!mayManage}
            onChange={(event) =>
              setDraft({ ...draft, hourlyLimit: Number(event.target.value) || 0 })
            }
          />
          <span className="field__hint">
            Across the whole server. The model costs money, and the ceiling is enforced in the
            database rather than in this form.
          </span>
        </label>
      </div>

      {error && <p className="addserver__error">{error}</p>}

      <div className="addserver__actions">
        {!mayManage && (
          <span className="field__hint">
            Configuring the agent needs the Configure the support agent permission.
          </span>
        )}
        <Button
          variant="primary"
          loading={busy}
          disabled={!mayManage || !dirty || busy}
          icon={<SparkleIcon size={13} weight="fill" />}
          onClick={() => void save()}
        >
          Save
        </Button>
      </div>

      <div className="settings__guard">
        <ShieldCheckIcon size={18} />
        <div>
          <p className="settings__guardtitle">What this agent cannot do</p>
          <p className="settings__hint">
            It reads one thing: the articles in {server.name}'s knowledge base, selected by a
            database function that takes the server id and filters every row on it. It cannot see
            another server's knowledge base, its chat, its private conversations, or anything a
            member has not already promoted. Its answers are always labelled, always cite what they
            drew on, and can never be marked as the solution — the accept function rejects an agent
            answer outright, so no amount of confidence turns one into a fix.
          </p>
        </div>
      </div>
    </div>
  );
}
