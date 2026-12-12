import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { api } from "./api.mjs";
const sqlite = new DatabaseSync(":memory:");
sqlite.exec(
  readFileSync(new URL("../drizzle/0000_board.sql", import.meta.url), "utf8"),
);
class Query {
  constructor(sql, args = []) {
    this.st = sqlite.prepare(sql);
    this.args = args;
  }
  bind(...args) {
    this.args = args;
    return this;
  }
  first() {
    return this.st.get(...this.args);
  }
  all() {
    return { results: this.st.all(...this.args) };
  }
  run() {
    return { meta: this.st.run(...this.args) };
  }
}
const db = {
  prepare: (s) => new Query(s),
  batch: async (q) => {
    sqlite.exec("BEGIN");
    try {
      for (const st of q) st.run();
      sqlite.exec("COMMIT");
    } catch (e) {
      sqlite.exec("ROLLBACK");
      throw e;
    }
  },
};
async function http(path, method = "GET", key = "", body) {
  return api(
    new Request("https://relay.test" + path, {
      method,
      headers: { Cookie: key },
      body: body && JSON.stringify(body),
    }),
    db,
  );
}
const r = await http("/api/board");
assert.equal(r.status, 200);
assert.match(r.headers.get("set-cookie"), /Secure; HttpOnly; SameSite=None; Partitioned;/);
const a = r.headers.get("set-cookie").split(";")[0];
const initial = await r.json();
assert.equal(initial.tasks.length, 6);
const {
    project: { id },
  } = initial,
  base = "/api/projects/" + id;
const pollPath = "/api/board?project=" + id;
const missing = await http(pollPath);
assert.equal(missing.status, 401);
assert.equal(missing.headers.has("set-cookie"), false);
for (let i = 0; i < 3; i++) {
  const refreshed = await (await http(pollPath, "GET", a)).json();
  assert.equal(refreshed.project.id, id);
  assert.equal(refreshed.user.id, initial.user.id);
}
const created = await (
  await http(base + "/tasks", "POST", a, { title: "QA review" })
).json();
const task = base + "/tasks/" + created.id;
assert.equal((await http(task, "PATCH", a, { status: "review" })).status, 200);
const b0 = await http("/api/board");
const b = b0.headers.get("set-cookie").split(";")[0];
assert.equal((await http("/api/board?project=" + id, "GET", b)).status, 403);
const reviewsPath = base + "/graphql";
const query = {
  query:
    "query Queue($person:String){reviewTasks(assignee:$person){id title assignee comments{body}}}",
};
assert.equal((await http(reviewsPath, "POST", b, query)).status, 403);
assert.equal((await http(reviewsPath, "POST", "", query)).status, 401);
const invite = await (
  await http(base + "/invites", "POST", a, { role: "client" })
).json();
const loc = new URL(invite.url).pathname;
assert.equal((await http(loc, "GET", b)).status, 303);
assert.equal((await http(loc, "GET", b)).status, 404);
assert.equal((await http(task, "PATCH", b, { title: "test" })).status, 403);
assert.equal(
  (await http(task + "/comments", "POST", b, { body: "Looks good!" })).status,
  201,
);
const reviewResult = await (await http(reviewsPath, "POST", b, query)).json();
const reviewed = reviewResult.data.reviewTasks.find((t) => t.id === created.id);
assert.equal(reviewed.comments[0].body, "Looks good!");
assert.deepEqual(Object.keys(reviewed).sort(), [
  "assignee",
  "comments",
  "id",
  "title",
]);
const filtered = await (
  await http(reviewsPath, "POST", b, {
    ...query,
    variables: { person: "Unavailable reviewer" },
  })
).json();
assert.deepEqual(filtered.data.reviewTasks, []);
assert.equal((await http(task, "PATCH", b, { status: "done" })).status, 200);
const completed = await (await http(reviewsPath, "POST", a, query)).json();
assert.ok(!completed.data.reviewTasks.some((t) => t.id === created.id));
const after = await (await http("/api/board?project=" + id, "GET", a)).json();
const result = after.tasks.find((x) => x.id === created.id);
assert.equal(result.status, "done");
assert.equal(result.comments[0].body, "Looks good!");
assert.equal((await http(task, "DELETE", b)).status, 403);
assert.equal((await http(task, "DELETE", a)).status, 200);
console.log(
  "Hosted workspace, persistence, cross-user access, feedback, approval, invite replay, and deletion passed.",
);
