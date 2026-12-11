const fields = [
  "title",
  "description",
  "status",
  "priority",
  "category",
  "assignee",
  "dueDate",
] as const;

export function taskValues(
  form: FormData,
  initial?: Partial<Record<(typeof fields)[number], string | null>>,
) {
  const patch: Record<string, string> = {};
  for (const field of fields) {
    if (!form.has(field)) continue;
    const value = String(form.get(field) ?? "").trim();
    if (!initial || value !== (initial[field] ?? "")) patch[field] = value;
  }
  return patch;
}
