import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const build = await readFile('hosted/build.mjs','utf8');
const marker = 'await mkdir("dist/.openai"';
if (!build.includes(marker)) throw Error('Review hosted build before packaging');
await writeFile('hosted/assets-build.mjs', build.slice(0,build.indexOf(marker)));
await import('./assets-build.mjs');
const schema = (await readFile('drizzle/0000_board.sql','utf8'))
  .split('--> statement-breakpoint').map(s=>s.trim().replace(/^CREATE (TABLE|INDEX) /,'CREATE $1 IF NOT EXISTS ')).filter(Boolean);
await writeFile('dist/cloudflare.mjs', `import app from './server/index.js';
const schema = ${JSON.stringify(schema)};
let ready;
export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname.startsWith('/api/')) {
      ready ??= (async()=>{for(const sql of schema) await env.DB.prepare(sql).run()})().catch(err=>{ready=undefined;throw err});
      await ready;
    }
    return app.fetch(request, env);
  }
};`);
