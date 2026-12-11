import { randomUUID } from "node:crypto";

export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
const choices = {
  status: ["todo", "progress", "review", "done"],
  priority: ["low", "medium", "high"],
};
const limits = {
  title: 160,
  description: 6000,
  category: 60,
  assignee: 100,
  dueDate: 10,
};
export function field(value, max, required = false) {
  if (
    typeof value !== "string" ||
    value.length > max ||
    (required && !value.trim())
  ) {
    fail(400, "Enter a valid value of up to " + max + " characters.");
  }
  return value.trim();
}
export function changeTask(task, input, role) {
  if (
    role === "client" &&
    !(
      Object.keys(input).length === 1 &&
      task.status === "review" &&
      ["done", "progress"].includes(input.status)
    )
  )
    fail(403, "Client access supports feedback and review decisions.");
  for (const [key, value] of Object.entries(input)) {
    if (Object.hasOwn(choices, key)) {
      if (!choices[key].includes(value)) fail(400, "Invalid " + key + ".");
      task[key] = value;
    } else if (Object.hasOwn(limits, key)) {
      task[key] =
        key === "dueDate" && value === null
          ? ""
          : field(value, limits[key], key === "title");
      if (
        key === "dueDate" &&
        value &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(value) ||
          Number.isNaN(Date.parse(value)) ||
          new Date(value).toISOString().slice(0, 10) !== value)
      )
        fail(400, "Invalid due date.");
    } else fail(400, "Unknown task field.");
  }
  return task;
}
export function createTask(input) {
  field(input.title, 160, true);
  return changeTask(
    {
      id: randomUUID(),
      title: "",
      description: "",
      status: "todo",
      priority: "medium",
      category: "",
      assignee: "",
      dueDate: "",
      comments: [],
      createdAt: new Date().toISOString(),
    },
    input,
    "owner",
  );
}
