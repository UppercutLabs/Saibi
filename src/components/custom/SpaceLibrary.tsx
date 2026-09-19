import { useEffect, useRef, useState } from "react";
import {
  canReviewLibrary,
  installLibrary,
  libraryPage,
  type LibraryCursor,
  reviewLibrary,
  libraryReviews,
  type LibraryReview,
  type LibraryVersion,
} from "../../adapters/space-library";
import { useStore } from "../../state/store";
import { serverById, upsertSpace } from "../../data/servers";
import { hasTeamAccess } from "../../state/permissions";
import { membershipOf, rolesForServer } from "../../state/selectors";
import { usePermissions } from "../../hooks/usePermissions";
import { Button, Chip, EmptyState, Modal } from "../ui/primitives";
import { CustomSpaceApp } from "./CustomSpaceApp";
import type { Space, Member, CustomSpaceRecord } from "../../types/domain";
import "./space-library.css";
export function SpaceLibrary({
  onClose,
  initialMode = "browse",
}: {
  onClose: () => void;
  initialMode?: "browse" | "review";
}) {
  const { state, dispatch, reload } = useStore(),
    permissions = usePermissions();
  const [mode, setMode] = useState<"browse" | "mine" | "review">(initialMode),
    [reviewer, setReviewer] = useState(false),
    [items, setItems] = useState<LibraryVersion[]>([]),
    [selected, setSelected] = useState<LibraryVersion | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0);
  const generation = useRef(0);
  const [query, setQuery] = useState(""),
    [search, setSearch] = useState(""),
    [cursor, setCursor] = useState<LibraryCursor>(),
    [hasMore, setHasMore] = useState(false),
    [loadingMore, setLoadingMore] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);
  const server = serverById(state.activeServerId);
  const demo = state.currentMemberId === "demo-viewer";
  useEffect(() => {
    if (demo) return;
    void canReviewLibrary()
      .then(setReviewer)
      .catch(() => setReviewer(false));
  }, [demo]);
  useEffect(() => {
    if (demo) {
      setLoading(false);
      return;
    }
    let active = true;
    generation.current++;
    setLoadingMore(false);
    setError("");
    setLoading(true);
    void libraryPage(mode, undefined, search)
      .then((r) => {
        if (active) {
          setItems(r.items);
          setCursor(r.cursor);
          setHasMore(r.hasMore);
        }
      })
      .catch((e) => {
        if (active) setError(e.message ?? "Could not load the library");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [demo, mode, state.currentMemberId, revision, search]);
  const more = async () => {
    const request = generation.current;
    setLoadingMore(true);
    setError("");
    try {
      const page = await libraryPage(mode, cursor, search);
      if (request !== generation.current) return;
      setItems((old) => [
        ...old,
        ...page.items.filter(
          (v) => !old.some((existing) => existing.id === v.id),
        ),
      ]);
      setCursor(page.cursor);
      setHasMore(page.hasMore);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load more apps");
    } finally {
      setLoadingMore(false);
    }
  };
  const team = hasTeamAccess({
    memberId: state.currentMemberId,
    server,
    membership: membershipOf(state.currentMemberId, server.id),
    roles: rolesForServer(server.id),
  });
  return (
    <Modal title="Custom Space Library" width={980} onClose={onClose}>
      <div className="library__intro">
        <h3>More ways to bring your people together.</h3>
        <p>
          Apps built by developers and reviewed by Saibi. Each server gets a
          separate installation, empty records and fresh setup.
        </p>
      </div>
      <div className="library__tabs">
        <Button
          variant={mode === "browse" ? "primary" : "secondary"}
          onClick={() => {
            setMode("browse");
            setSelected(null);
          }}
        >
          Browse
        </Button>
        <Button
          variant={mode === "mine" ? "primary" : "secondary"}
          onClick={() => {
            setMode("mine");
            setSelected(null);
          }}
        >
          My submissions
        </Button>
        {reviewer && (
          <Button
            variant={mode === "review" ? "primary" : "secondary"}
            onClick={() => {
              setMode("review");
              setSelected(null);
            }}
          >
            Saibi review queue
          </Button>
        )}
      </div>
      {!selected && (
        <label className="field">
          <span>Find an app</span>
          <input
            className="field__input"
            type="search"
            value={query}
            maxLength={100}
            placeholder="Search by name or what it does"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      )}
      {error && (
        <p role="alert">
          {error}{" "}
          <Button onClick={() => setRevision((n) => n + 1)}>Retry</Button>
        </p>
      )}
      {selected ? (
        <LibraryDetail
          key={selected.id}
          version={selected}
          reviewing={mode === "review" && reviewer}
          canInstall={permissions.can("manage.spaces")}
          team={team}
          serverName={server.name}
          back={() => setSelected(null)}
          complete={() => {
            setSelected(null);
            setRevision((n) => n + 1);
          }}
          install={async (name, audience) => {
            const space = await installLibrary(
              selected.id,
              server.id,
              name,
              audience,
            );
            upsertSpace(space, null);
            dispatch({ type: "upsert-space", space });
            dispatch({ type: "select-space", spaceId: space.id });
            reload();
            dispatch({
              type: "push-toast",
              toast: {
                title: `${name} added to ${server.name}`,
                detail:
                  "Complete its setup in Developer tools, then publish when ready.",
                tone: "success",
              },
            });
            setSelected(null);
            onClose();
          }}
        />
      ) : loading ? (
        <p role="status">Loading the library…</p>
      ) : !items.length ? (
        <EmptyState
          title={
            search
              ? "No matching apps"
              : mode === "browse"
                ? "The first apps are on their way"
                : "No submissions here yet"
          }
          body={
            mode === "browse"
              ? "You can start with a built-in template in any Custom Space. Developer apps appear here after Saibi staff approve them."
              : "Open a custom space you manage → Developer tools → Submit to library. Each new version gets a separate review."
          }
        />
      ) : (
        <div className="library__grid">
          {items.map((v) => (
            <button
              className="library__card"
              key={v.id}
              onClick={() => setSelected(v)}
            >
              <span className="library__glyph">{"{ }"}</span>
              <span>
                <strong>{v.title}</strong>
                <small>
                  v{v.version} ·{" "}
                  {v.status === "approved" ? "Reviewed by Saibi" : v.status}
                </small>
              </span>
              <p>{v.description}</p>
              <span className="library__card-footer">
                {v.configuration_schema.length
                  ? "Setup required"
                  : "Ready to customise"}{" "}
                <span aria-hidden="true">↗</span>
              </span>
            </button>
          ))}
        </div>
      )}
      {!selected && hasMore && !loading && (
        <Button disabled={loadingMore} onClick={() => void more()}>
          {loadingMore ? "Loading more…" : "Show more apps"}
        </Button>
      )}
    </Modal>
  );
}
export function LibraryDetail({
  version,
  reviewing,
  canInstall,
  team,
  serverName,
  back,
  complete,
  install,
}: {
  version: LibraryVersion;
  reviewing: boolean;
  canInstall: boolean;
  team: boolean;
  serverName: string;
  back: () => void;
  complete: () => void;
  install: (name: string, audience: "team" | "community") => Promise<void>;
}) {
  const [name, setName] = useState(
      version.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .slice(0, 40),
    ),
    [audience, setAudience] = useState<"team" | "community">("community"),
    [notes, setNotes] = useState(""),
    [attested, setAttested] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [preview, setPreview] = useState(false);
  const [reviews, setReviews] = useState<LibraryReview[]>([]),
    [reviewError, setReviewError] = useState("");
  useEffect(() => {
    let active = true;
    void libraryReviews(version.id)
      .then((rows) => {
        if (active) setReviews(rows);
      })
      .catch(() => {
        if (active)
          setReviewError(
            "Review history could not be loaded. Reopen this app to retry.",
          );
      });
    return () => {
      active = false;
    };
  }, [version.id]);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That action failed");
    } finally {
      setBusy(false);
    }
  };
  const capabilities =
    version.manifest.schemaVersion === 2
      ? version.manifest.app.permissions
      : version.manifest.capabilities;
  return (
    <section className="library__detail">
      <Button size="sm" onClick={back}>
        ← Back
      </Button>
      <h2>
        {version.title} <Chip>v{version.version}</Chip>
      </h2>
      <p>{version.description}</p>
      <h4>What this app can access</h4>
      <ul>
        {capabilities.map((c) => (
          <li key={c}>
            {(
              {
                "records.read": "Read records in this installation",
                "records.write.own":
                  "Create and edit each member’s own records",
                "viewer.read": "Read the current member’s display profile",
                "toast.show": "Show notices in Saibi",
                "records.write": "Managers can manage records",
                "server.spaces.read": "Read the available space context",
              } as Record<string, string>
            )[c] ?? c}
          </li>
        ))}
      </ul>
      <p>
        No external network access. API keys, passwords and other secrets are
        not supported by library apps. Configuration belongs to each
        installation and is never copied from the developer’s server.
      </p>
      <Button onClick={() => setPreview((v) => !v)}>
        {preview ? "Close preview" : "Preview with empty sample data"}
      </Button>
      {preview && <LibraryPreview version={version} />}
      <details>
        <summary>Inspect the exact package</summary>
        <pre className="library__source">
          {JSON.stringify(
            {
              manifest: version.manifest,
              setupFields: version.configuration_schema,
            },
            null,
            2,
          )}
        </pre>
        <small>Package SHA-256: {version.content_hash}</small>
      </details>
      {reviews.length > 0 && (
        <section aria-label="Review history">
          <h3>Review feedback</h3>
          {reviews.map((review) => (
            <article className="library__review" key={review.id}>
              <strong>
                {review.decision === "rejected"
                  ? "Changes requested"
                  : review.decision === "revoked"
                    ? "Withdrawn"
                    : "Approved"}{" "}
                · {new Date(review.created_at).toLocaleDateString()}
              </strong>
              <p>{review.notes}</p>
            </article>
          ))}
        </section>
      )}
      {reviewError && <p role="alert">{reviewError}</p>}
      {reviewing ? (
        <>
          <h3>Staff review</h3>
          <p>
            Inspect source for embedded secrets, personal information,
            server-specific data, obfuscated code and misleading behaviour.
            Exercise every control in preview. Confirm that the app works with
            empty data and clearly declares its setup.
          </p>
          <label className="field">
            <span>Review notes</span>
            <textarea
              className="field__input"
              value={notes}
              minLength={10}
              maxLength={2000}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={attested}
              onChange={(e) => setAttested(e.target.checked)}
            />{" "}
            I reviewed this exact version, its source and capabilities; it
            contains no embedded credentials or private server data.
          </label>
          <div className="library__tabs">
            {version.status === "pending" ? (
              <>
                <Button
                  variant="primary"
                  disabled={busy || !attested || notes.trim().length < 10}
                  onClick={() =>
                    void run(async () => {
                      await reviewLibrary(
                        version.id,
                        "approved",
                        notes,
                        attested,
                      );
                      complete();
                    })
                  }
                >
                  Approve this version
                </Button>
                <Button
                  disabled={busy || notes.trim().length < 10}
                  onClick={() =>
                    void run(async () => {
                      await reviewLibrary(version.id, "rejected", notes, false);
                      complete();
                    })
                  }
                >
                  Request changes
                </Button>
              </>
            ) : (
              <Button
                variant="danger"
                disabled={busy || notes.trim().length < 10}
                onClick={() =>
                  void run(async () => {
                    await reviewLibrary(version.id, "revoked", notes, false);
                    complete();
                  })
                }
              >
                Withdraw this version
              </Button>
            )}
          </div>
        </>
      ) : version.status === "approved" ? (
        <>
          <h3>Add to {serverName}</h3>
          <label className="field">
            Space name
            <input
              className="field__input"
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          {team && (
            <label className="field">
              Audience
              <select
                className="field__input"
                value={audience}
                onChange={(e) =>
                  setAudience(e.target.value as "team" | "community")
                }
              >
                <option value="community">Community members</option>
                <option value="team">Assigned Team members</option>
              </select>
            </label>
          )}
          <p>
            {version.configuration_schema.length
              ? `You’ll fill in ${version.configuration_schema.length} fresh setup field(s) in the new space. `
              : ""}
            Your installation starts unpublished so you can review it first.
            Developer updates are never applied automatically.
          </p>
          <Button
            variant="primary"
            disabled={busy || !canInstall || !name.trim()}
            onClick={() => void run(() => install(name, audience))}
          >
            {busy ? "Adding…" : `Add to ${serverName}`}
          </Button>
          {!canInstall && (
            <p>Ask someone with Manage spaces permission to add this app.</p>
          )}
        </>
      ) : (
        <p>
          This version is {version.status}. It cannot be installed from the
          library.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
export function LibraryPreview({ version }: { version: LibraryVersion }) {
  const [notice, setNotice] = useState(""),
    [records, setRecords] = useState<CustomSpaceRecord[]>([]),
    [configuration, setConfiguration] = useState<Record<string, string>>({});
  const space = {
    id: "library-preview",
    serverId: "library-preview",
    type: "custom",
    name: version.title,
    topic: "Isolated preview",
    permissionOverrides: [],
    unread: { hasUnread: false, mentions: 0, count: 0 },
  } as Space;
  const viewer = {
    id: "preview-member",
    displayName: "Preview member",
    handle: "preview",
    initials: "PM",
  } as Member;
  if (version.manifest.schemaVersion !== 2)
    return (
      <div className="library__preview">
        <strong>{version.manifest.display.layout} layout</strong>
        <p>
          This app starts with no records. It displays{" "}
          {version.manifest.recordTypes.map((t) => t.label).join(", ")} records
          added by your server’s managers.
        </p>
      </div>
    );
  return (
    <div className="library__preview">
      <p>
        Isolated preview. No real profile, server records or settings are
        supplied. Interactions use temporary sample records that disappear when
        the preview closes.
      </p>
      {version.configuration_schema.map((field) => (
        <label className="field" key={field.key}>
          <span>Sample {field.label}</span>
          <input
            className="field__input"
            value={configuration[field.key] ?? ""}
            maxLength={1000}
            onChange={(e) =>
              setConfiguration((v) => ({ ...v, [field.key]: e.target.value }))
            }
          />
        </label>
      ))}
      <CustomSpaceApp
        configuration={configuration}
        space={space}
        install={{
          spaceId: space.id,
          status: "unpublished",
          manifest: version.manifest,
          agentInstructions: "",
          publishedVersion: version.version,
          createdAt: "",
          updatedAt: "",
        }}
        manifest={version.manifest}
        records={records}
        viewer={viewer}
        previewOnly
        onRecordDeleted={(key) =>
          setRecords((old) =>
            old.filter((r) => r.externalKey !== `member:${viewer.id}:${key}`),
          )
        }
        onRecordUpserted={(record) =>
          setRecords((old) => [
            record,
            ...old.filter((r) => r.id !== record.id),
          ])
        }
        onToast={setNotice}
      />
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
