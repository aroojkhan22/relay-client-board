import { reviewQuery } from "../review-query.mjs";
import { seedTasks } from "../seed.mjs";
import { createTask, changeTask, fail, field } from "../domain.mjs";

const id = () => crypto.randomUUID();
const token = () => id() + id();
const cookies = (r) =>
  r.headers.get("cookie")?.match(/(?:^|; *)relay_session=([a-f0-9-]+)/)?.[1];
const cookie = (value) =>
  "relay_session=" +
  value +
  "; Path=/; Secure; HttpOnly; SameSite=None; Partitioned; Max-Age=2592000";
function session(db) {
  const key = token(),
    user = id(),
    project = id();
  return {
    key,
    statements: [
      db
        .prepare("INSERT INTO visitors VALUES(?,?,?)")
        .bind(key, user, "Studio Guest"),
      db
        .prepare("INSERT INTO projects VALUES(?,?)")
        .bind(project, "Orbit Studio"),
      db.prepare("INSERT INTO members VALUES(?,?,'owner')").bind(project, user),
      ...seedTasks().map((t) =>
        db
          .prepare("INSERT INTO tasks VALUES(?,?,?)")
          .bind(t.id, project, JSON.stringify(t)),
      ),
    ],
  };
}

export async function api(r, db) {
  const url = new URL(r.url),
    path = url.pathname,
    method = r.method;
  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  const reply = (value, status = 200) =>
    new Response(JSON.stringify(value), { status, headers });
  try {
    if (!["GET", "POST", "PATCH", "DELETE"].includes(method))
      fail(405, "Method unavailable.");
    if (
      method !== "GET" &&
      r.headers.get("origin") &&
      r.headers.get("origin") !== url.origin
    )
      fail(403, "Request origin rejected.");
    let key = cookies(r);
    let user =
      key &&
      (await db
        .prepare("SELECT id,name FROM visitors WHERE token=?")
        .bind(key)
        .first());
    if (!user) {
      // A poll for an existing project must never create a new guest workspace.
      if (path === "/api/board" && url.searchParams.get("project"))
        fail(401, "Your session is unavailable. Open Relay in a new tab to reconnect.");
      if (
        method !== "GET" ||
        !(path === "/api/board" || path.startsWith("/invite/"))
      )
        fail(401, "Reopen the board to start your session.");
      const created = session(db);
      await db.batch(created.statements);
      key = created.key;
      headers.set("Set-Cookie", cookie(key));
      user = await db
        .prepare("SELECT id,name FROM visitors WHERE token=?")
        .bind(key)
        .first();
    }
    if (path === "/auth/logout" && method === "POST") {
      await db
        .prepare("UPDATE visitors SET token=? WHERE id=?")
        .bind(token(), user.id)
        .run();
      headers.set("Set-Cookie", cookie("") + "; Max-Age=0");
      return reply({ ok: true });
    }
    if (path.startsWith("/invite/") && method === "GET") {
      const inv = await db
        .prepare("SELECT * FROM invites WHERE token=? AND expires>?")
        .bind(path.slice(8), Date.now())
        .first();
      if (!inv) fail(404, "This invitation is invalid or has expired.");
      if (
        await db
          .prepare("SELECT role FROM members WHERE project=? AND visitor=?")
          .bind(inv.project, user.id)
          .first()
      ) {
        headers.set("Location", "/?project=" + inv.project);
        return new Response(null, { status: 303, headers });
      }
      // Insert membership and consume the unique link atomically, including competing joins.
      await db.batch([
        db
          .prepare(
            "INSERT OR IGNORE INTO members SELECT project, ?, role FROM invites WHERE token=? AND expires>?",
          )
          .bind(user.id, inv.token, Date.now()),
        db.prepare("DELETE FROM invites WHERE token=?").bind(inv.token),
      ]);
      headers.set("Location", "/?project=" + inv.project);
      return new Response(null, { status: 303, headers });
    }
    const payload = async () => {
      const raw = await r.text();
      if (raw.length > 12000) fail(413, "Entry is too long.");
      let obj;
      try {
        obj = JSON.parse(raw);
      } catch {
        fail(400, "Invalid JSON.");
      }
      if (!obj || Array.isArray(obj) || typeof obj !== "object")
        fail(400, "Object expected.");
      return obj;
    };
    if (path === "/api/projects" && method === "POST") {
      const name = field((await payload()).name, 100, true),
        project = { id: id(), name, role: "owner" };
      await db.batch([
        db.prepare("INSERT INTO projects VALUES(?,?)").bind(project.id, name),
        db
          .prepare("INSERT INTO members VALUES(?,?,'owner')")
          .bind(project.id, user.id),
      ]);
      return reply({ id: project.id }, 201);
    }
    const projects = (
      await db
        .prepare(
          "SELECT p.id,p.name,m.role FROM projects p JOIN members m ON m.project=p.id WHERE m.visitor=? ORDER BY p.rowid",
        )
        .bind(user.id)
        .all()
    ).results;
    const parts = path.split("/"),
      board = path === "/api/board";
    const pid = board
      ? url.searchParams.get("project") || projects[0]?.id
      : parts[3];
    const project = projects.find((p) => p.id === pid);
    if (!project) fail(403, "You do not have access to this project.");
    const reviews = path === "/api/projects/" + pid + "/graphql";
    if (reviews && method !== "POST") fail(405, "Use POST for GraphQL.");
    if ((board && method === "GET") || reviews) {
      const tasks = (
        await db
          .prepare("SELECT data FROM tasks WHERE project=? ORDER BY rowid")
          .bind(pid)
          .all()
      ).results.map((row) => JSON.parse(row.data));
      if (reviews) return reply(await reviewQuery(await payload(), tasks));
      return reply({
        user: { ...user, email: null },
        projects,
        project,
        tasks,
        googleEnabled: false,
        transport: "polling",
      });
    }
    if (parts[1] !== "api" || parts[2] !== "projects")
      fail(404, "Unknown route.");
    if (parts[4] === "invites" && method === "POST") {
      if (project.role !== "owner")
        fail(403, "Only the owner can invite members.");
      const { role } = await payload();
      if (!["editor", "client"].includes(role)) fail(400, "Unknown role.");
      const t = token();
      await db
        .prepare("INSERT INTO invites VALUES(?,?,?,?)")
        .bind(t, pid, role, Date.now() + 7 * 86400000)
        .run();
      return reply({ url: url.origin + "/invite/" + t });
    }
    if (parts[4] !== "tasks") fail(404, "Unknown route.");
    if (!parts[5] && method === "POST") {
      if (project.role === "client") fail(403, "Editor access required.");
      const task = createTask(await payload());
      await db
        .prepare("INSERT INTO tasks VALUES(?,?,?)")
        .bind(task.id, pid, JSON.stringify(task))
        .run();
      return reply({ id: task.id }, 201);
    }
    const tid = parts[5] || "";
    const row = await db
      .prepare("SELECT data FROM tasks WHERE id=? AND project=?")
      .bind(tid, pid)
      .first();
    if (!row) fail(404, "Task no longer exists.");
    if (method === "DELETE" && !parts[6]) {
      if (project.role === "client") fail(403, "Editor access required.");
      await db
        .prepare("DELETE FROM tasks WHERE id=? AND project=?")
        .bind(tid, pid)
        .run();
      return reply({ ok: true });
    }
    const task = JSON.parse(row.data);
    if (method === "PATCH" && !parts[6])
      changeTask(task, await payload(), project.role);
    else if (method === "POST" && parts[6] === "comments") {
      const body = field((await payload()).body, 4000, true);
      const comment = {
        id: id(),
        author: user.name,
        body,
        createdAt: new Date().toISOString(),
      };
      await db
        .prepare(
          "UPDATE tasks SET data=json_insert(data,'$.comments[#]',json(?)) WHERE id=? AND project=?",
        )
        .bind(JSON.stringify(comment), tid, pid)
        .run();
      return reply({ comment }, 201);
    } else fail(405, "Method unavailable.");
    const result = await db
      .prepare("UPDATE tasks SET data=? WHERE id=? AND project=? AND data=?")
      .bind(JSON.stringify(task), tid, pid, row.data)
      .run();
    if (!result.meta.changes)
      fail(409, "This task changed. Reopen it and try again.");
    return reply({ id: task.id });
  } catch (e) {
    if (!e.status) console.error(e);
    return reply(
      {
        error: e.status
          ? e.message
          : "The board could not process this request.",
      },
      e.status || 500,
    );
  }
}
