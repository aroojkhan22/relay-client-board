"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Icon } from "./icons";
import { ReviewQueue } from "./ReviewQueue";
import { taskValues } from "./task-values";

type Status = "todo" | "progress" | "review" | "done";
type Priority = "low" | "medium" | "high";
type Role = "owner" | "editor" | "client";
type Project = { id: string; name: string; role: Role };
type Comment = { id: string; author: string; body: string; createdAt: string };
type Task = {
  id: string;
  title: string;
  description: string;
  status: Status;
  priority: Priority;
  category: string;
  assignee: string;
  dueDate: string | null;
  comments: Comment[];
};
type Snapshot = {
  project: Project;
  projects: Project[];
  user: { id: string; name: string; email: string };
  tasks: Task[];
  googleEnabled: boolean;
  transport?: string;
};
type Modal =
  | { kind: "task"; id: string }
  | { kind: "new"; status: Status }
  | { kind: "share" }
  | { kind: "project" }
  | { kind: "account" }
  | null;
const columns: { id: Status; label: string }[] = [
  { id: "todo", label: "To do" },
  { id: "progress", label: "In progress" },
  { id: "review", label: "In review" },
  { id: "done", label: "Done" },
];
const priorities: Priority[] = ["low", "medium", "high"];
function initials(name: string) {
  return (name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();
}
function tone(value: string) {
  let n = 0;
  for (const c of value || "") n += c.charCodeAt(0);
  return n % 6;
}
function dateText(value: string | null) {
  if (!value) return "";
  const parts = value.slice(0, 10).split("-").map(Number);
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return Number.isNaN(+d)
    ? ""
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
function Avatar({ name }: { name: string }) {
  return (
    <span title={name || "Unassigned"} className={"avatar tint" + tone(name)}>
      {initials(name)}
    </span>
  );
}
function PriorityLabel({ value }: { value: Priority }) {
  return (
    <span className={"priority " + value}>
      <span className="bars" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {value}
    </span>
  );
}
function Category({ value }: { value: string }) {
  return <span className={"tag tint" + tone(value)}>{value || "General"}</span>;
}
function Dialog({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => {
      d?.close();
    };
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialogInside">
        <div className="dialogHead">
          <h2>{title}</h2>
          <button
            type="button"
            className="iconBtn"
            aria-label="Close dialog"
            onClick={close}
          >
            <Icon n="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
async function request(path: string, method = "GET", body?: unknown) {
  const response = await fetch(path, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    ...(body === undefined
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  const value = await response.json().catch(() => ({}));
  if (!response.ok)
    throw Error(
      typeof value.error === "string"
        ? value.error
        : "Request failed. Please try again.",
    );
  return value;
}
function failText(e: unknown) {
  return e instanceof Error
    ? e.message
    : "Something went wrong. Please try again.";
}
function TaskForm({
  task,
  status,
  save,
  remove,
  comment,
  role,
  busy,
}: {
  task?: Task;
  status: Status;
  save: (data: Record<string, unknown>) => Promise<boolean>;
  remove: () => void;
  comment: (body: string) => Promise<boolean>;
  role: Role;
  busy: boolean;
}) {
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState(false);
  const client = role === "client";
  const initial = useRef(task);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await save(taskValues(new FormData(e.currentTarget), initial.current));
  }
  return (
    <>
      <form onSubmit={submit} className="formFields">
        <fieldset disabled={client || busy}>
          <label>
            Task title
            <input
              name="title"
              required
              maxLength={160}
              defaultValue={task?.title}
              placeholder="What needs to be done?"
              autoFocus={!client}
            />
          </label>
          <label>
            Description
            <textarea
              name="description"
              rows={3}
              maxLength={4000}
              defaultValue={task?.description}
              placeholder="Add a brief or acceptance criteria…"
            />
          </label>
          <div className="fieldGrid">
            <label>
              Status
              <select name="status" defaultValue={task?.status || status}>
                {columns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Priority
              <select name="priority" defaultValue={task?.priority || "medium"}>
                {priorities.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Category
              <input
                name="category"
                maxLength={50}
                defaultValue={task?.category || "Design"}
              />
            </label>
            <label>
              Assignee
              <input
                name="assignee"
                maxLength={80}
                defaultValue={task?.assignee}
                placeholder="Name"
              />
            </label>
            <label>
              Due date
              <input
                name="dueDate"
                type="date"
                defaultValue={task?.dueDate?.slice(0, 10)}
              />
            </label>
          </div>
        </fieldset>
        {!client && (
          <div className="formActions">
            {task && (
              <button
                className="dangerBtn"
                type="button"
                disabled={busy}
                onClick={() => setConfirm(!confirm)}
              >
                <Icon n="trash" size={15} />
                Delete
              </button>
            )}
            <button className="primary" disabled={busy}>
              {busy ? "Saving…" : task ? "Save changes" : "Create task"}
            </button>
          </div>
        )}
        {confirm && (
          <div className="confirm">
            Delete this task and its comments?{" "}
            <button
              className="dangerBtn"
              type="button"
              disabled={busy}
              onClick={remove}
            >
              Confirm delete
            </button>
          </div>
        )}
      </form>
      {client && task?.status === "review" && (
        <div className="clientActions">
          <button
            className="outline"
            disabled={busy}
            onClick={() => void save({ status: "progress" })}
          >
            Request changes
          </button>
          <button
            className="primary"
            disabled={busy}
            onClick={() => void save({ status: "done" })}
          >
            <Icon n="check" />
            Approve
          </button>
        </div>
      )}
      {task && (
        <section className="comments">
          <h3>
            Comments <span>{task.comments.length}</span>
          </h3>
          {task.comments.map((c) => (
            <article className="commentRow" key={c.id}>
              <Avatar name={c.author} />
              <div>
                <strong>{c.author}</strong>
                <small>{new Date(c.createdAt).toLocaleString()}</small>
                <p>{c.body}</p>
              </div>
            </article>
          ))}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (message.trim() && (await comment(message.trim())))
                setMessage("");
            }}
          >
            <label className="sr" htmlFor="feedback">
              Your comment
            </label>
            <textarea
              id="feedback"
              placeholder="Leave feedback for the team…"
              value={message}
              maxLength={2000}
              onChange={(e) => setMessage(e.target.value)}
              rows={2}
            />
            <button className="outline" disabled={busy || !message.trim()}>
              Post comment
            </button>
          </form>
        </section>
      )}
    </>
  );
}
export default function Board() {
  const [data, setData] = useState<Snapshot | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [online, setOnline] = useState(false);
  const [which, setWhich] = useState("board"),
    [view, setView] = useState("board"),
    [scope, setScope] = useState("all"),
    [q, setQ] = useState(""),
    [priority, setPriority] = useState("all"),
    [filters, setFilters] = useState(false),
    [mobile, setMobile] = useState(false);
  const [modal, setModal] = useState<Modal>(null),
    [role, setRole] = useState<Role>("client"),
    [invite, setInvite] = useState(""),
    [drag, setDrag] = useState(""),
    [over, setOver] = useState(""),
    [projectName, setProjectName] = useState("");
  const [syncError, setSyncError] = useState("");
  const projectRef = useRef(""),
    serial = useRef(0),
    lock = useRef(false);
  const load = useCallback(async (id = projectRef.current) => {
    const n = ++serial.current;
    try {
      const d: Snapshot = await request(
        "/api/board" + (id ? "?project=" + encodeURIComponent(id) : ""),
      );
      if (n === serial.current) {
        projectRef.current = d.project.id;
        setData(d);
        setSyncError("");
        if (d.transport === "polling") setOnline(true);
      }
      return true;
    } catch (e) {
      if (n === serial.current) {
        setSyncError(failText(e));
        setOnline(false);
      }
      return false;
    }
  }, []);
  useEffect(() => {
    projectRef.current =
      new URLSearchParams(location.search).get("project") || "";
    void load();
  }, [load]);
  const projectId = data?.project.id,
    transport = data?.transport;
  useEffect(() => {
    if (!projectId) return;
    let alive = true;
    let cleanup = () => {};
    if (transport === "polling") {
      const t = setInterval(() => void load(), 4000);
      return () => clearInterval(t);
    }
    void import("socket.io-client")
      .then(({ io }) => {
        if (!alive) return;
        const s = io({ transports: ["websocket"] });
        s.on("connect", () => {
          s.emit("join", projectId, (result: { ok: boolean }) => {
            setOnline(result.ok);
            void load();
          });
        });
        s.on("disconnect", () => setOnline(false));
        s.on("changed", (id: string) => {
          if (id === projectId) void load();
        });
        cleanup = () => {
          s.disconnect();
        };
      })
      .catch(() => setOnline(false));
    const fallback = setInterval(() => void load(), 15000);
    return () => {
      alive = false;
      cleanup();
      clearInterval(fallback);
    };
  }, [projectId, transport, load]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3400);
    return () => clearTimeout(timer);
  }, [notice]);
  function open(m: Modal) {
    setModal(m);
    setError("");
    setInvite("");
    setRole("client");
    setMobile(false);
    setProjectName("");
  }
  async function chooseProject(id: string) {
    setError("");
    if (await load(id)) {
      const url = new URL(location.href);
      url.searchParams.set("project", id);
      history.replaceState(null, "", url);
      setQ("");
      setPriority("all");
      setScope("all");
      setWhich("board");
      setModal(null);
      setMobile(false);
    }
  }
  async function run(action: () => Promise<unknown>, after?: () => void) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
      await load();
      after?.();
      return true;
    } catch (e) {
      setError(failText(e));
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (!data)
    return (
      <main className="loading">
        <Brand />
        <h1>{syncError ? "Workspace unavailable" : "Opening your workspace…"}</h1>
        {syncError && (
          <>
            <p role="alert">{syncError}</p>
            <button className="primary" onClick={() => void load()}>
              Try again
            </button>
            <a href="/" target="_blank" rel="noopener">Open Relay in a new tab</a>
          </>
        )}
      </main>
    );
  const { project, tasks, user } = data,
    client = project.role === "client",
    base = "/api/projects/" + encodeURIComponent(project.id),
    taskRoot = base + "/tasks";
  const filtered = tasks.filter(
    (t) =>
      (priority === "all" || priority === t.priority) &&
      (!q ||
        [t.title, t.description, t.category, t.assignee]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase())) &&
      (scope !== "mine" ||
        t.assignee?.toLowerCase() === user.name.toLowerCase()),
  );
  const selected =
    modal?.kind === "task" ? tasks.find((t) => t.id === modal.id) : undefined;
  const notes = tasks
    .flatMap((t) => t.comments.map((c) => ({ ...c, task: t })))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  function move(id: string, status: Status) {
    setDrag("");
    setOver("");
    if (!client && tasks.find((t) => t.id === id)?.status !== status)
      void run(
        () => request(taskRoot + "/" + id, "PATCH", { status }),
        () => setNotice("Task moved"),
      );
  }
  function card(task: Task) {
    return (
      <button
        className="task"
        key={task.id}
        draggable={!client && !busy}
        onDragStart={(e) => {
          setDrag(task.id);
          e.dataTransfer.setData("text/plain", task.id);
          e.dataTransfer.effectAllowed = "move";
        }}
        onDragEnd={() => {
          setDrag("");
          setOver("");
        }}
        onClick={() => open({ kind: "task", id: task.id })}
      >
        <span className="cardTop">
          <Category value={task.category} />
          <span className="openTask" aria-hidden="true">
            ···
          </span>
        </span>
        <strong>{task.title}</strong>
        {task.description && (
          <span className="cardDesc">{task.description}</span>
        )}
        <span className="cardFoot">
          <PriorityLabel value={task.priority} />
          <span className="cardMeta">
            {task.comments.length > 0 && (
              <span>
                <Icon n="comment" size={13} />
                {task.comments.length}
              </span>
            )}
            {task.dueDate && (
              <span>
                <Icon n="calendar" size={13} />
                {dateText(task.dueDate)}
              </span>
            )}
            <Avatar name={task.assignee} />
          </span>
        </span>
      </button>
    );
  }
  return (
    <div className="shell">
      {mobile && (
        <button
          className="scrim"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={mobile ? "side open" : "side"}>
        <Brand />
        <div className="workspace">
          <span className="wsLogo">O</span>
          <div>
            <strong>Orbit Studio</strong>
            <small>Client workspace</small>
          </div>
        </div>
        <p className="sideLabel">Workspace</p>
        <nav>
          {(
            [
              { key: "board", icon: "board", title: "Project board" },
              { key: "mine", icon: "user", title: "My tasks" },
              { key: "reviews", icon: "check", title: "Review queue" },
              { key: "feedback", icon: "comment", title: "Feedback" },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              className={
                (
                  which !== "board"
                    ? item.key === which
                    : scope === "mine"
                      ? item.key === "mine"
                      : item.key === "board"
                )
                  ? "nav active"
                  : "nav"
              }
              onClick={() => {
                setWhich(item.key === "mine" ? "board" : item.key);
                setScope(item.key === "mine" ? "mine" : "all");
                setMobile(false);
              }}
            >
              <Icon n={item.icon} />
              {item.title}
              {item.key === "feedback" && notes.length > 0 && (
                <small>{notes.length}</small>
              )}
            </button>
          ))}
        </nav>
        <div className="sideLabel projectLabel">
          Projects
          <button
            className="iconBtn"
            aria-label="Create project"
            onClick={() => open({ kind: "project" })}
          >
            <Icon n="plus" size={15} />
          </button>
        </div>
        <nav className="projectNav">
          {data.projects.map((p) => (
            <button
              className={
                "nav projectLink " + (p.id === project.id ? "current" : "")
              }
              key={p.id}
              onClick={() => void chooseProject(p.id)}
            >
              <i className={"tint" + tone(p.name)} />
              {p.name}
            </button>
          ))}
        </nav>
        <div className="sideBottom">
          <span className="sync">
            <i className={online ? "connected" : ""} />
            {online ? "Workspace connected" : "Connecting…"}
          </span>
          <button className="account" onClick={() => open({ kind: "account" })}>
            <Avatar name={user.name} />
            <span>
              <strong>{user.name}</strong>
              <small>{project.role}</small>
            </span>
            <Icon n="chevron" size={16} />
          </button>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="crumb">
            <button
              className="iconBtn mobileMenu"
              aria-label="Open navigation"
              onClick={() => setMobile(true)}
            >
              <Icon n="menu" />
            </button>
            <Icon n="stack" size={17} />
            <span>Workspace</span>
            <b>/</b>
            <strong>{project.name}</strong>
          </div>
          <button
            className="profileBtn"
            aria-label="Open account"
            onClick={() => open({ kind: "account" })}
          >
            <Avatar name={user.name} />
          </button>
        </header>
        <div className="content">
          <section className="hero">
            <div className="heroArt" aria-hidden="true">
              <div className="orbitArt" />
              <div className="orbitCore" />
              <i className="star s1">✦</i>
              <i className="star s2">✧</i>
              <i className="star s3">✦</i>
            </div>
            <div className="heroText">
              <div className="projectEyebrow">
                <i /> Client project
              </div>
              <h1>{project.name}</h1>
              <div className="heroMeta">
                <span>
                  <Icon n="folder" size={15} />
                  Project workspace
                </span>
                <i />
                <span>
                  <Icon n="check" size={16} />
                  {tasks.filter((t) => t.status === "done").length} of{" "}
                  {tasks.length} complete
                </span>
              </div>
            </div>
          </section>
          <section className="boardHead">
            <div className="boardTitle">
              <h2>
                {which === "reviews"
                  ? "Review queue"
                  : which === "feedback"
                    ? "Project feedback"
                    : scope === "mine"
                      ? "My tasks"
                      : "Task board"}
              </h2>
              <span>
                {which === "reviews"
                  ? tasks.filter((t) => t.status === "review").length
                  : which === "feedback"
                    ? notes.length
                    : scope === "mine"
                      ? tasks.filter((t) => t.assignee === user.name).length
                      : tasks.length}
              </span>
            </div>
            <div className="actions">
              {project.role === "owner" && (
                <button
                  className="outline"
                  onClick={() => open({ kind: "share" })}
                >
                  <Icon n="share" size={16} />
                  Share
                </button>
              )}
              {!client && (
                <button
                  className="primary"
                  onClick={() => open({ kind: "new", status: "todo" })}
                >
                  <Icon n="plus" size={17} />
                  New task
                </button>
              )}
            </div>
          </section>
          {syncError && (
            <div className="error" role="alert">
              {syncError}{" "}
              <a href="/" target="_blank" rel="noopener">Open Relay in a new tab</a>
            </div>
          )}
          {error && !modal && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          {which === "reviews" ? (
            <ReviewQueue
              key={project.id}
              projectId={project.id}
              revision={JSON.stringify(
                tasks.filter((t) => t.status === "review"),
              )}
              openTask={(id) => open({ kind: "task", id })}
            />
          ) : which === "feedback" ? (
            <div className="feedbackList">
              {notes.length ? (
                notes.map((c) => (
                  <button
                    key={c.id}
                    className="feedbackItem"
                    onClick={() => open({ kind: "task", id: c.task.id })}
                  >
                    <Avatar name={c.author} />
                    <span>
                      <strong>{c.author}</strong>
                      <small>{c.task.title}</small>
                      <p>{c.body}</p>
                    </span>
                    <Icon n="right" size={16} />
                  </button>
                ))
              ) : (
                <div className="empty">
                  Feedback will appear here when someone comments on a task.
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="toolbar">
                <div className="viewSwitch" aria-label="Task view">
                  {(["board", "list"] as const).map((v) => (
                    <button
                      className={view === v ? "selected" : ""}
                      key={v}
                      aria-pressed={view === v}
                      onClick={() => setView(v)}
                    >
                      <Icon n={v} size={16} />
                      {v === "board" ? "Board" : "List"}
                    </button>
                  ))}
                </div>
                <div className="searchFilter">
                  <label className="search">
                    <Icon n="search" size={16} />
                    <input
                      aria-label="Search tasks"
                      placeholder="Search tasks…"
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                    />
                  </label>
                  <button
                    className={
                      "filterBtn " + (priority !== "all" ? "applied" : "")
                    }
                    aria-expanded={filters}
                    onClick={() => setFilters(!filters)}
                  >
                    <Icon n="filter" size={16} />
                    Filter{priority !== "all" && " •"}
                  </button>
                </div>
              </div>
              {filters && (
                <div className="filterPanel">
                  <label>
                    Priority{" "}
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value)}
                    >
                      <option value="all">All priorities</option>
                      {priorities.map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                  <button
                    className="textBtn"
                    onClick={() => {
                      setPriority("all");
                      setQ("");
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              )}
              {view === "board" ? (
                <div className="columns">
                  {columns.map((c) => (
                    <section
                      key={c.id}
                      className={
                        "column " + c.id + (over === c.id ? " over" : "")
                      }
                      onDragOver={(e) => {
                        if (drag && !client) {
                          e.preventDefault();
                          setOver(c.id);
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (drag) move(drag, c.id);
                      }}
                    >
                      <div className="columnHead">
                        <i className="statusIcon" />
                        <h3>{c.label}</h3>
                        <span className="count">
                          {filtered.filter((t) => t.status === c.id).length}
                        </span>
                        {!client && (
                          <button
                            className="iconBtn"
                            aria-label={"Add task to " + c.label}
                            onClick={() => open({ kind: "new", status: c.id })}
                          >
                            <Icon n="plus" size={16} />
                          </button>
                        )}
                      </div>
                      <div className="cards">
                        {filtered.filter((t) => t.status === c.id).map(card)}
                        {!filtered.some((t) => t.status === c.id) && (
                          <div className="emptyCol">
                            {q || scope === "mine" || priority !== "all"
                              ? "No matching tasks"
                              : "No tasks yet"}
                          </div>
                        )}
                      </div>
                      {!client && (
                        <button
                          className="addCard"
                          onClick={() => open({ kind: "new", status: c.id })}
                        >
                          <Icon n="plus" size={14} />
                          Add task
                        </button>
                      )}
                    </section>
                  ))}
                </div>
              ) : (
                <div className="listTable">
                  {filtered.length ? (
                    filtered.map((t) => (
                      <button
                        className="listRow"
                        key={t.id}
                        onClick={() => open({ kind: "task", id: t.id })}
                      >
                        <span className={"listStatus " + t.status}>
                          {columns.find((c) => c.id === t.status)?.label}
                        </span>
                        <strong>{t.title}</strong>
                        <PriorityLabel value={t.priority} />
                        <Avatar name={t.assignee} />
                      </button>
                    ))
                  ) : (
                    <div className="empty">No tasks match this view.</div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </main>
      {notice && (
        <div className="toast" role="status">
          <Icon n="check" size={16} />
          {notice}
        </div>
      )}
      {modal && (
        <Dialog
          title={
            modal.kind === "new"
              ? "Create task"
              : modal.kind === "task"
                ? "Task details"
                : modal.kind === "share"
                  ? "Share project"
                  : modal.kind === "account"
                    ? "Your account"
                    : "Create project"
          }
          close={() => {
            if (!busy) setModal(null);
          }}
        >
          {error && (
            <div role="alert" className="error">
              {error}
            </div>
          )}
          {(modal.kind === "new" || modal.kind === "task") &&
            (modal.kind === "task" && !selected ? (
              <p>This task is no longer on the board.</p>
            ) : (
              <TaskForm
                key={selected?.id || "new"}
                task={selected}
                role={project.role}
                status={
                  modal.kind === "new"
                    ? modal.status
                    : selected?.status || "todo"
                }
                busy={busy}
                save={(values) =>
                  run(
                    () =>
                      Object.keys(values).length
                        ? request(
                            selected ? taskRoot + "/" + selected.id : taskRoot,
                            selected ? "PATCH" : "POST",
                            values,
                          )
                        : Promise.resolve(),
                    () => {
                      setModal(null);
                      setNotice(selected ? "Task updated" : "Task created");
                    },
                  )
                }
                remove={() => {
                  if (selected)
                    void run(
                      () => request(taskRoot + "/" + selected.id, "DELETE"),
                      () => {
                        setModal(null);
                        setNotice("Task deleted");
                      },
                    );
                }}
                comment={(body) =>
                  run(
                    () =>
                      request(
                        taskRoot + "/" + selected?.id + "/comments",
                        "POST",
                        { body },
                      ),
                    () => setNotice("Comment posted"),
                  )
                }
              />
            ))}
          {modal.kind === "share" && (
            <div className="formFields">
              <p>Invite someone to {project.name}.</p>
              <label>
                Access level
                <select
                  value={role}
                  onChange={(e) => {
                    setRole(e.target.value as Role);
                    setInvite("");
                  }}
                >
                  <option value="client">Client · review and comment</option>
                  <option value="editor">Editor · manage tasks</option>
                </select>
              </label>
              {invite ? (
                <>
                  <label>
                    Invite link
                    <input
                      readOnly
                      value={invite}
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                  <button
                    className="primary"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(invite);
                        setNotice("Invite link copied");
                      } catch {
                        setError("Select and copy the invite link above.");
                      }
                    }}
                  >
                    <Icon n="copy" size={16} />
                    Copy link
                  </button>
                </>
              ) : (
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const res = await request(base + "/invites", "POST", {
                        role,
                      });
                      setInvite(new URL(res.url, location.origin).href);
                    })
                  }
                >
                  <Icon n="link" size={16} />
                  Create invite link
                </button>
              )}
            </div>
          )}
          {modal.kind === "project" && (
            <form
              className="formFields"
              onSubmit={async (e) => {
                e.preventDefault();
                if (lock.current) return;
                lock.current = true;
                setBusy(true);
                try {
                  const res = await request("/api/projects", "POST", {
                    name: projectName.trim(),
                  });
                  await chooseProject(res.id);
                  setNotice("Project created");
                } catch (e) {
                  setError(failText(e));
                } finally {
                  lock.current = false;
                  setBusy(false);
                }
              }}
            >
              <label>
                Project name
                <input
                  required
                  maxLength={80}
                  autoFocus
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="e.g. Autumn campaign"
                />
              </label>
              <button
                className="primary"
                disabled={busy || !projectName.trim()}
              >
                Create project
              </button>
            </form>
          )}
          {modal.kind === "account" && (
            <div className="formFields">
              <div className="accountDetails">
                <Avatar name={user.name} />
                <div>
                  <strong>{user.name}</strong>
                  <small>{user.email || "Demo workspace member"}</small>
                </div>
              </div>
              <p>
                Your access to this project is <strong>{project.role}</strong>.
              </p>
              {data.googleEnabled && (
                <a className="primary" href="/auth/google">
                  Continue with Google
                </a>
              )}
              {data.googleEnabled && user.email && (
                <button
                  className="outline"
                  onClick={async () => {
                    try {
                      await request("/auth/logout", "POST", {});
                      location.assign("/");
                    } catch (e) {
                      setError(failText(e));
                    }
                  }}
                >
                  Sign out
                </button>
              )}
            </div>
          )}
        </Dialog>
      )}
    </div>
  );
}
function Brand() {
  return (
    <div className="brand">
      <span className="brandMark" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      Relay<span className="brandDot">.</span>
    </div>
  );
}
