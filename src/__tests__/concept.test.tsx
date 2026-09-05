import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import CommunityConcept from '../components/concept/CommunityConcept';
let host: HTMLDivElement;
let root: Root;
async function click(text: string) {
  const b = [...host.querySelectorAll('button')].find((e) => e.textContent?.includes(text));
  expect(b, `Button: ${text}`).toBeTruthy();
  await act(async () => b!.click());
}
async function fill(selector: string, text: string) {
  const field = host.querySelector(selector) as HTMLInputElement | HTMLTextAreaElement;
  const proto =
    field instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(field, text);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  window.history.replaceState({}, '', '/concept');
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(<CommunityConcept />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});
describe('Connected community concept', () => {
  it('carries an RSVP back to Home without awarding an attendance stamp', async () => {
    await click('You’re invited');
    await click('I’ll be there');
    expect(host.textContent).toContain('You’re on the sample guest list');
    await click('Home');
    expect(host.textContent).toContain('You + 42 others');
    await click('Your community profile');
    expect(host.textContent).not.toContain('18 SEP 2026');
  });
  it('preserves a discussion reply between community views', async () => {
    await click('Read Jonah’s update');
    await fill('#oc-reply', 'Looking forward to meeting everyone.');
    await act(async () =>
      host
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
    );
    await click('Home');
    await click('Read Jonah’s update');
    expect(host.textContent).toContain('Looking forward to meeting everyone.');
  });
  it('publishes a founder draft into Home and Updates in the sample only', async () => {
    await click('Founder view');
    await click('Share an update');
    await fill('.oc-editor input', 'Our September gathering');
    await fill('.oc-editor textarea', 'A new chapter, together.');
    await act(async () =>
      host
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
    );
    expect(host.textContent).toContain('Published in this concept');
    await click('Home');
    expect(host.textContent).toContain('Our September gathering');
    await click('All updates');
    expect(host.textContent).toContain('Our September gathering');
  });
});
