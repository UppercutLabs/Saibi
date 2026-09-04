import { members } from '../data/members';
import { events } from '../data/events';
import { repositories } from '../data/repositories';
import { spaces } from '../data/servers';
import { knowledgeArticles, supportQuestions } from '../data/support';
import type { ID } from '../types/domain';
import type { SearchAdapter, SearchHit } from './index';

/**
 * Substring search over the loaded fixtures. A real implementation would hit a
 * search service; the shape of what comes back is what matters here.
 */
export const searchAdapter: SearchAdapter = {
  async query(term: string, serverId: ID, visibleSpaceIds?: Set<ID>): Promise<SearchHit[]> {
    const q = term.trim().toLowerCase();
    if (q.length < 2) return [];

    // Search must not be the way somebody discovers a space they cannot open,
    // or reads the title of a question inside one.
    const visible = (spaceId: ID | undefined) =>
      spaceId === undefined || !visibleSpaceIds || visibleSpaceIds.has(spaceId);

    const hits: SearchHit[] = [];
    const match = (...parts: (string | undefined)[]) =>
      parts.some((p) => p?.toLowerCase().includes(q));

    for (const space of spaces) {
      if (space.serverId !== serverId) continue;
      if (!visible(space.id)) continue;
      if (match(space.name, space.topic)) {
        hits.push({
          id: space.id,
          kind: 'space',
          title: space.name,
          subtitle: space.topic ?? 'Space',
          targetSpaceId: space.id,
        });
      }
    }

    for (const question of supportQuestions) {
      if (match(question.title, question.body, ...question.tags)) {
        hits.push({
          id: question.id,
          kind: 'question',
          title: question.title,
          subtitle: `Question in help-forum, ${question.status}`,
          targetSpaceId: question.spaceId,
        });
      }
    }

    for (const article of knowledgeArticles) {
      if (article.serverId === serverId && match(article.title, article.summary)) {
        hits.push({
          id: article.id,
          kind: 'article',
          title: article.title,
          subtitle: 'Knowledge base',
          targetSpaceId: 'sp-knowledge',
        });
      }
    }

    for (const repo of repositories) {
      if (match(repo.name, repo.description, ...repo.topics)) {
        hits.push({
          id: repo.id,
          kind: 'repository',
          title: `${repo.owner}/${repo.name}`,
          subtitle: repo.description,
          targetSpaceId: spaces.find((s) => s.repositoryId === repo.id && s.serverId === serverId)?.id,
        });
      }
    }

    for (const event of events) {
      if (event.serverId === serverId && match(event.title, event.summary, event.venue)) {
        hits.push({
          id: event.id,
          kind: 'event',
          title: event.title,
          subtitle: event.venue,
          targetSpaceId: 'sp-events',
        });
      }
    }

    for (const member of members) {
      if (match(member.displayName, member.handle, member.bio, member.location)) {
        hits.push({
          id: member.id,
          kind: 'member',
          title: member.displayName,
          subtitle: `@${member.handle}`,
        });
      }
    }

    return hits.filter((hit) => visible(hit.targetSpaceId)).slice(0, 24);
  },
};