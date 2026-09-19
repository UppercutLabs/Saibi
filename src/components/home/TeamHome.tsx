import { ChatCircleDotsIcon, GitBranchIcon, MegaphoneSimpleIcon, UsersThreeIcon } from '@phosphor-icons/react';
import { serverById } from '../../data/servers';
import { useStore } from '../../state/store';
import { visibleSpaces } from '../../state/selectors';
import type { Space } from '../../types/domain';
import { Button } from '../ui/primitives';
import './community-home.css';

export function TeamHome({ space }: { space: Space }) {
  const { state, dispatch } = useStore();
  const server = serverById(space.serverId);
  const available = visibleSpaces(state, space.serverId);
  const teamChat = available.find((item) => item.audience === 'team' && item.type === 'chat');
  const updates = available.find((item) => item.audience === 'team' && item.type === 'updates') ?? available.find((item) => item.type === 'updates');
  const repos = available.filter((item) => item.repositoryId);
  const questions = state.questions.filter((question) => available.some((item) => item.id === question.spaceId) && question.status !== 'solved');
  const open = (target: Space) => dispatch({ type: 'select-space', spaceId: target.id });
  return <div className="communityhome teamhome">
    <header className="teamhome__heading"><span className="updatespace__eyebrow">{server.name} · Team only</span><h2>Keep the work moving.</h2><p>Your private workspace, with your community close by.</p></header>
    <div className="communityhome__grid">
      <section className="homecard"><header><span><ChatCircleDotsIcon size={17} /> With your team</span></header><h3>Pick up the conversation</h3><p>Share code, talk through a decision and keep useful answers in Team notes.</p>{teamChat && <Button onClick={() => open(teamChat)}>Open team chat</Button>}</section>
      <section className="homecard"><header><span><MegaphoneSimpleIcon size={17} /> With your community</span></header><h3>What’s worth sharing?</h3><p>Turn a shipped change into an update people can understand. You review what leaves the team.</p>{updates && <Button onClick={() => open(updates)}>Prepare a community update</Button>}</section>
      <section className="homecard"><header><span><GitBranchIcon size={17} /> Repositories</span></header>{repos.length ? repos.map((repo) => <p key={repo.id}><button className="welcome__text-button" onClick={() => open(repo)}>{repo.name}</button></p>) : <><h3>Bring the product into the conversation</h3><p>Create a Repository space to connect GitHub. Installation access and space visibility are managed separately.</p><Button variant="secondary" onClick={() => dispatch({ type: 'set-overlay', overlay: { kind: 'space-editor', spaceId: null, categoryId: null } })}>Add a space</Button></>}</section>
      <section className="homecard"><header><span><UsersThreeIcon size={17} /> People waiting for a reply</span></header>{questions.length ? questions.slice(0, 4).map((question) => <p key={question.id}><button className="welcome__text-button" onClick={() => dispatch({ type: 'open-destination', destination: { serverId:space.serverId,spaceId:question.spaceId,target:{kind:'question',id:question.id} } })}>{question.title}</button></p>) : <><h3>No open questions</h3><p>Questions from your accessible help spaces will appear here.</p></>}</section>
    </div>
    {server.ownerId === state.currentMemberId && <section className="homecard"><h3>Bring your team in</h3><p>Create an invite in Server settings → Invites. Then assign staff the Team role in Roles → Members. Everyone else starts in Community.</p><Button variant="secondary" onClick={() => dispatch({ type: 'set-overlay', overlay: { kind: 'server-settings', tab: 'roles' } })}>Manage team access</Button></section>}
  </div>;
}
