import { reviewQuery } from "./review-query.mjs";
import http from "node:http";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import next from "next";
import pg from "pg";
import { Server } from "socket.io";
import { createClient } from "redis";
import { createAdapter } from "@socket.io/redis-adapter";
import { seedTasks } from "./seed.mjs";
import { field, fail, changeTask, createTask } from "./domain.mjs";

const port = Number(process.env.PORT || 3000);
const prod = process.env.NODE_ENV === "production";
if (!process.env.DATABASE_URL || (prod && !process.env.APP_ORIGIN))
  throw Error("Configure DATABASE_URL and APP_ORIGIN before starting.");
const origin = new URL(process.env.APP_ORIGIN || "http://localhost:" + port)
  .origin;
const secure = origin.startsWith("https://");
const googleEnabled = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
);
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
pool.on("error", (err) =>
  console.error("Idle database connection failed", err.code),
);
async function transaction(run) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await run(db);
    await db.query("COMMIT");
    return result;
  } catch (err) {
    await db.query("ROLLBACK");
    throw err;
  } finally {
    db.release();
  }
}
await transaction(async (db) => {
  await db.query("SELECT pg_advisory_xact_lock(724905117)");
  await db.query(
    await readFile(new URL("./schema.sql", import.meta.url), "utf8"),
  );
});
const app = next({ dev: !prod, port });
await app.prepare();
const nextHandler = app.getRequestHandler();
const token = () => randomBytes(32).toString("hex");
const digest = (v) => createHash("sha256").update(v).digest("hex");
const sid = (req) =>
  (req.headers.cookie || "")
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith("relay_session="))
    ?.slice(14);
const cookie = (res, value, age) =>
  res.setHeader(
    "Set-Cookie",
    "relay_session=" +
      value +
      "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
      age +
      (secure ? "; Secure" : ""),
  );
