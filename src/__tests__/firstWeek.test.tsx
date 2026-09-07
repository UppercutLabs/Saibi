import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FirstWeek } from '../components/home/FirstWeek';

const dispatch = vi.fn();
const general = { id: 'general', serverId: 'server', name: 'general', type: 'chat' };
vi.mock('../state/store', () => ({ useStore: () => ({ dispatch, state: {
  currentMemberId: 'me', reads: { general: '2026-09-01' }, unread: { general: { hasUnread: true, count: 1 }, secret: { hasUnread: true, count: 99 } },
  messages: [
    { id: 'mine', spaceId: 'general', authorId: 'me', body: 'Hi', sentAt: '2026-09-01' },
    { id: 'reply', spaceId: 'general', authorId: 'friend', replyToId: 'mine', body: 'Welcome back', sentAt: '2026-09-07' },
    { id: 'private', spaceId: 'secret', authorId: 'friend', body: '@me confidential', sentAt: '2026-09-07' },
  ],
} }) }));
vi.mock('../state/selectors', () => ({ visibleSpaces: () => [general] }));
vi.mock('../hooks/usePermissions', () => ({ usePermissions: () => ({ can: () => false }) }));
vi.mock('../data/servers', () => ({ serverById: () => ({ name: 'Product', ownerId: 'founder' }) }));
vi.mock('../data/members', () => ({ memberById: (id: string) => ({ id, displayName: id, handle: id }) }));
vi.mock('../components/ui/Avatar', () => ({ Avatar: () => <span /> }));
vi.mock('../components/home/UpdateEditor', () => ({ UpdateEditor: () => null }));

afterEach(() => { document.body.innerHTML = ''; localStorage.clear(); dispatch.mockClear(); });
describe('member first week', () => {
  it('shows actionable replies without leaking hidden spaces and opens their conversation', async () => {
    const host = document.createElement('div'); document.body.append(host);
    const root = createRoot(host);
    await act(async () => root.render(<FirstWeek space={{ id: 'home', serverId: 'server' } as never} hasUpdates={false} onUpdate={() => {}} />));
    expect(host.textContent).toContain('Welcome back');
    expect(host.textContent).not.toContain('confidential');
    expect(host.textContent).toContain('1 unread space');
    const reply = [...host.querySelectorAll('button')].find((node) => node.textContent?.includes('Welcome back'))!;
    await act(async () => reply.click());
    expect(dispatch).toHaveBeenCalledWith({ type: 'select-space', spaceId: 'general' });
    await act(async () => root.unmount());
  });
});
