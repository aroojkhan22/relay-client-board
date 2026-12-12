import { buildSchema, graphql } from "graphql";

const schema = buildSchema(`
  type Comment { id: ID!, author: String!, body: String!, createdAt: String! }
  type ReviewTask { id: ID!, title: String!, assignee: String, comments: [Comment!]! }
  type Query { reviewTasks(assignee: String): [ReviewTask!]! }
`);

// Both storage adapters authorize this project before providing its tasks.
export function reviewQuery(input, tasks) {
  if (typeof input.query !== "string" || input.query.length > 4000) {
    return {
      errors: [{ message: "Provide a query of up to 4000 characters." }],
    };
  }
  return graphql({
    schema,
    source: input.query,
    variableValues: input.variables,
    operationName: input.operationName,
    rootValue: {
      reviewTasks: ({ assignee }) =>
        tasks.filter(
          (task) =>
            task.status === "review" &&
            (assignee == null || task.assignee === assignee),
        ),
    },
  });
}
