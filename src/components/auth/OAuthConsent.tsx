import { useEffect, useState } from "react";
import type { OAuthAuthorizationDetails } from "@supabase/supabase-js";
import {
  GithubLogoIcon,
  RobotIcon,
  ShieldCheckIcon,
} from "@phosphor-icons/react";

import {
  managedCustomSpaces,
  grantCustomSpaceAgent,
  type ManagedCustomSpace,
} from "../../adapters/custom-space-agents";
import { useAuth } from "../../auth/AuthContext";
import { saveOAuthAuthorization } from "../../auth/navigation";
import { supabase } from "../../lib/supabase";
import { Button } from "../ui/primitives";
import "./oauth-consent.css";

export function OAuthConsent() {
  const { session, loading, pending, signInWithGitHub } = useAuth();
  const authorizationId = new URLSearchParams(window.location.search).get(
    "authorization_id",
  );
  const [details, setDetails] = useState<OAuthAuthorizationDetails | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [spaces, setSpaces] = useState<ManagedCustomSpace[]>([]),
    [spaceId, setSpaceId] = useState("");
  useEffect(() => {
    if (!session) return;
    let active = true;
    void managedCustomSpaces()
      .then((rows) => {
        if (active) setSpaces(rows);
      })
      .catch(() => {
        if (active)
          setError(
            "Could not load the spaces you manage. Reload this page to retry.",
          );
      });
    return () => {
      active = false;
    };
  }, [session]);

  useEffect(() => {
    if (!session || !authorizationId) return;
    let cancelled = false;
    void supabase.auth.oauth
      .getAuthorizationDetails(authorizationId)
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !data) {
          setError(
            error?.message ?? "This authorization request is no longer valid.",
          );
          return;
        }
        if ("redirect_url" in data) {
          saveOAuthAuthorization(null);
          window.location.assign(data.redirect_url);
          return;
        }
        setDetails(data);
      });
    return () => {
      cancelled = true;
    };
  }, [authorizationId, session]);

  const signIn = async () => {
    if (!authorizationId) return;
    saveOAuthAuthorization(authorizationId);
    await signInWithGitHub();
  };

  const decide = async (decision: "approve" | "deny") => {
    if (!authorizationId) return;
    setBusy(true);
    setError(null);
    try {
      if (decision === "approve") {
        if (!details || !spaceId)
          throw new Error("Choose the Custom Space this agent may access.");
        await grantCustomSpaceAgent(details.client.id, spaceId);
      }
      const result =
        decision === "approve"
          ? await supabase.auth.oauth.approveAuthorization(authorizationId, {
              skipBrowserRedirect: true,
            })
          : await supabase.auth.oauth.denyAuthorization(authorizationId, {
              skipBrowserRedirect: true,
            });
      if (result.error || !result.data) {
        setError(result.error?.message ?? "Could not complete authorization.");
        setBusy(false);
        return;
      }
      saveOAuthAuthorization(null);
      window.location.assign(result.data.redirect_url);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not authorize this connection",
      );
      setBusy(false);
    }
  };

  return (
    <main className="oauthconsent">
      <section className="oauthconsent__card" aria-labelledby="oauth-title">
        <a className="oauthconsent__brand" href="/" aria-label="Saibi home">
          <span>SAIBI</span>
        </a>
        <div className="oauthconsent__mark" aria-hidden="true">
          <RobotIcon size={24} />
        </div>
        <p className="oauthconsent__eyebrow">Agent connection</p>
        <h1 id="oauth-title">Connect an agent to Saibi</h1>

        {!authorizationId ? (
          <p className="oauthconsent__error">
            This authorization link is missing its request ID.
          </p>
        ) : loading ? (
          <p className="oauthconsent__status">Checking your Saibi session…</p>
        ) : !session ? (
          <>
            <p className="oauthconsent__lede">
              Sign in with the same GitHub account you use for Saibi. You will
              review the agent's access before anything is shared.
            </p>
            <Button
              variant="primary"
              icon={<GithubLogoIcon size={17} weight="fill" />}
              loading={pending}
              onClick={() => void signIn()}
            >
              Continue with GitHub
            </Button>
          </>
        ) : details ? (
          <>
            <p className="oauthconsent__lede">
              <strong>{details.client.name}</strong> wants to help you build a
              Custom Space. Choose the space it may access. Your current manager
              permissions are checked on every action.
            </p>
            <dl className="oauthconsent__facts">
              <div>
                <dt>Signed in as</dt>
                <dd>{details.user.email}</dd>
              </div>
              <div>
                <dt>Client</dt>
                <dd>{details.client.uri || details.redirect_uri}</dd>
              </div>
              <div>
                <dt>Identity scopes</dt>
                <dd>{details.scope || "email"}</dd>
              </div>
            </dl>
            <label className="field">
              <span>Allow access to this Custom Space</span>
              <select
                className="field__input"
                value={spaceId}
                onChange={(e) => setSpaceId(e.target.value)}
              >
                <option value="">Choose a space…</option>
                {spaces.map((space) => (
                  <option key={space.id} value={space.id}>
                    {space.server_name} / {space.name}
                  </option>
                ))}
              </select>
            </label>
            <p>
              The agent can read and edit this space’s app code, brief and
              records, and publish or unpublish it. It cannot read your
              conversations or access other spaces. Revoke this grant in the
              space’s Developer tools.
            </p>
            {!spaces.length && (
              <p>
                Create a Custom Space in Saibi first, then return here to
                authorize your agent.
              </p>
            )}
            <div className="oauthconsent__notice">
              <ShieldCheckIcon size={18} />
              <p>
                Approving does not give the agent a database key. It receives a
                revocable token restricted to the Custom Spaces you authorize.
                Each server’s installation stays separate.
              </p>
            </div>
            {error && <p className="oauthconsent__error">{error}</p>}
            <div className="oauthconsent__actions">
              <Button disabled={busy} onClick={() => void decide("deny")}>
                Deny
              </Button>
              <Button
                variant="primary"
                disabled={!spaceId}
                loading={busy}
                onClick={() => void decide("approve")}
              >
                Approve connection
              </Button>
            </div>
          </>
        ) : error ? (
          <p className="oauthconsent__error">{error}</p>
        ) : (
          <p className="oauthconsent__status">Loading the client request…</p>
        )}
      </section>
    </main>
  );
}
