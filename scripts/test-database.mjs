/** Disposable native PostgreSQL database. Requires PostgreSQL 17+ tools/server. */
import { spawnSync, spawn } from "node:child_process";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { createHmac, randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { once } from "node:events";

const database = `saibi_test_${process.pid}`;
const host = process.env.SAIBI_TEST_PGHOST ?? "/tmp/saibi-db-test";
if (
  !["localhost", "127.0.0.1", "::1"].includes(host) &&
  !host.startsWith("/tmp/")
) {
  throw new Error("Database tests only run on a local test server.");
}
const bin =
  process.env.SAIBI_TEST_PGBIN ??
  (existsSync("/opt/homebrew/opt/postgresql@17/bin/psql")
    ? "/opt/homebrew/opt/postgresql@17/bin"
    : "");
const connection = ["-h", host, "-p", process.env.SAIBI_TEST_PGPORT ?? "65432"];
function command(name, args, input) {
  const result = spawnSync(
    bin ? path.join(bin, name) : name,
    [...connection, ...args],
    { input, encoding: "utf8" },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr);
  return result.stdout;
}
function sql(input) {
  return command(
    "psql",
    ["-X", "-qAt", "-d", database, "-v", "ON_ERROR_STOP=1"],
    input,
  );
}
function concurrent(input) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin ? path.join(bin, "psql") : "psql", [
      ...connection,
      "-X",
      "-qAt",
      "-d",
      database,
      "-v",
      "ON_ERROR_STOP=1",
    ]);
    let output = "";
    let error = "";
    child.stdout.on("data", (data) => {
      output += data;
    });
    child.stderr.on("data", (data) => {
      error += data;
    });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, output, error }));
    child.stdin.end(input);
  });
}
async function testHttpGateway() {
  const postgrest =
    process.env.SAIBI_TEST_POSTGREST ??
    (existsSync("/opt/homebrew/bin/postgrest")
      ? "/opt/homebrew/bin/postgrest"
      : null);
  if (!postgrest) {
    if (process.env.CI)
      throw new Error(
        "PostgREST is required for HTTP authorization checks in CI",
      );
    console.log("PostgREST not installed; HTTP gateway check skipped.");
    return;
  }
  const fixture = JSON.parse(
    sql(`
    insert into auth.users(id,email) values('a9000000-0000-4000-8000-000000000001','http-owner@test.invalid');
    insert into auth.oauth_clients(id,client_name) values('b9000000-0000-4000-8000-000000000001','HTTP test client');
    insert into auth.sessions(id,user_id,oauth_client_id) values('c9000000-0000-4000-8000-000000000001','a9000000-0000-4000-8000-000000000001','b9000000-0000-4000-8000-000000000001');
    set role authenticated;
    select set_config('request.jwt.claim.sub','a9000000-0000-4000-8000-000000000001',false);
    select public.create_server('HTTP test','HTTP','Local authorization tests') as server_id \\gset
    select public.create_custom_space(:'server_id',null,'approved','',0,'community') as space_id \\gset
    select public.create_custom_space(:'server_id',null,'other','',1,'community') as other_id \\gset
    select public.grant_custom_space_agent('b9000000-0000-4000-8000-000000000001',:'space_id');
    select json_build_object('server',:'server_id','space',:'space_id','other',:'other_id');
  `)
      .trim()
      .split("\n")
      .at(-1),
  );
  const listener = createServer();
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const port = listener.address().port;
  await new Promise((resolve) => listener.close(resolve));
  const secret = randomBytes(40).toString("base64");
  const jwt = (oauth) => {
    const encode = (value) =>
      Buffer.from(JSON.stringify(value)).toString("base64url");
    const payload =
      encode({ alg: "HS256", typ: "JWT" }) +
      "." +
      encode({
        sub: "a9000000-0000-4000-8000-000000000001",
        role: "authenticated",
        exp: Math.floor(Date.now() / 1000) + 300,
        ...(oauth
          ? {
              client_id: "b9000000-0000-4000-8000-000000000001",
              session_id: "c9000000-0000-4000-8000-000000000001",
            }
          : {}),
      });
    return (
      payload +
      "." +
      createHmac("sha256", secret).update(payload).digest("base64url")
    );
  };
  const uri = new URL("postgresql://localhost/" + database);
  uri.username = process.env.PGUSER ?? process.env.USER;
  uri.password = process.env.PGPASSWORD ?? "";
  uri.searchParams.set("host", host);
  uri.searchParams.set("port", process.env.SAIBI_TEST_PGPORT ?? "65432");
  const child = spawn(postgrest, [], {
    env: {
      ...process.env,
      PGRST_DB_URI: uri.toString(),
      PGRST_DB_SCHEMAS: "public",
      PGRST_DB_ANON_ROLE: "anon",
      PGRST_DB_PRE_REQUEST: "public.check_api_client",
      PGRST_JWT_SECRET: secret,
      PGRST_SERVER_HOST: "127.0.0.1",
      PGRST_SERVER_PORT: String(port),
    },
    stdio: "ignore",
  });
  try {
    const base = "http://127.0.0.1:" + port;
    for (let attempt = 0; ; attempt++) {
      try {
        await fetch(base + "/");
        break;
      } catch {
        if (attempt > 80) throw new Error("Local PostgREST did not start");
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    const call = async (path, body, oauth = true) =>
      fetch(base + path, {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + jwt(oauth),
          "Content-Type": "application/json",
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    const ok = await call("/rpc/mcp_space_call", {
      p_server: fixture.server,
      p_space: fixture.space,
      p_tool: "context",
    });
    if (ok.status !== 200)
      throw new Error("Scoped MCP HTTP call failed: " + (await ok.text()));
    const wrong = await call("/rpc/mcp_space_call", {
      p_server: fixture.server,
      p_space: fixture.other,
      p_tool: "context",
    });
    const rpc = await call("/rpc/create_server", {
      p_name: "Unwanted",
      p_tag: "BAD",
    });
    const rows = await call("/profiles?select=id");
    if (wrong.status !== 403 || rpc.status !== 403 || rows.status !== 403)
      throw new Error("OAuth HTTP authorization escaped its gateway");
    const browser = await call("/profiles?select=id", undefined, false);
    if (browser.status !== 200)
      throw new Error("First-party API access was incorrectly blocked");
    sql(
      "delete from auth.sessions where id='c9000000-0000-4000-8000-000000000001';",
    );
    const revoked = await call("/rpc/mcp_space_call", {
      p_server: fixture.server,
      p_space: fixture.space,
      p_tool: "context",
    });
    if (revoked.status !== 403)
      throw new Error("Revoked OAuth session retained HTTP access");
    console.log(
      "Passed real HTTP JWT/gateway checks: explicit scope, URL tampering, direct tables/RPCs, first-party access and session revocation.",
    );
  } finally {
    if (child.exitCode === null) {
      const exited = once(child, "exit");
      child.kill("SIGTERM");
      await exited;
    }
  }
}
command("createdb", [database]);
try {
  sql(readFileSync("supabase/tests/bootstrap.sql", "utf8"));
  const migrations = readdirSync("supabase/migrations")
    .filter((name) => name.endsWith(".sql"))
    .sort();
  for (const file of migrations) {
    try {
      sql(
        `begin;\n${readFileSync(`supabase/migrations/${file}`, "utf8")}\ncommit;`,
      );
    } catch (error) {
      throw new Error(`Migration ${file}: ${error.message}`);
    }
  }
  console.log(
    `Replayed ${migrations.length} migrations from an empty database.`,
  );
  for (const file of readdirSync("supabase/tests")
    .filter((name) => name.endsWith(".sql") && name !== "bootstrap.sql")
    .sort()) {
    sql(readFileSync(`supabase/tests/${file}`, "utf8"));
    console.log(`Passed ${file}.`);
  }
  sql(`
    insert into auth.users(id,email) select ('90000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid, 'race'||i||'@test.invalid' from generate_series(1,3) i;
    insert into public.servers(id,name,tag,owner_id) values('90000000-0000-4000-8000-000000000004','Concurrent invitations','CI','90000000-0000-4000-8000-000000000001');
    insert into public.invites(code,server_id,created_by,max_uses) values('RACE2345','90000000-0000-4000-8000-000000000004','90000000-0000-4000-8000-000000000001',1);
  `);
  const results = await Promise.all(
    [2, 3].map((id) =>
      concurrent(`
    begin;
    set local role authenticated;
    select set_config('request.jwt.claim.sub','90000000-0000-4000-8000-00000000000${id}',true);
    select public.redeem_invite('RACE2345');
    select pg_sleep(0.15);
    commit;
  `),
    ),
  );
  if (
    results.filter((r) => r.status === 0).length !== 1 ||
    !results.find((r) => r.error.includes("used up"))
  )
    throw new Error(`Invite race failed: ${JSON.stringify(results)}`);
  const count = sql(
    "select count(*) from memberships where server_id='90000000-0000-4000-8000-000000000004'; select uses from invites where code='RACE2345';",
  ).trim();
  if (count !== "1\n1") throw new Error(`Invite race count failed: ${count}`);
  console.log("Passed concurrent single-use invite redemption.");
  await testHttpGateway();
} finally {
  command("dropdb", ["--if-exists", database]);
}
