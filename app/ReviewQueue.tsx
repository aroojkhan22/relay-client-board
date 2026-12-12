import { useEffect, useState } from "react";

type Review = {
  id: string;
  title: string;
  assignee: string | null;
  comments: { id: string; author: string; body: string }[];
};
const query = `query ReviewQueue {
  reviewTasks { id title assignee comments { id author body } }
}`;

export function ReviewQueue({
  projectId,
  revision,
  openTask,
}: {
  projectId: string;
  revision: string;
  openTask: (id: string) => void;
}) {
  const [tasks, setTasks] = useState<Review[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        const res = await fetch(
          "/api/projects/" + encodeURIComponent(projectId) + "/graphql",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ query }),
            cache: "no-store",
            signal: controller.signal,
          },
        );
        const result = await res.json();
        if (!res.ok || result.errors)
          throw Error(
            result.error ||
              result.errors?.[0]?.message ||
              "Unable to load reviews.",
          );
        setTasks(result.data.reviewTasks);
        setError("");
      } catch (e) {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : "Unable to load reviews.");
      }
    }
    void refresh();
    return () => controller.abort();
  }, [projectId, revision, attempt]);
  if (error)
    return (
      <div className="error" role="alert">
        {error}{" "}
        <button className="outline" onClick={() => setAttempt((x) => x + 1)}>
          Retry
        </button>
      </div>
    );
  if (!tasks) return <p role="status">Loading reviews…</p>;
  if (!tasks.length)
    return (
      <div className="empty">
        All caught up. Tasks moved to In review will appear here.
      </div>
    );
  return (
    <div className="reviewGrid">
      {tasks.map((t) => (
        <article className="reviewCard" key={t.id}>
          <small>In review</small>
          <h3>
            <button onClick={() => openTask(t.id)}>{t.title}</button>
          </h3>
          <p>Assigned to {t.assignee || "no one yet"}</p>
          {t.comments.length ? (
            <ul>
              {t.comments.map((c) => (
                <li key={c.id}>
                  <strong>{c.author}</strong>
                  <p>{c.body}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p>No feedback yet.</p>
          )}
        </article>
      ))}
    </div>
  );
}
