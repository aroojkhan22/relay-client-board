<div align="center">

# Relay.

[![Live Demo](https://img.shields.io/badge/%E2%96%B6%20Live%20Demo-9468D5?style=for-the-badge)](https://relay-client-board.vercel.app/)

### Where creative teams and clients stay connected.

![Next.js](https://img.shields.io/badge/Next.js-191724?style=flat-square&logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-191724?style=flat-square&logo=typescript)
![Socket.IO](https://img.shields.io/badge/Socket.IO-191724?style=flat-square&logo=socketdotio)
![Redis](https://img.shields.io/badge/Redis-191724?style=flat-square&logo=redis)
![GraphQL](https://img.shields.io/badge/GraphQL-191724?style=flat-square&logo=graphql)

</div>

![Relay Project Board](relay.jpg)

> A designer finishes a task.
> A client reviews it.
> The entire team sees the decision.

## The idea behind Relay

Creative projects often involve scattered messages, repeated
status updates and feedback buried inside long conversations.

Relay gives teams and clients a shared project workspace where
tasks, discussions and approvals stay connected.

---

## Follow a task from idea to approval

### 01 — Plan

Create a project, add tasks, assign responsibilities and set
priorities and deadlines.

### 02 — Collaborate

Move cards across the project board while connected users
receive real-time updates.

### 03 — Review

Invite a client into the workspace and move completed work
into the review queue.

### 04 — Decide

Clients can approve submitted work or request changes.
Feedback remains attached to the original task.

### 05 — Deliver

Monitor completed tasks and project progress from the shared
workspace.

## Two perspectives. One project.

| Team workspace | Client workspace |
|---|---|
| Create and organize tasks | Review submitted work |
| Assign responsibilities | Leave contextual feedback |
| Manage priorities | Request revisions |
| Update delivery status | Approve completed work |
| Monitor project progress | Follow project progress |

## Real-time architecture

```mermaid
sequenceDiagram
    participant A as Designer
    participant B as Application Server
    participant C as PostgreSQL
    participant D as Redis
    participant E as Client

    A->>B: Move task into review
    B->>C: Persist task update
    B->>D: Publish workspace event
    D-->>E: Synchronize board
    E->>B: Approve submitted work
    B->>C: Save decision
    B-->>A: Refresh project status
```

## Developer notes

### Keeping the interface synchronized

Relay uses Socket.IO to distribute workspace updates.
Redis supports event distribution across server instances.

PostgreSQL provides persistent project data.

### Access and invitations

Project membership determines what each participant can do.

| Role | Permissions |
|---|---|
| Owner | Manage projects, tasks and invitations |
| Editor | Create, edit, move and delete tasks |
| Client | View, comment, approve and request changes |

### GraphQL review queue

The review queue supports structured queries for tasks awaiting
client decisions.

```graphql
query ReviewQueue($assignee: String) {
  reviewTasks(assignee: $assignee) {
    id
    title
    assignee
    comments {
      author
      body
    }
  }
}
```

## Experience real-time collaboration

Start the application with Docker Desktop running.

```bash
docker compose up --build --wait
```

Open http://localhost:3000

### Try the two-browser test

1. Create a project in your first browser.
2. Add a task named Homepage Redesign.
3. Generate a client invitation.
4. Open the invitation in a private browser window.
5. Move the task into In Review.
6. Submit feedback from the client window.
7. Observe the update in the original workspace.
8. Approve the task and refresh both windows.

The saved decision and conversation should remain available.

## Technology

**Interface**

Next.js · React · TypeScript

**Communication**

Socket.IO · WebSockets · Redis

**Data**

PostgreSQL · GraphQL

**Infrastructure**

Docker · Docker Compose · GitHub Actions

## Local development

View application logs.

```bash
docker compose logs app
```

Stop the application.

```bash
docker compose down
```

Restart the workspace.

```bash
docker compose up --wait
```

---

<div align="center">

**Plan together. Review together. Deliver together.**

Developed by [Arooj Khan](https://github.com/aroojkhan22)

</div>
