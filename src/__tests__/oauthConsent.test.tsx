import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OAuthConsent } from "../components/auth/OAuthConsent";
const mocks = vi.hoisted(() => ({
  details: vi.fn(),
  approve: vi.fn(),
  deny: vi.fn(),
  spaces: vi.fn(),
  grant: vi.fn(),
  session: { user: { id: "member" } },
}));
vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({
    session: mocks.session,
    loading: false,
    pending: false,
    signInWithGitHub: vi.fn(),
  }),
}));
vi.mock("../adapters/custom-space-agents", () => ({
  managedCustomSpaces: mocks.spaces,
  grantCustomSpaceAgent: mocks.grant,
}));
vi.mock("../lib/supabase", () => ({
  supabase: {
    auth: {
      oauth: {
        getAuthorizationDetails: mocks.details,
        approveAuthorization: mocks.approve,
        denyAuthorization: mocks.deny,
      },
    },
  },
}));
let root: Root, host: HTMLDivElement;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.resetAllMocks();
  window.history.replaceState(
    {},
    "",
    "/oauth/consent?authorization_id=consent",
  );
  mocks.details.mockResolvedValue({
    data: {
      authorization_id: "consent",
      redirect_uri: "http://localhost/callback",
      client: { id: "coding-client", name: "Coding agent" },
      user: { id: "member", email: "test@example.invalid" },
      scope: "email",
    },
    error: null,
  });
  mocks.spaces.mockResolvedValue([
    { id: "selected-space", name: "Demo board", server_name: "Orbit" },
  ]);
  mocks.approve.mockResolvedValue({
    error: { message: "Redirect handled by the OAuth provider in production" },
    data: null,
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});
async function chooseSpace() {
  const select = host.querySelector("select")!;
  await act(async () => {
    select.value = "selected-space";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
it("requires an explicit target and grants only that space before approving identity consent", async () => {
  await act(async () => root.render(<OAuthConsent />));
  const approve = [...host.querySelectorAll("button")].find(
    (b) => b.textContent === "Approve connection",
  )!;
  expect(approve.disabled).toBe(true);
  expect(mocks.grant).not.toHaveBeenCalled();
  await chooseSpace();
  expect(approve.disabled).toBe(false);
  await act(async () => approve.click());
  expect(mocks.grant).toHaveBeenCalledWith("coding-client", "selected-space");
  expect(mocks.grant.mock.invocationCallOrder[0]).toBeLessThan(
    mocks.approve.mock.invocationCallOrder[0],
  );
});
it("keeps consent unapproved if space authorization fails", async () => {
  mocks.grant.mockRejectedValue(new Error("Space access changed"));
  await act(async () => root.render(<OAuthConsent />));
  await chooseSpace();
  await act(async () =>
    [...host.querySelectorAll("button")]
      .find((b) => b.textContent === "Approve connection")!
      .click(),
  );
  expect(mocks.approve).not.toHaveBeenCalled();
  expect(host.textContent).toContain("Space access changed");
});
