import assert from "node:assert/strict";
import { io } from "socket.io-client";

const origin = process.env.APP_ORIGIN || "http://localhost:3000";
const replica = process.env.REPLICA_ORIGIN || "http://localhost:3001";

function session() {
  let cookie = "";
  return {
    get cookie() {
      return cookie;
    },
    async request(base, path, method = "GET", body) {
      const response = await fetch(new URL(path, base), {
        method,
        headers: {
          Cookie: cookie,
          Origin: origin,
          "Content-Type": "application/json",
        },
        redirect: "manual",
        signal: AbortSignal.timeout(10000),
        ...(body && { body: JSON.stringify(body) }),
      });
      const updated = response.headers.get("set-cookie");
      if (updated) cookie = updated.split(";")[0];
      return response;
    },
  };
}

async function read(responsePromise) {
  const response = await responsePromise;
  const value = await response.json();
  assert.ok(response.ok, JSON.stringify(value));
  return value;
}

function onceWithin(socket, event) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("Timed out waiting for " + event));
    }, 7000);
    const success = (data) => {
      cleanup();
      resolve(data);
    };
    const failure = (error) => {
      cleanup();
      reject(error);
    };
    function cleanup() {
      clearTimeout(timer);
      socket.off(event, success);
      socket.off("connect_error", failure);
    }
    socket.once(event, success);
    socket.once("connect_error", failure);
  });
}

const owner = session();
const client = session();
const stranger = session();
const { project } = await read(owner.request(origin, "/api/board"));
const projectPath = "/api/projects/" + project.id;
const boardPath = "/api/board?project=" + project.id;
await read(stranger.request(replica, "/api/board"));
assert.equal((await stranger.request(replica, boardPath)).status, 404);
assert.equal(
  (
    await stranger.request(origin, projectPath + "/tasks", "POST", {
      title: "Unauthorized",
    })
  ).status,
  404,
);
const { url } = await read(
  owner.request(origin, projectPath + "/invites", "POST", { role: "client" }),
);
assert.equal(
  (await client.request(replica, new URL(url).pathname)).status,
  303,
);
assert.equal(
  (await stranger.request(replica, new URL(url).pathname)).status,
  410,
);
assert.equal(
  (await read(client.request(replica, boardPath))).project.role,
  "client",
);
const socket = io(replica, {
  autoConnect: false,
  reconnection: false,
  transports: ["websocket"],
  extraHeaders: { Cookie: client.cookie, Origin: origin },
});
try {
  const connected = onceWithin(socket, "connect");
  socket.connect();
  await connected;
  assert.deepEqual(await socket.timeout(5000).emitWithAck("join", project.id), {
    ok: true,
  });
  const changed = onceWithin(socket, "changed");
  const [update, task] = await Promise.all([
    changed,
    read(
      owner.request(origin, projectPath + "/tasks", "POST", {
        title: "Smoke test review",
        status: "review",
      }),
    ),
  ]);
  assert.equal(update, project.id);
  const taskPath = projectPath + "/tasks/" + task.id;
  assert.equal(
    (await client.request(replica, taskPath, "PATCH", { title: "Forbidden" }))
      .status,
    403,
  );
  await read(
    client.request(replica, taskPath + "/comments", "POST", {
      body: "Ready to ship",
    }),
  );
  const reviewsPath = projectPath + "/graphql";
  const requestBody = {
    query: "{ reviewTasks { id title assignee comments { author body } } }",
  };
  const reviews = await read(
    client.request(replica, reviewsPath, "POST", requestBody),
  );
  assert.equal(
    reviews.data.reviewTasks.find((item) => item.id === task.id).comments.at(-1)
      .body,
    "Ready to ship",
  );
  assert.equal(
    (await stranger.request(origin, reviewsPath, "POST", requestBody)).status,
    404,
  );
  await read(client.request(replica, taskPath, "PATCH", { status: "done" }));
  const final = (await read(owner.request(origin, boardPath))).tasks.find(
    (item) => item.id === task.id,
  );
  assert.equal(final.status, "done");
  assert.equal(final.comments.at(-1).body, "Ready to ship");
  await read(owner.request(origin, taskPath, "DELETE"));
  console.log(
    "Passed project isolation, single-use invitation, client permissions, persisted feedback and cross-instance WebSocket delivery.",
  );
} finally {
  socket.disconnect();
}
