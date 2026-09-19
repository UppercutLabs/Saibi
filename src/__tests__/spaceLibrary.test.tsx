import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LibraryDetail,
  LibraryPreview,
} from "../components/custom/SpaceLibrary";
import { CustomSpaceApp } from "../components/custom/CustomSpaceApp";
import { templateManifest } from "../lib/custom-templates";
import type { LibraryVersion } from "../adapters/space-library";
import type { Member, Space } from "../types/domain";
const mocks = vi.hoisted(() => ({
  reviews: vi.fn(),
  review: vi.fn(),
  upsert: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("../adapters/space-library", () => ({
  libraryReviews: mocks.reviews,
  reviewLibrary: mocks.review,
  canReviewLibrary: vi.fn(),
  libraryVersions: vi.fn(),
  libraryPage: vi.fn(),
  installLibrary: vi.fn(),
}));
vi.mock("../adapters/customSpaces", () => ({
  upsertCustomSpaceMemberRecord: mocks.upsert,
  deleteCustomSpaceMemberRecord: mocks.remove,
}));
const manifest = templateManifest("feedback");
const version: LibraryVersion = {
  id: "version",
  app_id: "app",
  version: 1,
  title: "Demo board",
  description: "Share demo ideas with your community.",
  manifest,
  configuration_schema: [
    { key: "project_url", label: "Project URL", type: "url", required: true },
  ],
  content_hash: "test-hash",
  status: "pending",
  submitted_by: "developer",
  submitted_at: "2026-09-19T09:00:00Z",
  reviewed_at: null,
};
let host: HTMLDivElement, root: Root;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.resetAllMocks();
  mocks.reviews.mockResolvedValue([]);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});
async function message(
  frame: HTMLIFrameElement,
  data: unknown,
  source = frame.contentWindow,
) {
  await act(async () => {
    window.dispatchEvent(new MessageEvent("message", { source, data }));
  });
}
describe("space library", () => {
  it("previews with a synthetic member and temporary records without database writes", async () => {
    await act(async () => root.render(<LibraryPreview version={version} />));
    const frame = host.querySelector("iframe")!;
    const post = vi.spyOn(frame.contentWindow!, "postMessage");
    await message(frame, { source: "saibi.custom-space", type: "ready" });
    const initial = post.mock.calls
      .map((c) => c[0])
      .find((m) => m.type === "space.sync");
    expect(initial.payload.records).toEqual([]);
    expect(initial.payload.configuration).toEqual({});
    expect(initial.payload.viewer.id).toBe("preview-member");
    expect(initial.payload.space.id).toBe("library-preview");
    await message(frame, {
      source: "saibi.custom-space",
      type: "records.upsert",
      requestId: "new",
      payload: { recordType: "item", key: "one", data: { title: "Sample" } },
    });
    const reply = post.mock.calls
      .map((c) => c[0])
      .find((m) => m.requestId === "new");
    expect(reply.ok).toBe(true);
    expect(reply.data.createdBy).toBe("preview-member");
    expect(mocks.upsert).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
    await message(frame, {
      source: "saibi.custom-space",
      type: "records.delete",
      requestId: "delete",
      payload: { key: "one" },
    });
    expect(
      post.mock.calls.map((c) => c[0]).find((m) => m.requestId === "delete").ok,
    ).toBe(true);
    expect(mocks.remove).not.toHaveBeenCalled();
  });
  it("requires staff acknowledgement before enabling approval and shows review feedback", async () => {
    mocks.reviews.mockResolvedValue([
      {
        id: "review",
        decision: "rejected",
        notes: "Please fix the empty state.",
        created_at: version.submitted_at,
      },
    ]);
    await act(async () =>
      root.render(
        <LibraryDetail
          version={version}
          reviewing
          canInstall
          team
          serverName="Saibi"
          back={() => {}}
          complete={() => {}}
          install={vi.fn()}
        />,
      ),
    );
    expect(host.textContent).toContain("Please fix the empty state.");
    const approve = [...host.querySelectorAll("button")].find(
      (b) => b.textContent === "Approve this version",
    )!;
    const notes = host.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        "value",
      )!.set!.call(notes, "Source and permissions reviewed.");
      notes.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(approve.disabled).toBe(true);
    await act(async () =>
      host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click(),
    );
    expect(approve.disabled).toBe(false);
    await act(async () => approve.click());
    expect(mocks.review).toHaveBeenCalledWith(
      "version",
      "approved",
      "Source and permissions reviewed.",
      true,
    );
  });
  it("binds runtime writes to the current installation and ignores messages from another frame", async () => {
    const space = {
      id: "my-installation",
      serverId: "my-server",
      name: "Demos",
    } as Space;
    const viewer = {
      id: "member",
      displayName: "Member",
      handle: "member",
      initials: "M",
    } as Member;
    mocks.upsert.mockResolvedValue({
      id: "record",
      spaceId: space.id,
      recordType: "item",
      data: { title: "Own" },
      createdBy: viewer.id,
    });
    await act(async () =>
      root.render(
        <CustomSpaceApp
          space={space}
          viewer={viewer}
          manifest={manifest}
          records={[]}
          configuration={{ project_url: "https://mine.example" }}
          install={{
            spaceId: space.id,
            status: "published",
            manifest,
            agentInstructions: "",
            publishedVersion: 1,
            createdAt: "",
            updatedAt: "",
          }}
          onRecordUpserted={() => {}}
          onRecordDeleted={() => {}}
          onToast={() => {}}
        />,
      ),
    );
    const frame = host.querySelector("iframe")!;
    const request = {
      source: "saibi.custom-space",
      type: "records.upsert",
      requestId: "write",
      payload: {
        spaceId: "victim-space",
        serverId: "victim-server",
        recordType: "item",
        key: "own",
        data: { title: "Own" },
      },
    };
    await message(frame, request, window);
    expect(mocks.upsert).not.toHaveBeenCalled();
    await message(frame, request);
    expect(mocks.upsert).toHaveBeenCalledWith({
      spaceId: "my-installation",
      recordType: "item",
      key: "own",
      data: { title: "Own" },
    });
  });
});
