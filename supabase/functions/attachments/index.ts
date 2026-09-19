import { createClient } from "npm:@supabase/supabase-js@2.115.0";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });
Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers });
  if (request.method !== "POST") {
    return response({ error: "Method not allowed" }, 405);
  }
  try {
    const authorization = request.headers.get("Authorization");
    if (!authorization) return response({ error: "Sign in first" }, 401);
    const url = Deno.env.get("SUPABASE_URL")!,
      key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    if (
      request.headers.get("Content-Type")?.startsWith("multipart/form-data")
    ) {
      const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: { headers: { Authorization: authorization } },
        auth: { persistSession: false },
      });
      const auth = await caller.auth.getUser();
      if (auth.error || !auth.data.user) {
        return response({ error: "Sign in first" }, 401);
      }
      const max = 10 * 1024 * 1024 + 65536;
      if (Number(request.headers.get("Content-Length")) > max) {
        return response({ error: "Files must be no larger than 10 MB" }, 413);
      }
      const stream = request.body?.getReader();
      if (!stream) return response({ error: "Missing upload" }, 400);
      const chunks: Uint8Array[] = [];
      let length = 0;
      for (;;) {
        const chunk = await stream.read();
        if (chunk.done) break;
        length += chunk.value.length;
        if (length > max) {
          await stream.cancel();
          return response({ error: "Files must be no larger than 10 MB" }, 413);
        }
        chunks.push(chunk.value);
      }
      const buffer = new Uint8Array(length);
      let offset = 0;
      for (const chunk of chunks) {
        buffer.set(chunk, offset);
        offset += chunk.length;
      }
      const form = await new Response(buffer, {
        headers: { "Content-Type": request.headers.get("Content-Type")! },
      }).formData();
      const file = form.get("file"), id = form.get("attachment");
      if (
        !(file instanceof File) || typeof id !== "string" || file.size < 1 ||
        file.size > 10485760
      ) return response({ error: "Invalid attachment" }, 400);
      const claimed = await caller.rpc("claim_attachment_upload", {
        p_attachment: id,
        p_bytes: file.size,
      });
      if (claimed.error || !claimed.data) {
        return response({
          error: "Upload reservation unavailable or the file size changed",
        }, 403);
      }
      const attachment = claimed.data;
      try {
        const uploaded = await admin.storage.from("message-attachments").upload(
          attachment.object_path,
          file,
          { upsert: false, contentType: attachment.mime_type },
        );
        if (uploaded.error) throw uploaded.error;
        // A concurrently deleted destination must not leave an untracked object.
        const existing = await admin.from("message_attachments").select("id")
          .eq("id", id).maybeSingle();
        if (existing.error || !existing.data) {
          await admin.storage.from("message-attachments").remove([
            attachment.object_path,
          ]);
          throw new Error("Destination unavailable");
        }
        return response({ uploaded: true });
      } finally {
        await admin.rpc("finish_attachment_upload", { p_attachment: id });
      }
    }
    const body = await request.json();
    if (body.action === "cleanup") {
      const maintenanceKey = Deno.env.get("SAIBI_MAINTENANCE_SECRET");
      if (
        authorization !== `Bearer ${key}` &&
        (!maintenanceKey || authorization !== `Bearer ${maintenanceKey}`)
      ) {
        return response({ error: "Platform maintenance only" }, 403);
      }
      try {
        const { data, error } = await admin.rpc(
          "attachment_cleanup_candidates",
        );
        if (error) throw error;
        const paths = (data ?? []).map(
          (row: { object_path: string }) => row.object_path,
        );
        if (paths.length) {
          const removed = await admin.storage
            .from("message-attachments")
            .remove(paths);
          if (removed.error) throw removed.error;
        }
        const released = await admin.rpc(
          "release_missing_attachment_reservations",
        );
        if (released.error) throw released.error;
        const logged = await admin.from("platform_maintenance_runs").insert({
          kind: "attachment-cleanup",
          succeeded: true,
          affected: paths.length,
        });
        if (logged.error) throw logged.error;
        return response({
          removed: paths.length,
          reservationsReleased: released.data,
        });
      } catch (error) {
        await admin.from("platform_maintenance_runs").insert({
          kind: "attachment-cleanup",
          succeeded: false,
        });
        throw error;
      }
    }
    if (body.action !== "delete" || typeof body.id !== "string") {
      return response({ error: "Choose a file to remove" }, 400);
    }
    const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false },
    });
    const auth = await caller.auth.getUser();
    if (auth.error || !auth.data.user) {
      return response({ error: "Sign in first" }, 401);
    }
    // This checked RPC only returns the caller's own files. Third-party OAuth
    // tokens cannot call it; no object path is ever accepted from the request.
    const { data, error } = await caller.rpc("my_message_attachments");
    if (error) return response({ error: "File access unavailable" }, 403);
    const file = data?.find((row: { id: string }) => row.id === body.id);
    if (!file) return response({ error: "File unavailable" }, 404);
    const removed = await admin.storage
      .from("message-attachments")
      .remove([file.object_path]);
    if (removed.error) throw removed.error;
    const released = await caller.rpc("discard_message_attachment", {
      p_attachment: file.id,
    });
    if (released.error) throw released.error;
    return response({ deleted: true });
  } catch {
    return response({
      error: "Could not complete the file operation. Try again.",
    }, 500);
  }
});