const uuid = (value) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
async function session(req) {
  const t = sid(req);
  if (!t) return null;
  const { rows } = await pool.query(
    "SELECT u.id,u.name,u.email FROM relay_sessions s JOIN relay_users u ON u.id=s.user_id WHERE s.hash=$1 AND s.expires_at>now()",
    [digest(t)],
  );
  return rows[0];
}
async function newSession(db, uid) {
  const t = token();
  await db.query(
    "INSERT INTO relay_sessions VALUES ($1,$2,now()+interval '30 days')",
    [digest(t), uid],
  );
  return t;
}
async function newProject(db, uid, name, tasks = []) {
  const id = randomUUID();
  await db.query("INSERT INTO relay_projects(id,name,tasks) VALUES($1,$2,$3)", [
    id,
    name,
    JSON.stringify(tasks),
  ]);
  await db.query("INSERT INTO relay_members VALUES($1,$2,'owner')", [id, uid]);
  return id;
}
async function ensureGuest(req, res) {
  let user = await session(req);
  if (user) return user;
  user = { id: randomUUID(), name: "Studio Guest", email: null };
  const t = await transaction(async (db) => {
    await db.query("INSERT INTO relay_users(id,name) VALUES($1,$2)", [
      user.id,
      user.name,
    ]);
    await newProject(db, user.id, "Orbit Studio", seedTasks());
    return newSession(db, user.id);
  });
  cookie(res, t, 2592000);
  return user;
}
async function readBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 32768) fail(413, "Request too large.");
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  if (
    !req.headers["content-type"]
      ?.split(";")[0]
      .trim()
      .startsWith("application/json")
  )
    fail(415, "Send JSON.");
  let result;
  try {
    result = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    fail(400, "Invalid JSON.");
  }
  if (!result || Array.isArray(result) || typeof result !== "object")
    fail(400, "Expected an object.");
  return result;
}
function json(res, value, status = 200) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(value));
}
function redirect(res, location) {
  res.writeHead(303, {
    location,
    "cache-control": "no-store",
    "referrer-policy": "no-referrer",
  });
  res.end();
}
async function board(req, res, url) {
  const user = await ensureGuest(req, res);
  const projects = (
    await pool.query(
      "SELECT p.id,p.name,m.role FROM relay_projects p JOIN relay_members m ON m.project_id=p.id WHERE m.user_id=$1 ORDER BY p.created_at,p.id",
      [user.id],
    )
  ).rows;
  const key = url.searchParams.get("project");
  const project = key ? projects.find((p) => p.id === key) : projects[0];
  if (!project) fail(404, "Project unavailable.");
  const { rows } = await pool.query(
    "SELECT tasks FROM relay_projects WHERE id=$1",
    [project.id],
  );
  return json(res, {
    user,
    projects,
    project,
    tasks: rows[0].tasks,
    googleEnabled,
  });
}
async function mutation(req, res, parts, user) {
  const [, , , pid, action, tid, extra] = parts;
  if (!uuid(pid) || parts.length > 7) fail(404, "Unknown project route.");
  const input = await readBody(req);
  const result = await transaction(async (db) => {
    const row = (
      await db.query(
        "SELECT p.tasks,m.role FROM relay_projects p JOIN relay_members m ON m.project_id=p.id WHERE p.id=$1 AND m.user_id=$2 FOR UPDATE OF p",
        [pid, user.id],
      )
    ).rows[0];
    if (!row) fail(404, "Project unavailable.");
    const { role, tasks } = row;
    if (action === "invites" && !tid && req.method === "POST") {
      if (role !== "owner") fail(403, "Only the owner can invite members.");
      if (!["client", "editor"].includes(input.role))
        fail(400, "Invalid invitation role.");
      const t = token();
      await db.query(
        "INSERT INTO relay_invites VALUES($1,$2,$3,now()+interval '7 days')",
        [digest(t), pid, input.role],
      );
      return { url: origin + "/invite/" + t };
    }
    if (action !== "tasks") fail(404, "Unknown action.");
    let task;
    if (!tid && req.method === "POST") {
      if (role === "client") fail(403, "Editor access required.");
      task = createTask(input);
      tasks.push(task);
    } else {
      task = tasks.find((t) => t.id === tid);
      if (!task) fail(404, "Task unavailable.");
      if (extra === "comments" && req.method === "POST") {
        task.comments.push({
          id: randomUUID(),
          author: user.name,
          body: field(input.body, 4000, true),
          createdAt: new Date().toISOString(),
        });
      } else if (!extra && req.method === "PATCH")
        changeTask(task, input, role);
      else if (!extra && req.method === "DELETE") {
        if (role === "client") fail(403, "Editor access required.");
        tasks.splice(tasks.indexOf(task), 1);
      } else fail(405, "Unsupported action.");
    }
    await db.query("UPDATE relay_projects SET tasks=$2 WHERE id=$1", [
      pid,
      JSON.stringify(tasks),
    ]);
    return { id: task.id };
  });
  io.to(pid).emit("changed", pid);
  return json(res, result);
}
async function acceptInvite(req, res, secret) {
  if (!/^[\da-f]{64}$/.test(secret)) fail(404, "Invitation unavailable.");
  const user = await ensureGuest(req, res);
  const project = await transaction(async (db) => {
    const invite = (
      await db.query(
        "SELECT * FROM relay_invites WHERE hash=$1 AND expires_at>now() FOR UPDATE",
        [digest(secret)],
      )
    ).rows[0];
    if (!invite) fail(410, "This invitation has expired or already been used.");
    const prior = (
      await db.query(
        "SELECT role FROM relay_members WHERE project_id=$1 AND user_id=$2",
        [invite.project_id, user.id],
      )
    ).rows[0];
    if (!prior) {
      await db.query(
        "INSERT INTO relay_members VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
        [invite.project_id, user.id, invite.role],
      );
      await db.query("DELETE FROM relay_invites WHERE hash=$1", [
        digest(secret),
      ]);
    }
    return invite.project_id;
  });
  return redirect(res, "/?project=" + project);
}
async function google(req, res, url) {
  if (!googleEnabled) fail(503, "Google sign-in has not been configured.");
  const hash = digest(sid(req) || "");
  const user = await session(req);
  if (!user) fail(401, "Open the board before signing in.");
  const callback = origin + "/auth/google/callback";
  if (url.pathname === "/auth/google") {
    const state = token();
    await pool.query(
      "INSERT INTO relay_oauth VALUES ($1,$2,now()+interval '10 minutes')",
      [digest(state), hash],
    );
    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      redirect_uri: callback,
      response_type: "code",
      scope: "openid email profile",
      state,
    });
    return redirect(
      res,
      "https://accounts.google.com/o/oauth2/v2/auth?" + params,
    );
  }
  const consumed = await pool.query(
    "DELETE FROM relay_oauth WHERE hash=$1 AND session_hash=$2 AND expires_at>now() RETURNING hash",
    [digest(url.searchParams.get("state") || ""), hash],
  );
  if (!consumed.rowCount || !url.searchParams.get("code"))
    fail(
      400,
      "Sign-in expired or cancelled. Return to the board to try again.",
    );
  const exchange = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: url.searchParams.get("code"),
      redirect_uri: callback,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!exchange.ok) fail(401, "Google could not complete sign-in.");
  const { access_token } = await exchange.json();
  const profile = await fetch(
    "https://openidconnect.googleapis.com/v1/userinfo",
    {
      headers: { Authorization: "Bearer " + access_token },
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!profile.ok) fail(401, "Google profile unavailable.");
  const info = await profile.json();
  if (!info.sub || !info.email_verified)
    fail(401, "A verified Google account is required.");
  const fresh = await transaction(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [info.sub]);
    const current = (
      await db.query(
        "SELECT google_sub FROM relay_users WHERE id=$1 FOR UPDATE",
        [user.id],
      )
    ).rows[0];
    if (current.google_sub && current.google_sub !== info.sub)
      fail(409, "Sign out before switching accounts.");
    const prior = (
      await db.query("SELECT id FROM relay_users WHERE google_sub=$1", [
        info.sub,
      ])
    ).rows[0];
    const uid = prior?.id || user.id;
    if (uid !== user.id) {
      await db.query(
        "INSERT INTO relay_members SELECT project_id,$1,role FROM relay_members WHERE user_id=$2 ON CONFLICT DO NOTHING",
        [uid, user.id],
      );
      await db.query("DELETE FROM relay_members WHERE user_id=$1", [user.id]);
    }
    await db.query(
      "UPDATE relay_users SET google_sub=$1,name=$2,email=$3 WHERE id=$4",
      [
        info.sub,
        String(info.name || info.email).slice(0, 100),
        info.email,
        uid,
      ],
    );
    await db.query("DELETE FROM relay_sessions WHERE hash=$1", [hash]);
    return newSession(db, uid);
  });
  cookie(res, fresh, 2592000);
  return redirect(res, "/");
}
async function route(req, res) {
  const url = new URL(req.url, origin);
  const path = url.pathname;
  if (path === "/healthz") {
    await pool.query("SELECT 1");
    return json(res, { ok: true });
  }
  if (!/^\/(api|auth|invite)(\/|$)/.test(path)) return nextHandler(req, res);
  if (
    req.headers["sec-fetch-site"] === "cross-site" &&
    path.startsWith("/api/")
  )
    fail(403, "Cross-site API request refused.");
  if (
    !["GET", "HEAD"].includes(req.method) &&
    req.headers.origin &&
    req.headers.origin !== origin
  )
    fail(403, "Invalid request origin.");
  if (path === "/api/board" && req.method === "GET")
    return board(req, res, url);
  if (/^\/invite\/[^/]+$/.test(path) && req.method === "GET")
    return acceptInvite(req, res, path.split("/")[2]);
  if (
    ["/auth/google", "/auth/google/callback"].includes(path) &&
    req.method === "GET"
  )
    return google(req, res, url);
  if (path === "/auth/logout" && req.method === "POST") {
    await pool.query("DELETE FROM relay_sessions WHERE hash=$1", [
      digest(sid(req) || ""),
    ]);
    cookie(res, "", 0);
    return json(res, { ok: true });
  }
  const user = await session(req);
  if (!user) fail(401, "Open the board to start a session.");
  const reviewRoute = path.match(/^\/api\/projects\/([^/]+)\/graphql$/);
  if (reviewRoute) {
    if (req.method !== "POST") fail(405, "Use POST for GraphQL.");
    const projectId = reviewRoute[1];
    if (!uuid(projectId)) fail(404, "Project unavailable.");
    const { rows } = await pool.query(
      "SELECT p.tasks FROM relay_projects p JOIN relay_members m ON m.project_id=p.id WHERE p.id=$1 AND m.user_id=$2",
      [projectId, user.id],
    );
    if (!rows.length) fail(404, "Project unavailable.");
    return json(res, await reviewQuery(await readBody(req), rows[0].tasks));
  }
  if (path === "/api/projects" && req.method === "POST") {
    const { name } = await readBody(req);
    const id = await transaction((db) =>
      newProject(db, user.id, field(name, 100, true)),
    );
    return json(res, { id }, 201);
  }
  if (path.startsWith("/api/projects/"))
    return mutation(req, res, path.split("/"), user);
  fail(404, "Unknown route.");
}
const server = http.createServer((req, res) =>
  route(req, res).catch((err) => {
    if (!err.status) console.error("Request failed", err.code || err.name);
    if (!res.headersSent)
      json(
        res,
        {
          error: err.status
            ? err.message
            : "Something went wrong. Please try again.",
        },
        err.status || 500,
      );
    else res.end();
  }),
);
const io = new Server(server, {
  allowRequest: (req, cb) =>
    cb(null, !req.headers.origin || req.headers.origin === origin),
});
let pub, sub;
if (process.env.REDIS_URL) {
  pub = createClient({ url: process.env.REDIS_URL });
  sub = pub.duplicate();
  for (const client of [pub, sub])
    client.on("error", (err) =>
      console.error("Redis connection error", err.code),
    );
  await Promise.all([pub.connect(), sub.connect()]);
  io.adapter(createAdapter(pub, sub));
}
io.use(async (socket, nextSocket) => {
  try {
    if (!(await session(socket.request))) throw Error();
    nextSocket();
  } catch {
    nextSocket(new Error("Open the board to start a session."));
  }
});
io.on("connection", (socket) => {
  socket.on("join", async (id, ack) => {
    try {
      const user = await session(socket.request);
      if (
        !user ||
        !uuid(id) ||
        !(
          await pool.query(
            "SELECT 1 FROM relay_members WHERE project_id=$1 AND user_id=$2",
            [id, user.id],
          )
        ).rowCount
      )
        throw Error();
      for (const room of socket.rooms)
        if (room !== socket.id) await socket.leave(room);
      await socket.join(id);
      if (typeof ack === "function") ack({ ok: true });
    } catch {
      if (typeof ack === "function") ack({ ok: false });
    }
  });
});
server.listen(port, "0.0.0.0", () =>
  console.log("Relay listening on port", port),
);
let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  await new Promise((resolve) => io.close(resolve));
  await Promise.allSettled([pool.end(), pub?.quit(), sub?.quit(), app.close()]);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
