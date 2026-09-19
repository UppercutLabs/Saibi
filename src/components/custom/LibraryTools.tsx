import { useEffect, useState } from "react";
import {
  installedLibraryVersion,
  loadSetup,
  saveSetup,
  saveSetupFields,
  submitLibrary,
  libraryVersions,
  type SetupField,
  type LibraryVersion,
} from "../../adapters/space-library";
import { useStore } from "../../state/store";
import { Button } from "../ui/primitives";
import type { CustomSpaceInstall, Space } from "../../types/domain";
import "./space-library.css";
export function LibraryTools({
  space,
  install,
  onConfigurationChange,
}: {
  space: Space;
  install: CustomSpaceInstall;
  onConfigurationChange: (values: Record<string, string>) => void;
}) {
  const { state, dispatch } = useStore();
  const [schema, setSchema] = useState<SetupField[]>([]),
    [values, setValues] = useState<Record<string, string>>({}),
    [title, setTitle] = useState(space.name),
    [description, setDescription] = useState(space.topic ?? ""),
    [appId, setAppId] = useState(""),
    [mine, setMine] = useState<LibraryVersion[]>([]),
    [acknowledged, setAcknowledged] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [savedSchema, setSavedSchema] = useState("[]"),
    [origin, setOrigin] = useState<LibraryVersion | null>(null);
  const fieldsDirty = JSON.stringify(schema) !== savedSchema;
  useEffect(() => {
    let active = true;
    void loadSetup(space.id)
      .then((setup) => {
        if (active) {
          setSchema(setup.schema);
          setSavedSchema(JSON.stringify(setup.schema));
          setValues(setup.values);
        }
      })
      .catch((e) => {
        if (active) setError(e.message ?? "Could not load setup");
      });
    void libraryVersions("mine", state.currentMemberId)
      .then((rows) => {
        if (active)
          setMine(
            rows.filter(
              (r, i) => rows.findIndex((v) => v.app_id === r.app_id) === i,
            ),
          );
      })
      .catch(() => {
        if (active)
          setError(
            "Could not load your submissions. Reopen Developer tools to retry.",
          );
      });
    return () => {
      active = false;
    };
  }, [space.id, state.currentMemberId]);
  useEffect(() => {
    let active = true;
    void installedLibraryVersion(space.id)
      .then((v) => {
        if (active) setOrigin(v);
      })
      .catch(() => {
        if (active)
          setError(
            "Could not load installed app details. Reopen Developer tools to retry.",
          );
      });
    return () => {
      active = false;
    };
  }, [space.id]);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  };
  const edit = (index: number, patch: Partial<SetupField>) =>
    setSchema((fields) =>
      fields.map((f, i) => (i === index ? { ...f, ...patch } : f)),
    );
  return (
    <div className="library__setup">
      {origin && (
        <p role={origin.status === "revoked" ? "alert" : undefined}>
          Installed from the library:{" "}
          <strong>
            {origin.title} v{origin.version}
          </strong>
          .{" "}
          {origin.status === "revoked"
            ? "Saibi withdrew this version. This installation is offline; choose an approved replacement from the library. Your records are preserved."
            : "Updates are reviewed separately and never installed automatically."}
        </p>
      )}
      <details open={schema.length > 0}>
        <summary>Settings for this installation</summary>
        <p>
          These non-secret values belong only to {space.name}. They are visible
          to people using this space. Never enter API keys, tokens or passwords.
        </p>
        {schema.map((field) => (
          <label
            className="field"
            key={`${field.key}-${schema.indexOf(field)}`}
          >
            <span>
              {field.label}
              {field.required ? " *" : ""}
            </span>
            <input
              className="field__input"
              type={field.type === "url" ? "url" : "text"}
              value={values[field.key] ?? ""}
              maxLength={1000}
              placeholder={field.type === "url" ? "https://…" : undefined}
              onChange={(e) =>
                setValues((v) => ({ ...v, [field.key]: e.target.value }))
              }
            />
          </label>
        ))}
        {schema.length > 0 && (
          <Button
            disabled={busy || fieldsDirty}
            onClick={() =>
              void run(async () => {
                await saveSetup(space.id, values);
                onConfigurationChange(values);
                dispatch({
                  type: "push-toast",
                  toast: {
                    title: "Installation settings saved",
                    tone: "success",
                  },
                });
              })
            }
          >
            Save installation settings
          </Button>
        )}
        <details>
          <summary>Developer: declare setup fields</summary>
          <p>
            Read these through <code>space.sync → payload.configuration</code>.
            Shared packages carry field definitions only, with no preset values.
            Unpublish an existing app before changing these definitions.
          </p>
          <div className="library__setup-fields">
            {schema.map((f, i) => (
              <div key={i}>
                <input
                  aria-label={`Field ${i + 1} key`}
                  className="field__input"
                  placeholder="Key, e.g. project_url"
                  value={f.key}
                  maxLength={40}
                  onChange={(e) => edit(i, { key: e.target.value })}
                />
                <input
                  aria-label={`Field ${i + 1} label`}
                  className="field__input"
                  placeholder="Label"
                  value={f.label}
                  maxLength={80}
                  onChange={(e) => edit(i, { label: e.target.value })}
                />
                <select
                  aria-label={`Field ${i + 1} type`}
                  className="field__input"
                  value={f.type}
                  onChange={(e) =>
                    edit(i, { type: e.target.value as "text" | "url" })
                  }
                >
                  <option value="text">Text</option>
                  <option value="url">URL</option>
                </select>
                <label>
                  <input
                    type="checkbox"
                    checked={f.required}
                    onChange={(e) => edit(i, { required: e.target.checked })}
                  />
                  Required
                </label>
                <Button
                  size="sm"
                  onClick={() => setSchema((s) => s.filter((_, n) => n !== i))}
                >
                  Remove
                </Button>
              </div>
            ))}
          </div>
          <div className="library__tabs">
            <Button
              disabled={schema.length >= 12 || busy}
              onClick={() =>
                setSchema((s) => [
                  ...s,
                  { key: "", label: "", type: "text", required: false },
                ])
              }
            >
              Add setup field
            </Button>
            <Button
              disabled={busy || fieldsDirty}
              onClick={() =>
                void run(async () => {
                  await saveSetupFields(space.id, schema);
                  const setup = await loadSetup(space.id);
                  setSchema(setup.schema);
                  setSavedSchema(JSON.stringify(setup.schema));
                  setValues(setup.values);
                  onConfigurationChange(setup.values);
                  dispatch({
                    type: "push-toast",
                    toast: { title: "Setup fields saved", tone: "success" },
                  });
                })
              }
            >
              Save field definitions
            </Button>
          </div>
        </details>
      </details>
      <details className="library__submission">
        <summary>Submit this app to the library</summary>
        <p>
          Saibi staff review each version before other servers can install it.
          This submits the current published app code, field definitions and
          capabilities. Records, entered settings and your developer brief are
          excluded.
        </p>
        <label className="field">
          App title
          <input
            className="field__input"
            value={title}
            maxLength={80}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className="field">
          What does it help people do?
          <textarea
            className="field__input"
            rows={3}
            minLength={20}
            maxLength={1200}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        {mine.length > 0 && (
          <label className="field">
            Submission
            <select
              className="field__input"
              value={appId}
              onChange={(e) => setAppId(e.target.value)}
            >
              <option value="">New library app</option>
              {mine.map((v) => (
                <option key={v.app_id} value={v.app_id}>
                  New version of {v.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(e) => setAcknowledged(e.target.checked)}
          />{" "}
          I have the right to share this app. It works with empty data, contains
          no embedded credentials or private information, and uses setup fields
          for server-specific values.
        </label>
        <div className="library__tabs">
          <Button
            variant="primary"
            disabled={
              busy ||
              fieldsDirty ||
              !acknowledged ||
              install.status !== "published" ||
              title.trim().length < 3 ||
              description.trim().length < 20
            }
            onClick={() =>
              void run(async () => {
                const submitted = await submitLibrary({
                  spaceId: space.id,
                  title,
                  description,
                  schema,
                  appId: appId || undefined,
                });
                setAppId(submitted.app_id);
                setAcknowledged(false);
                setMine((old) => [
                  submitted,
                  ...old.filter((v) => v.app_id !== submitted.app_id),
                ]);
                dispatch({
                  type: "push-toast",
                  toast: {
                    title: `${submitted.title} v${submitted.version} submitted`,
                    detail:
                      "Only you and Saibi staff can see it until it is approved.",
                    tone: "success",
                  },
                });
              })
            }
          >
            Submit for Saibi review
          </Button>
          <Button
            onClick={() =>
              dispatch({
                type: "set-overlay",
                overlay: { kind: "space-library" },
              })
            }
          >
            Open library & submissions
          </Button>
        </div>
        {install.status !== "published" && (
          <p>Publish and test this app in your server first.</p>
        )}
      </details>
      {fieldsDirty && (
        <p>
          Save your field definitions before saving settings or submitting to
          the library.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
