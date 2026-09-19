import { supabase } from '../lib/supabase';
import { memberships } from '../data/roles';
import { members } from '../data/members';
import { events } from '../data/events';
import { repositories } from '../data/repositories';
import { spaces } from '../data/servers';
import { knowledgeArticles, supportQuestions } from '../data/support';
import type { ID } from '../types/domain';
import type { SearchAdapter, SearchHit } from './index';

/**
 * Search the currently loaded, permission-filtered community data. Every
 * object needs a reachable destination in the requested server.
 */
export const searchAdapter: SearchAdapter = {
  async query(term: string, serverId: ID, visibleSpaceIds?: Set<ID>): Promise<SearchHit[]> {
    const q = term.trim().toLowerCase();
    if (q.length < 2) return [];
    if (/^[0-9a-f-]{36}$/i.test(serverId)) {
      const { data,error } = await supabase.rpc('search_community',{ p_server: serverId, p_query: q });
      if (error) throw error;
      return (data ?? []).map((r: { id: string; kind: SearchHit['kind']; title: string; subtitle: string; space_id: string | null }): SearchHit => ({ id:r.id,kind:r.kind,title:r.title,subtitle:r.subtitle,targetSpaceId:r.space_id ?? undefined }))
        .filter((h: SearchHit) => !h.targetSpaceId || !visibleSpaceIds || visibleSpaceIds.has(h.targetSpaceId));
    }

    // Search must not be the way somebody discovers a space they cannot open,
    // or reads the title of a question inside one.
    const visible = (spaceId: ID | undefined) =>
      spaceId === undefined || !visibleSpaceIds || visibleSpaceIds.has(spaceId);

    const ownSpaces = spaces.filter((space) => space.serverId === serverId && !space.archived && visible(space.id));
    const ownSpaceIds = new Set(ownSpaces.map((space) => space.id));
    const memberIds = new Set(memberships.filter((row) => row.serverId === serverId).map((row) => row.memberId));
    const hits: SearchHit[] = [];
    const match = (...parts: (string | undefined)[]) =>
      parts.some((p) => p?.toLowerCase().includes(q));

    for (const space of spaces) {
      if (!ownSpaceIds.has(space.id)) continue;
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
      if (!ownSpaceIds.has(question.spaceId)) continue;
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
      const target = ownSpaces.find((space) => space.type === 'knowledge' && (space.audience ?? 'community') === (article.audience ?? 'community'));
      if (!target) continue;
      if (article.serverId === serverId && match(article.title, article.summary)) {
        hits.push({
          id: article.id,
          kind: 'article',
          title: article.title,
          subtitle: 'Knowledge base',
          targetSpaceId: target.id,
        });
      }
    }

    for (const repo of repositories) {
      const target = ownSpaces.find((space) => space.repositoryId === repo.id);
      if (!target) continue;
      if (match(repo.name, repo.description, ...repo.topics)) {
        hits.push({
          id: repo.id,
          kind: 'repository',
          title: `${repo.owner}/${repo.name}`,
          subtitle: repo.description,
          targetSpaceId: target.id,
        });
      }
    }

    for (const event of events) {
      const target = ownSpaces.find((space) => space.type === 'event' && (space.audience ?? 'community') === (event.audience ?? 'community') && space.chapterId === event.chapterId)
        ?? ownSpaces.find((space) => space.type === 'event' && (space.audience ?? 'community') === (event.audience ?? 'community') && !space.chapterId);
      if (!target) continue;
      if (event.serverId === serverId && match(event.title, event.summary, event.venue)) {
        hits.push({
          id: event.id,
          kind: 'event',
          title: event.title,
          subtitle: event.venue,
          targetSpaceId: target.id,
        });
      }
    }

    for (const member of members) {
      if (!memberIds.has(member.id)) continue;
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