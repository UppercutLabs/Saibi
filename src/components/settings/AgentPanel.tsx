import { useState } from 'react';
import {
  ArrowCounterClockwiseIcon,
  ShieldCheckIcon,
  SparkleIcon,
} from '@phosphor-icons/react';

import { defaultServerAgent, SIB_HANDLE, SIB_NAME, updateServerAgent } from '../../adapters/agent';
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
 * Configurable behaviour is per-server. Identity is fixed: always Sib (@sib).
 * Knowledge base and limits are this server's. Isolation is `agent_corpus()`.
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
  const [error, setError] = useState<string | null>(null);

  const mayManage = permissions.can('manage.agent');
  const articles = state.articles.filter((article) => article.serverId === server.id);

  // A member named @sib would steal mentions; warn so the owner can rename them.
  const handleClash = allMembers.some(
    (member) => member.handle.toLowerCase() === SIB_HANDLE,
  );

  const unsaved = !state.agents[server.id];
  const dirty =
    unsaved ||
    draft.enabled !== agent.enabled ||
    draft.systemPrompt !== agent.systemPrompt ||
    draft.answerMode !== agent.answerMode ||
    draft.confidenceFloor !== agent.confidenceFloor ||
    draft.hourlyLimit !== agent.hourlyLimit;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const saved = await updateServerAgent(server.id, {
        enabled: draft.enabled,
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
        Sib is Saibi's agent in {server.name}. It answers from this server's approved knowledge
        base only — never another community's, including others you are in.
        {unsaved && ' This server has no agent row yet; saving creates one.'}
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
        <div className="agentpanel__avatar" aria-hidden="true">
          <SparkleIcon size={22} weight="fill" />
        </div>
        <div>
          <p className="agentpanel__identityname">{SIB_NAME}</p>
          <p className="settings__hint">
            Saibi's agent for this community. Members tag <code>@{SIB_HANDLE}</code>. Name and
            picture are fixed — you configure how it behaves, not who it is.
            {handleClash
              ? ' A member already uses @sib; rename them or mentions will go to the person.'
              : ''}
          </p>
        </div>
      </section>

      <div className="field">
        <span className="field__label">
          Routing brief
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
          Tell Jev what this community&apos;s agent is for and when it should decline. Saibi writes the
          visible reply from fixed templates and approved knowledge-base text; this brief only helps
          Jev classify and route the request. Write{' '}
          <code>{'{agent}'}</code> for its name and <code>{'{server}'}</code> for this server's, and
          they are filled in when it runs.
        </span>
      </div>

      <details className="agentpanel__preview">
        <summary>What Saibi enforces around your brief</summary>
        <p className="settings__hint">
          Jev can only return bounded routing choices. These platform rules also limit which data it
          receives and what Saibi may render, so text in a member message or article cannot become an
          agent instruction.
        </p>
        <ul>
          {AGENT_INVARIANTS.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
        <p className="settings__hint">Your routing brief, as it will be sent:</p>
        <pre className="agentpanel__filled">
          {fillPrompt(draft.systemPrompt, { agent: SIB_NAME, server: server.name })}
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
