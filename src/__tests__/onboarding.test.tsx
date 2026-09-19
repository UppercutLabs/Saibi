import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Onboarding } from '../components/auth/Onboarding';
import {
  entryIntentFromUrl,
  normalizeInvite,
  readEntryIntent,
  saveEntryIntent,
} from '../auth/navigation';

const mocks = vi.hoisted(() => ({
  previewInvite: vi.fn(),
  createServer: vi.fn(),
  redeemInvite: vi.fn(),
  createInvite: vi.fn(),
  updateProfile: vi.fn(),
  patchMember: vi.fn(),
  reload: vi.fn(),
  signOut: vi.fn(),
  member: { id: 'member-1', displayName: 'Sam', initials: 'SA' },
}));
vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({ signOut: mocks.signOut, pending: false }),
}));
vi.mock('../state/store', () => ({
  useStore: () => ({ state: { currentMemberId: 'member-1' }, reload: mocks.reload }),
}));
vi.mock('../data/members', () => ({
  memberById: () => mocks.member,
  patchMember: mocks.patchMember,
}));
vi.mock('../data/servers', () => ({ servers: [] }));
vi.mock('../adapters/invites', () => ({ previewInvite: mocks.previewInvite, inviteLink: (code: string) => `${window.location.origin}/invite/${code}` }));
vi.mock('../adapters/shell', () => ({
  createServer: mocks.createServer,
  redeemInvite: mocks.redeemInvite,
  createInvite: mocks.createInvite,
}));
vi.mock('../adapters/community', () => ({ updateProfile: mocks.updateProfile }));

let host: HTMLDivElement;
let root: Root;
const done = vi.fn();
const mount = async (intent: Parameters<typeof Onboarding>[0]['initialIntent'] = null) => {
  await act(async () => root.render(<Onboarding initialIntent={intent} onDone={done} />));
};
const button = (label: string) =>
  [...host.querySelectorAll('button')].find((node) => node.textContent?.includes(label))!;
const click = async (label: string) => {
  await act(async () => button(label).click());
};
const fill = async (name: string, value: string) => {
  const input = host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const submit = async () => {
  await act(async () =>
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
  );
};

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.clearAllMocks();
  sessionStorage.clear();
  window.history.replaceState({}, '', '/app');
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  mocks.previewInvite.mockResolvedValue({ name: 'Invited server', description: '', member_count: 4 });
  mocks.createServer.mockResolvedValue('new-server');
  mocks.createInvite.mockResolvedValue({ code: 'ABCD2345' });
  mocks.redeemInvite.mockResolvedValue('joined-server');
  mocks.updateProfile.mockResolvedValue({});
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe('arrival intent', () => {
  it('carries an invite across the OAuth callback without accepting a redirect destination', () => {
    const intent = entryIntentFromUrl('/invite/abcd2345?next=https://attacker.example');
    saveEntryIntent(intent);
    window.history.replaceState({}, '', '/auth');
    expect(readEntryIntent()).toEqual({ mode: 'join', code: 'ABCD2345' });
    saveEntryIntent(null);
    expect(readEntryIntent()).toBeNull();
  });
  it('handles malformed stored intent and pasted links', () => {
    sessionStorage.setItem('saibi.entry-intent', '{broken');
    expect(readEntryIntent()).toBeNull();
    expect(normalizeInvite(' https://saibi.pages.dev/invite/abcd2345 ')).toBe('ABCD2345');
    expect(normalizeInvite('https://example.com/anything')).toBe('');
    expect(entryIntentFromUrl('/login?intent=delete')).toBeNull();
  });
});

describe('first community', () => {
  it('creates once, shows confirmation, and enters the newly created server', async () => {
    await mount();
    await click('Start a community');
    expect(document.activeElement?.tagName).toBe('H1');
    expect(button('Create your community').disabled).toBe(true);
    await fill('communityName', '  Builder Club  ');
    await submit();
    expect(mocks.createServer).toHaveBeenCalledExactlyOnceWith({
      name: 'Builder Club',
      tag: 'BU',
      description: '',
    });
    expect(host.textContent).toContain('A little space. A lot of possibility.');
    expect(mocks.reload).not.toHaveBeenCalled();
    await click('Let’s go inside');
    expect(done).toHaveBeenCalledWith('new-server');
    expect(mocks.reload).toHaveBeenCalledOnce();
  });
  it('preserves form input and allows retry when creation fails', async () => {
    mocks.createServer.mockRejectedValueOnce({ message: 'Please try again.' });
    await mount({ mode: 'create' });
    await fill('communityName', 'Builder Club');
    await submit();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Please try again.');
    expect(host.querySelector<HTMLInputElement>('[name="communityName"]')?.value).toBe(
      'Builder Club',
    );
    expect(button('Create your community').disabled).toBe(false);
    await submit();
    expect(host.textContent).toContain('A little space. A lot of possibility.');
  });
  it('joins a deep-linked invite only after an explicit submission', async () => {
    await mount({ mode: 'join', code: 'ABCD2345' });
    expect(mocks.redeemInvite).not.toHaveBeenCalled();
    expect(host.textContent).toContain('Invited server');
    await submit();
    expect(mocks.redeemInvite).toHaveBeenCalledExactlyOnceWith('ABCD2345');
    expect(host.textContent).toContain('Your membership is confirmed.');
    await click('Let’s go inside');
    expect(done).toHaveBeenCalledWith('joined-server');
  });
  it('rejects malformed codes locally and displays expired invite failures', async () => {
    await mount({ mode: 'join' });
    await fill('invite', 'bad');
    await submit();
    expect(mocks.redeemInvite).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('eight-character');
    mocks.redeemInvite.mockRejectedValueOnce({ message: 'This invite has expired.' });
    await fill('invite', 'https://saibi.pages.dev/invite/abcd2345');
    await submit();
    expect(mocks.redeemInvite).toHaveBeenCalledWith('ABCD2345');
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('expired');
    expect(button('Join the community').disabled).toBe(false);
  });
  it('retains a generated invite when clipboard access fails, without creating another', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });
    await mount({ mode: 'create' });
    await fill('communityName', 'Builder Club');
    await submit();
    await click('Copy an invite');
    const link = host.querySelector<HTMLInputElement>('[aria-label="Community invite link"]');
    expect(link?.value).toContain('/invite/ABCD2345');
    await click('Copy an invite');
    expect(mocks.createInvite).toHaveBeenCalledOnce();
    expect(button('Let’s go inside').disabled).toBe(false);
  });
});
