import { SparkleIcon } from '@phosphor-icons/react';

import { serverById } from '../../data/servers';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../state/store';
import type { AgentConfidence, ID } from '../../types/domain';
import { Button, Chip } from '../ui/primitives';
import { useAnchoredCard } from './useAnchoredCard';
import './profile.css';

const CONFIDENCE_NOTE: Record<AgentConfidence, string> = {
  high: 'It said an article states this directly.',
  medium: 'It said it inferred this from an article.',
  low: 'It said it was unsure.',
};

/**
 * The agent's card.
 *
 * Deliberately not a profile. An agent has no reputation, no roles, no
 * achievements and no history worth a page of its own, and giving it one would
 * quietly assert it is a member of the community. What it does have is worth
 * saying: what it is, what it may read, and how sure it was about the thing you
 * just clicked.
 *
 * There is no "view full profile" here, because there is nothing further to go
 * to — which is the point.
 */
export function AgentPopover({
  serverId,
  anchor,
  onClose,
  confidence,
  sourceArticleIds = [],
}: {
  serverId: ID;
  anchor: DOMRect;
  onClose: () => void;
  /** the confidence of the specific message this card was opened from */
  confidence?: AgentConfidence;
  sourceArticleIds?: ID[];
}) {
  const { state, dispatch } = useStore();
  const permissions = usePermissions();
  const { ref, position } = useAnchoredCard(anchor, onClose);

  const agent = state.agents[serverId];
  const server = serverById(serverId);
  const cited = sourceArticleIds
    .map((id) => state.articles.find((article) => article.id === id))
    .filter((article): article is NonNullable<typeof article> => Boolean(article));

  if (!agent) return null;

  return (
    <div
      ref={ref}
      className="profilecard agentcard"
      role="dialog"
      aria-label={`${agent.name}, about this agent`}
      tabIndex={-1}
      style={{ left: position.left, top: position.top }}
    >
      <div className="agentcard__head">
        <span className="agentcard__avatar" aria-hidden="true">
          {agent.avatarUrl ? <img src={agent.avatarUrl} alt="" /> : <SparkleIcon size={26} weight="fill" />}
        </span>
      </div>

      <div className="profilecard__body">
        <p className="profilecard__name">{agent.name}</p>
        <p className="profilecard__handle">@{agent.handle}</p>

        <div className="agentcard__chips">
          <Chip tone="agent">Not a person</Chip>
          {!agent.enabled && <Chip tone="warning">Turned off</Chip>}
        </div>

        <section className="profilecard__section">
          <p className="profilecard__label">What it is</p>
          <p className="profilecard__note">
            Sib — Saibi's agent in {server.name}. It answers from this server's knowledge base and
            has no access to any other community's — including others you are in.
          </p>
        </section>

        {confidence && (
          <section className="profilecard__section">
            <p className="profilecard__label">On this answer</p>
            <p className="profilecard__note">
              {confidence} confidence. {CONFIDENCE_NOTE[confidence]}
            </p>
          </section>
        )}

        {cited.length > 0 && (
          <section className="profilecard__section">
            <p className="profilecard__label">Drawn from</p>
            <ul className="agentcard__sources">
              {cited.map((article) => (
                <li key={article.id} title={article.summary}>
                  {article.title}
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="profilecard__note profilecard__muted">
          Its answers are always labelled and can never be accepted as a solution. Tag it with{' '}
          <strong>@{agent.handle}</strong> to ask it something.
        </p>

        {permissions.can('manage.agent') && (
          <Button
            size="sm"
            variant="secondary"
            className="profilecard__full"
            onClick={() => {
              onClose();
              dispatch({ type: 'set-overlay', overlay: { kind: 'server-settings', tab: 'agent' } });
            }}
          >
            Configure {agent.name}
          </Button>
        )}
      </div>
    </div>
  );
}
