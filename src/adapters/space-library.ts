import { supabase } from "../lib/supabase";
import { mapSpace, type SpaceRow } from "./communityMap";
import type { CustomSpaceManifest, ID, Space } from "../types/domain";
export interface SetupField {
  key: string;
  label: string;
  type: "text" | "url";
  required: boolean;
}
export interface LibraryVersion {
  id: ID;
  app_id: ID;
  version: number;
  title: string;
  description: string;
  manifest: CustomSpaceManifest;
  configuration_schema: SetupField[];
  content_hash: string;
  status: "pending" | "approved" | "rejected" | "revoked";
  submitted_by: ID;
  submitted_at: string;
  reviewed_at: string | null;
}
export interface LibraryCursor {
  at: string;
  id: ID;
}
export async function libraryPage(
  mode: "browse" | "mine" | "review",
  cursor?: LibraryCursor,
  query = "",
) {
  const { data, error } = await supabase.rpc("list_space_library", {
    p_mode: mode,
    p_before_at: cursor?.at ?? null,
    p_before_id: cursor?.id ?? null,
    p_query: query,
  });
  if (error) throw error;
  const rows = (data ?? []) as LibraryVersion[];
  const items = rows.slice(0, 50),
    last = items.at(-1);
  return {
    items,
    hasMore: rows.length > 50,
    cursor: last ? { at: last.submitted_at, id: last.id } : undefined,
  };
}
export async function libraryVersions(
  mode: "browse" | "mine" | "review",
  _userId: ID,
): Promise<LibraryVersion[]> {
  return (await libraryPage(mode)).items;
}
export async function submitLibrary(input: {
  spaceId: ID;
  title: string;
  description: string;
  schema: SetupField[];
  appId?: ID;
}): Promise<LibraryVersion> {
  const { data, error } = await supabase.rpc("submit_space_library", {
    p_space: input.spaceId,
    p_title: input.title,
    p_description: input.description,
    p_schema: input.schema,
    p_app: input.appId ?? null,
  });
  if (error) throw error;
  return data;
}
export async function reviewLibrary(
  version: ID,
  decision: "approved" | "rejected" | "revoked",
  notes: string,
  attested: boolean,
) {
  const { error } = await supabase.rpc("review_space_library", {
    p_version: version,
    p_decision: decision,
    p_notes: notes,
    p_attested: attested,
  });
  if (error) throw error;
}
export async function installLibrary(
  version: ID,
  server: ID,
  name: string,
  audience: "team" | "community",
): Promise<Space> {
  const { data, error } = await supabase.rpc("install_space_library", {
    p_version: version,
    p_server: server,
    p_name: name,
    p_audience: audience,
  });
  if (error) throw error;
  const result = await supabase
    .from("spaces")
    .select("*")
    .eq("id", data)
    .single();
  if (result.error)
    throw new Error(
      "The space was added, but could not be opened. Refresh your server to find it.",
    );
  return mapSpace(result.data as SpaceRow);
}
export async function loadSetup(
  spaceId: ID,
): Promise<{ schema: SetupField[]; values: Record<string, string> }> {
  const { data, error } = await supabase
    .from("custom_space_configuration")
    .select("schema,values")
    .eq("space_id", spaceId)
    .maybeSingle();
  if (error) throw error;
  return data ?? { schema: [], values: {} };
}
export async function saveSetup(spaceId: ID, values: Record<string, string>) {
  const { error } = await supabase.rpc("save_custom_configuration", {
    p_space: spaceId,
    p_values: values,
  });
  if (error) throw error;
}
export async function saveSetupFields(spaceId: ID, schema: SetupField[]) {
  const { error } = await supabase.rpc("set_custom_setup_fields", {
    p_space: spaceId,
    p_schema: schema,
  });
  if (error) throw error;
}
export async function canReviewLibrary() {
  const { data, error } = await supabase.rpc("can_review_space_library");
  if (error) throw error;
  return Boolean(data);
}

export interface LibraryReview {
  id: ID;
  decision: string;
  notes: string;
  created_at: string;
}
export async function libraryReviews(versionId: ID): Promise<LibraryReview[]> {
  const { data, error } = await supabase
    .from("space_library_reviews")
    .select("id,decision,notes,created_at")
    .eq("version_id", versionId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}
export async function installedLibraryVersion(
  spaceId: ID,
): Promise<LibraryVersion | null> {
  const { data: installation, error } = await supabase
    .from("space_library_installs")
    .select("version_id")
    .eq("space_id", spaceId)
    .maybeSingle();
  if (error) throw error;
  if (!installation) return null;
  const { data, error: versionError } = await supabase
    .from("space_library_versions")
    .select("*")
    .eq("id", installation.version_id)
    .maybeSingle();
  if (versionError) throw versionError;
  return data as LibraryVersion | null;
}
