import { useEffect, useState } from "react";
import type { OAuthGrant } from "@supabase/supabase-js";
import { supabase } from "../../lib/supabase";
import {
  customSpaceAgentGrants,
  grantCustomSpaceAgent,
  revokeCustomSpaceAgent,
  type CustomAgentGrant,
} from "../../adapters/custom-space-agents";
import { useStore } from "../../state/store";
import { Button } from "../ui/primitives";
import type { ID } from "../../types/domain";
export function AgentConnections({ spaceId }: { spaceId: ID }) {
  const { state } = useStore();
  const [grants, setGrants] = useState<CustomAgentGrant[]>([]),
    [clients, setClients] = useState<OAuthGrant[]>([]),
    [client, setClient] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    void Promise.all([
      customSpaceAgentGrants(spaceId),
      supabase.auth.oauth.listGrants(),
    ])
      .then(([rows, oauth]) => {
        if (!active) return;
        if (oauth.error) throw oauth.error;
        setGrants(rows);
        setClients(oauth.data ?? []);
        setError("");
      })
      .catch((e) => {
        if (active) setError(e.message ?? "Could not load agent connections");
      });
    return () => {
      active = false;
    };
  }, [spaceId, revision]);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await work();
      setRevision((v) => v + 1);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not change agent access",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <details className="library__submission">
      <summary>Connected development agents</summary>
      <p>
        An agent needs explicit access to this space as well as your current
        Manage spaces permission. Access includes its app code, developer brief
        and records. It does not grant access to other spaces or messages.
      </p>
      {grants.map((g) => (
        <div className="library__tabs" key={`${g.user_id}:${g.client_id}`}>
          <span>
            <strong>{g.client_name}</strong> ·{" "}
            {g.user_id === state.currentMemberId
              ? "your connection"
              : "a manager’s connection"}
          </span>
          <Button
            size="sm"
            variant="danger"
            disabled={busy}
            onClick={() =>
              void run(() =>
                revokeCustomSpaceAgent(g.client_id, spaceId, g.user_id),
              )
            }
          >
            Revoke this space
          </Button>
        </div>
      ))}
      {!grants.length && <p>No agents have access to this space.</p>}
      {clients.length > 0 ? (
        <>
          <label className="field">
            <span>Allow an existing agent connection</span>
            <select
              className="field__input"
              value={client}
              onChange={(e) => setClient(e.target.value)}
            >
              <option value="">Choose an agent…</option>
              {clients.map((g) => (
                <option key={g.client.id} value={g.client.id}>
                  {g.client.name}
                </option>
              ))}
            </select>
          </label>
          <Button
            disabled={!client || busy}
            onClick={() =>
              void run(() => grantCustomSpaceAgent(client, spaceId))
            }
          >
            Grant access to this space
          </Button>
        </>
      ) : (
        <p>
          Connect your MCP client using the setup prompt below, then choose this
          space on Saibi’s approval screen.
        </p>
      )}
      {error && (
        <p role="alert">
          {error}{" "}
          <Button size="sm" onClick={() => setRevision((v) => v + 1)}>
            Retry
          </Button>
        </p>
      )}
    </details>
  );
}
