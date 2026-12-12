# Hosted demo

This edition renders the same React task board as the Next.js app. A Cloudflare Worker handles HTTP requests and D1 stores projects, tasks, invitations and comments. The browser refreshes board data every four seconds. The main application in the repository root uses PostgreSQL, Socket.IO and Redis.

Run `npm ci` in the repository root to install GraphQL. Then run `npm ci` in this directory, then `npm run build` to generate the Worker and hosting metadata in the root `dist` directory. Bind a D1 database as `DB` and apply the SQL in `drizzle/` before serving traffic. Run `node --test hosted/api.test.mjs` from the repository root using Node 22.13 or later.

Each fresh browser session starts with a sample project. Invite links grant project access within the site's hosting audience. For an independent client session, open the invitation in another browser profile that can access the site. The Next.js version supports configuring Google sign-in for persistent user identity.
