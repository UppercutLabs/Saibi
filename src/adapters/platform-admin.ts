import { supabase } from '../lib/supabase';

export interface PlatformAdminOverview {
  generatedAt: string;
  operations: {
    github: { connected: number; needsAttention: number; notSynced7d: number };
    agent: { runs24h: number; errors24h: number; tokens24h: number };
    files: { count: number; bytes: number; orphaned: number; lastCleanup: string | null; cleanupFailures24h: number };
    library: { pending: number; approved: number; installed: number };
    relationships: { returningParticipants7d: number; repeatAttendees: number; feedbackResponded: number };
    jobs: Array<{ name: string; active: boolean; failures24h: number }>;
    actions: Array<{ actor_id: string | null; server_id: string | null; action: string; target_id: string | null; created_at: string }>;
  };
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
  waitlist: {
    total: number;
    last7d: number;
    submitted: number;
    needsSync: number;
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
  const [platform, waitlist, operations] = await Promise.all([
    supabase.rpc('platform_admin_overview'),
    supabase.rpc('platform_waitlist_overview'),
    supabase.rpc('platform_operations_overview'),
  ]);
  if (platform.error) throw platform.error;
  if (waitlist.error) throw waitlist.error;
  if (operations.error) throw operations.error;
  if (!platform.data || typeof platform.data !== 'object') {
    throw new Error('The platform overview returned no data.');
  }
  return {
    ...(platform.data as Omit<PlatformAdminOverview, 'waitlist'>),
    operations: operations.data as PlatformAdminOverview['operations'],
    waitlist: waitlist.data as PlatformAdminOverview['waitlist'],
  };
}
