import { useCallback, useEffect, useState } from 'react';
import {
  ArrowClockwiseIcon,
  CalendarDotsIcon,
  ChatCircleDotsIcon,
  CheckCircleIcon,
  ClockCountdownIcon,
  CpuIcon,
  EnvelopeSimpleIcon,
  GaugeIcon,
  LifebuoyIcon,
  PulseIcon,
  TrendUpIcon,
  UsersThreeIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';

import {
  loadPlatformAdminOverview,
  type PlatformAdminOverview,
} from '../../adapters/platform-admin';
import type { Space } from '../../types/domain';
import { Button, Chip, EmptyState } from '../ui/primitives';
import './platform-admin.css';

const number = new Intl.NumberFormat('en-GB');

function Metric({ label, value, detail }: { label: string; value: number; detail?: string }) {
  return (
    <article className="platform-metric">
      <span>{label}</span>
      <strong>{number.format(value)}</strong>
      {detail && <small>{detail}</small>}
    </article>
  );
}

function MiniBars({ data }: { data: PlatformAdminOverview['series'] }) {
  const maximum = Math.max(1, ...data.map((point) => point.messages));
  return (
    <div className="platform-chart" role="img" aria-label="Messages sent each day for the last 14 days">
      {data.map((point) => (
        <div className="platform-chart__column" key={point.day}>
          <span
            className="platform-chart__bar"
            style={{ height: `${Math.max(4, (point.messages / maximum) * 100)}%` }}
            title={`${point.day}: ${number.format(point.messages)} messages`}
          />
          <small>{new Date(`${point.day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'narrow' })}</small>
        </div>
      ))}
    </div>
  );
}

export function PlatformAdminSpace({ space }: { space: Space }) {
  const [overview, setOverview] = useState<PlatformAdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setOverview(await loadPlatformAdminOverview());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load the platform overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadPlatformAdminOverview()
      .then((snapshot) => {
        if (!cancelled) setOverview(snapshot);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Could not load the platform overview.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    const timer = window.setInterval(() => void refresh(), 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [refresh]);

  if (loading && !overview) {
    return <EmptyState icon={<PulseIcon />} title="Reading the platform" body="Collecting the latest activity and health signals…" />;
  }

  if (error && !overview) {
    return (
      <EmptyState
        icon={<WarningCircleIcon />}
        title="The overview could not load"
        body={error}
        action={<Button variant="primary" onClick={() => void refresh()}>Try again</Button>}
      />
    );
  }

  if (!overview) return null;
  const attentionTotal = Object.values(overview.attention).reduce((sum, value) => sum + value, 0);

  return (
    <div className="platform-admin">
      <header className="platform-admin__hero">
        <div>
          <div className="platform-admin__eyebrow"><GaugeIcon size={14} /> Saibi team only</div>
          <h1>Platform control center</h1>
          <p>{space.topic}</p>
        </div>
        <div className="platform-admin__refresh">
          <Chip tone={attentionTotal ? 'warning' : 'positive'}>
            {attentionTotal ? `${number.format(attentionTotal)} signals to review` : 'Everything looks quiet'}
          </Chip>
          <Button size="sm" variant="ghost" loading={loading} icon={<ArrowClockwiseIcon size={14} />} onClick={() => void refresh()}>
            Refresh
          </Button>
          <small>Updated {new Date(overview.generatedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</small>
        </div>
      </header>

      {error && <div className="platform-admin__stale" role="status">Showing the last successful snapshot. {error}</div>}

      <section className="platform-admin__section" aria-labelledby="platform-pulse">
        <div className="platform-admin__heading">
          <div><PulseIcon size={18} /><h2 id="platform-pulse">Platform pulse</h2></div>
          <span>All time</span>
        </div>
        <div className="platform-admin__metrics platform-admin__metrics--five">
          <Metric label="People" value={overview.totals.users} />
          <Metric label="Communities" value={overview.totals.communities} />
          <Metric label="Spaces" value={overview.totals.spaces} />
          <Metric label="Community messages" value={overview.totals.serverMessages} />
          <Metric label="Direct messages" value={overview.totals.directMessages} />
        </div>
      </section>

      <div className="platform-admin__split">
        <section className="platform-admin__section" aria-labelledby="platform-momentum">
          <div className="platform-admin__heading">
            <div><TrendUpIcon size={18} /><h2 id="platform-momentum">Momentum</h2></div>
            <span>Last 7 days</span>
          </div>
          <MiniBars data={overview.series} />
          <div className="platform-admin__metrics platform-admin__metrics--three">
            <Metric label="Messages" value={overview.period.messages7d} detail={`${number.format(overview.period.messages24h)} today`} />
            <Metric label="Active members" value={overview.period.activeMembers7d} detail="Sent at least one message" />
            <Metric label="New people" value={overview.period.newUsers7d} detail={`${number.format(overview.period.newCommunities30d)} communities in 30d`} />
          </div>
        </section>

        <section className="platform-admin__section" aria-labelledby="platform-attention">
          <div className="platform-admin__heading">
            <div><ClockCountdownIcon size={18} /><h2 id="platform-attention">Needs attention</h2></div>
            <span>Live queues</span>
          </div>
          <ul className="platform-admin__attention">
            <li><CalendarDotsIcon /><span>Event proposals</span><strong>{overview.attention.pendingEvents}</strong></li>
            <li><UsersThreeIcon /><span>Members on waitlists</span><strong>{overview.attention.waitlistedMembers}</strong></li>
            <li><LifebuoyIcon /><span>Questions without answers</span><strong>{overview.attention.unansweredQuestions}</strong></li>
            <li><CpuIcon /><span>Sib errors in 24 hours</span><strong>{overview.attention.agentErrors24h}</strong></li>
            <li><ChatCircleDotsIcon /><span>Open live rooms</span><strong>{overview.attention.openRooms}</strong></li>
          </ul>
        </section>
      </div>

      <section className="platform-admin__section" aria-labelledby="platform-adoption">
        <div className="platform-admin__heading">
          <div><CheckCircleIcon size={18} /><h2 id="platform-adoption">Community activation</h2></div>
          <span>Signals of real use</span>
        </div>
        <div className="platform-admin__metrics platform-admin__metrics--three">
          <Metric label="2+ members" value={overview.adoption.communitiesWith2PlusMembers} />
          <Metric label="Active this month" value={overview.adoption.communitiesWithMessages30d} />
          <Metric label="Upcoming gathering" value={overview.adoption.communitiesWithUpcomingEvent} />
        </div>
      </section>

      <section className="platform-admin__section" aria-labelledby="platform-usage">
        <div className="platform-admin__heading">
          <div><CpuIcon size={18} /><h2 id="platform-usage">Product usage</h2></div>
          <span>Participation beyond chat</span>
        </div>
        <div className="platform-admin__metrics platform-admin__metrics--five">
          <Metric label="Gatherings" value={overview.totals.events} detail={`${number.format(overview.period.eventsNext30d)} in the next 30d`} />
          <Metric label="RSVPs" value={overview.totals.rsvps} />
          <Metric label="Support questions" value={overview.totals.questions} />
          <Metric label="Kept answers" value={overview.totals.knowledgeArticles} />
          <Metric label="Sib runs" value={overview.totals.agentRuns} />
        </div>
      </section>

      <section className="platform-admin__section" aria-labelledby="platform-waitlist">
        <div className="platform-admin__heading">
          <div><EnvelopeSimpleIcon size={18} /><h2 id="platform-waitlist">Launch interest</h2></div>
          <span>Private waitlist</span>
        </div>
        <div className="platform-admin__metrics platform-admin__metrics--four">
          <Metric label="Interested people" value={overview.waitlist.total} />
          <Metric label="Joined in 7 days" value={overview.waitlist.last7d} />
          <Metric label="Email provider synced" value={overview.waitlist.submitted} />
          <Metric label="Waiting to sync" value={overview.waitlist.needsSync} />
        </div>
      </section>

      <section className="platform-admin__section" aria-labelledby="platform-communities">
        <div className="platform-admin__heading">
          <div><UsersThreeIcon size={18} /><h2 id="platform-communities">Most active communities</h2></div>
          <span>Ranked by messages</span>
        </div>
        <div className="platform-table-wrap">
          <table className="platform-table">
            <thead><tr><th>Community</th><th>Members</th><th>Spaces</th><th>Messages</th><th>Events</th></tr></thead>
            <tbody>
              {overview.topCommunities.map((community) => (
                <tr key={community.id}>
                  <td><strong>{community.name}</strong><small>{community.id.slice(0, 8)}</small></td>
                  <td>{number.format(community.members)}</td>
                  <td>{number.format(community.spaces)}</td>
                  <td>{number.format(community.messages)}</td>
                  <td>{number.format(community.events)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
