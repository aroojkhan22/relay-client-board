import { randomUUID } from "node:crypto";

const examples = [
  [
    "Define the brand voice",
    "Capture the tone of Orbit Studio in a short writing guide with three examples.",
    "todo",
    "medium",
    "Strategy",
    "Arooj Khan",
  ],
  [
    "Design the social launch kit",
    "Create a reusable launch template for the studio's social channels.",
    "todo",
    "low",
    "Design",
    "Maya Chen",
  ],
  [
    "Build the landing page",
    "Translate the approved layout into a responsive landing page.",
    "progress",
    "high",
    "Development",
    "Arooj Khan",
  ],
  [
    "Explore brand identity",
    "Refine the primary wordmark and supporting color palette.",
    "progress",
    "medium",
    "Branding",
    "Maya Chen",
  ],
  [
    "Review homepage wireframes",
    "Check the navigation, hero copy and mobile journey before visual design starts.",
    "review",
    "high",
    "Design",
    "Noah Ellis",
  ],
  [
    "Approve the creative brief",
    "Confirm audience, deliverables and launch goals.",
    "done",
    "medium",
    "Strategy",
    "Noah Ellis",
  ],
];

export function seedTasks() {
  return examples.map(
    ([title, description, status, priority, category, assignee], i) => {
      const createdAt = new Date().toISOString();
      return {
        id: randomUUID(),
        title,
        description,
        status,
        priority,
        category,
        assignee,
        dueDate: new Date(Date.now() + (i + 1) * 86400000)
          .toISOString()
          .slice(0, 10),
        comments:
          i === 4
            ? [
                {
                  id: randomUUID(),
                  author: "Maya Chen",
                  body: "The mobile layout is ready for feedback.",
                  createdAt,
                },
              ]
            : [],
        createdAt,
      };
    },
  );
}
