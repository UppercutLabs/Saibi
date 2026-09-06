import { supabase } from '../lib/supabase';

export interface PlatformAdminOverview {
  generatedAt: string;
  totals: {
    users: number;
    communities: number;
    spaces: number;
    serverMessages: number;
    directMessages: number;
    events: number;
    rsvps: number;
    questions: number;
    knowledgeArticles: number;
    agentRuns: number;
  };
  period: {
    messages24h: number;
    messages7d: number;
    activeMembers7d: number;
    newUsers7d: number;
    newCommunities30d: number;
    eventsNext30d: number;
  };
  attention: {
    pendingEvents: number;
    waitlistedMembers: number;
    unansweredQuestions: number;
    agentErrors24h: number;
    openRooms: number;
  };
  adoption: {
    communitiesWith2PlusMembers: number;
    communitiesWithMessages30d: number;
    communitiesWithUpcomingEvent: number;
  };
  series: Array<{ day: string; messages: number; users: number; communities: number }>;
  topCommunities: Array<{
    id: string;
    name: string;
    members: number;
    spaces: number;
    messages: number;
    events: number;
  }>;
}

export async function loadPlatformAdminOverview(): Promise<PlatformAdminOverview> {
  const { data, error } = await supabase.rpc('platform_admin_overview');
  if (error) throw error;
  if (!data || typeof data !== 'object') throw new Error('The platform overview returned no data.');
  return data as PlatformAdminOverview;
}
