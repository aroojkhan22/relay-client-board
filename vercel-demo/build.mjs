import {build} from 'esbuild'
import {readFile,writeFile,copyFile,mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
await mkdir('out',{recursive:true})
await copyFile('node_modules/sql.js/dist/sql-wasm.wasm','out/sql-wasm.wasm')
await writeFile('out/index.html','<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Relay · Local project board</title><link rel="stylesheet" href="/board.css"><body><div id="root">Opening local workspace…</div><script src="/board.js"></script></body></html>')
await build({entryPoints:['./local.js'],bundle:true,minify:true,jsx:'automatic',outfile:'out/board.js',
 nodePaths:[resolve('node_modules')],loader:{'.sql':'text'},define:{'process.env.NODE_ENV':'"production"'},
 alias:{react:resolve('node_modules/react'),'react-dom':resolve('node_modules/react-dom')},
 plugins:[{name:'local-board',setup(b){
 b.onResolve({filter:/^(node:crypto|socket.io-client|fs|path|crypto)$/},({path})=>({path,namespace:'shim'}))
 b.onLoad({filter:/.*/,namespace:'shim'},({path})=>({contents:path==='node:crypto'?'export const randomUUID=()=>crypto.randomUUID()':path==='socket.io-client'?'export function io(){throw Error("Local mode uses polling")}':'module.exports={}'}))
 b.onLoad({filter:/hosted.*api[.]mjs$/},async({path})=>({loader:'js',contents:(await readFile(path,'utf8')).replaceAll('Set-Cookie','X-Local-Session')}))
 b.onLoad({filter:/app\/(Board|ReviewQueue)\.tsx$/},async ({path})=>({loader:'tsx',contents:(await readFile(path,'utf8'))
   .replaceAll('await fetch(', 'await window.relayLocal(')
   .replace('Workspace connected','Local demo · this browser')
   .replace('Invite someone to {project.name}.','Open this link in another tab of this browser to test a role. Other devices cannot access local data.')
   .replace('Create invite link','Create local preview link')}))
 }}]})
