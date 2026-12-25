# Relay · Client project board

**Next.js · TypeScript · PostgreSQL · Socket.IO · Redis · GraphQL**

A designer moves a task into review. A client opens an invitation, leaves feedback and approves the work. Both see the same decision on the board, even when their browsers connect to different server instances.

![GlowHaus project with tasks grouped by review status](docs/board.jpg)

[Quick start](#quick-start) · [Client review](#demo-the-client-review) · [GraphQL example](#graphql-review-queue) · [Deployment](#aws-deployment-and-github-actions)

## Quick start

With Docker Desktop running, open a terminal at the repository root.

```sh
docker compose up --build --wait
```

Open [localhost:3000](http://localhost:3000) to explore the Orbit Studio sample project. Guest sessions work without OAuth credentials. Use **Board** to move work, **List** to scan priorities and due dates, and **Review queue** to read comments on pending work.

If startup fails, check `docker compose logs app`. Stop the stack with `docker compose down` and restart with `docker compose up --wait`. The `board_data` volume keeps project data. A guest's access depends on the browser cookie.

## Demo the client review

1. As the project owner, add a task and move it to **In review**. Open the task to edit its description, priority, due date and assignee.
2. Choose **Share project**, create a **Client** invite and copy the link. Open it in a private window or separate browser profile to start a second identity.
3. In the client window, open the task, post feedback, and select **Request changes** or **Approve**. Watch the update in the owner window.
4. Refresh both windows. The latest status and conversation persist. Open another fresh profile with the project URL alone to check the membership boundary.

| Project role | Access |
| --- | --- |
| Owner | Manage tasks, read and post feedback, create client or editor invitations |
| Editor | Create, edit, move and delete tasks, post feedback |
| Client | View tasks, comment, approve a task in review or return it for changes |

The full-stack server issues single-use invitations with a seven-day expiry. Treat an unused invitation as a credential.

## How a change reaches another browser

```mermaid
flowchart LR
    A[Owner] --> B[Node API]
    B -->|Commit task| C[(PostgreSQL)]
    B -->|After commit| D[Socket.IO room]
    D --> E[Redis adapter]
    E --> F[Second instance]
    F -->|Notify| G[Client]
    G -->|Refresh board| F
```

## Architecture

The Next.js App Router serves a TypeScript/React interface. A custom Node server serves the board API, manages cookie-based sessions and handles Socket.IO connections. Each socket joins an authorized project room. Mutations commit to PostgreSQL before the server broadcasts a project change. Clients refetch the board on notification and reconnection. Two app processes share a Redis adapter so connected clients can receive changes from either process.

PostgreSQL holds users, sessions, OAuth state, project membership, invitations and task documents. Project-scoped write transactions lock the project row so concurrent changes are serialized. This design suits small client workspaces. A large board would benefit from separate task and comment rows and incremental updates.

The separate `hosted/` adapter runs the same board UI with Worker/D1 persistence and periodic refresh for the hosted preview. Google OAuth, Socket.IO and Redis run in the Node edition.

## Google sign-in

1. In Google Cloud, create a web application OAuth client. Set its authorized redirect URI to `http://localhost:3000/auth/google/callback`. For production, register the same path on the public HTTPS origin.
2. In PowerShell, run `Copy-Item .env.example .env`. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env`. Use the canonical address for `APP_ORIGIN`.
3. Run `docker compose up -d --wait`, open the account menu, and select **Continue with Google**.

An existing Google identity can regain its membership after signing in from another browser. Store production credentials in the deployment environment.

## Verify real-time delivery across replicas

```powershell
docker compose --profile scale up --build --wait
docker compose exec -T -e REPLICA_ORIGIN=http://replica:3000 app npm run smoke
```

The smoke script creates separate owner, client and unrelated guest sessions. It joins a project room on the second app instance, writes a task on the first and waits for the Socket.IO notification over Redis. It also tests private project reads and writes, invite replay, permitted client review actions, and persisted comments.

The extra instance exposes port 3001 for diagnostics. Use the canonical origin on port 3000 for interactive sessions. Both instances use one database, Redis service and origin.

## Development

Docker Compose runs all services together. For local Node development, use Node 22.13 or newer and running PostgreSQL and Redis services.

```powershell
npm ci
$env:DATABASE_URL = 'postgresql://relay:relay_local@localhost:5432/relay'
$env:REDIS_URL = 'redis://localhost:6379'
$env:APP_ORIGIN = 'http://localhost:3000'
npm run dev
```

The example URLs assume databases accessible from the host at the listed ports. The included Compose stack uses an internal network for databases. To test the production build against your host-accessible services, run `npm run build` followed by `npm start`. Run `npm run typecheck` for a standalone TypeScript check and `npm test` for the included automated tests.

## AWS deployment and GitHub Actions

The workflow in `.github/workflows/board.yml` builds the production app, starts PostgreSQL, Redis and two app instances, then runs the tests on pull requests and pushes to `main`. Production deployments require your AWS account configuration.

**First deployment**

1. Prepare a VPC with two public subnets across availability zones for the load balancer, private app subnets with outbound connectivity, and a dedicated app security group. Prepare PostgreSQL and Redis endpoints reachable from that group, an ECR repository, a validated ACM certificate for the domain and an ECS task execution role. For RDS with certificate verification, place the AWS RDS trust bundle in `deploy/rds-global-bundle.pem` before building and include `sslmode=verify-full&sslrootcert=/app/deploy/rds-global-bundle.pem` in the database URL. Use a TLS Redis URL beginning with `rediss://` when transit encryption is enabled.
2. Create a Secrets Manager JSON secret with string keys `DATABASE_URL`, `REDIS_URL`, `GOOGLE_CLIENT_ID`, and `GOOGLE_CLIENT_SECRET`. Use empty strings for the Google keys when running with guest identities. Grant the task execution role access to this secret, its encryption key if applicable, image pulls and CloudWatch logs.
3. Build the initial image for `linux/amd64`, sign in to your ECR registry, and push it to the repository. With Docker Buildx, the command after login is `docker buildx build --platform linux/amd64 --push -t YOUR_ECR_URI:initial .`.
4. Open CloudFormation in the same region and create a stack from `deploy/ecs.yaml`. Fill its input fields using the prepared resources and image URI. It creates a Fargate cluster, two service tasks, an HTTPS load balancer with a readiness check at `/healthz`, and a log group. AWS bills these resources while active.
5. Use the stack's load-balancer DNS and hosted-zone outputs to create your domain's DNS record. Set `APP_ORIGIN` to that HTTPS domain during stack creation and register its OAuth redirect URI. Sign in and repeat the two-browser review flow.

**Enable releases from GitHub**

Create a GitHub OIDC deployment role trusted for your repository's `production` environment. Grant ECR push and image lookup, ECS service and task-definition operations, and `iam:PassRole` for the execution role. Configure these GitHub Actions repository variables.

| Variable | Value |
| --- | --- |
| `AWS_REGION` | AWS region containing the cluster and ECR repository |
| `AWS_DEPLOY_ROLE_ARN` | OIDC deployment role ARN |
| `ECR_REPOSITORY` | Repository name within ECR |
| `ECS_CLUSTER`, `ECS_SERVICE` | Cluster and service outputs from the stack |
| `ECS_CONTAINER` | `relay` for the included template |
| `DEPLOY_TO_AWS` | `true` to enable releases from `main` after checks pass |

The deployment job pushes a commit-tagged image, reads the digest from ECR, updates the current ECS task definition by digest, and waits for service stability. The stack enables the ECS deployment circuit breaker with rollback. Apply future CloudFormation updates with the image URI matching the intended release.

## GraphQL review queue

Choose **Review queue** in the sidebar to see tasks awaiting review, their assignees and their comment threads. Select a task title to open it. Approving the task removes it from the queue.

Send JSON with a `query` and optional `variables` to `POST /api/projects/{projectId}/graphql` using the same session as the board. Owners, editors and invited clients can query their projects. Omitting the assignee variable returns every task in review.

```graphql
query ReviewQueue($assignee: String) {
  reviewTasks(assignee: $assignee) {
    id
    title
    assignee
    comments { author body }
  }
}
```


---

Built by [Arooj Khan](https://github.com/aroojkhan22) · [Portfolio](https://arooj-portfolio-ivory.vercel.app/)
