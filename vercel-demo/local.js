import init from 'sql.js'
import schema from '../drizzle/0000_board.sql'
import {api} from '../hosted/api.mjs'
import '../app/globals.css'
const key='relay.demo.v1'
const ready=init({locateFile:()=>'/sql-wasm.wasm'})
let queue=Promise.resolve()
async function handle(path,options={}){
 const SQL=await ready
 const saved=JSON.parse(localStorage.getItem(key)||'{}')
 const sql=saved.bytes?new SQL.Database(Uint8Array.from(atob(saved.bytes),c=>c.charCodeAt(0))):new SQL.Database()
 let dirty=!saved.bytes
 try{
 if(dirty)sql.run(schema)
 function prepare(query){
   let args=[]
   return {bind(...a){args=a;return this},
    first(){return this.all().results[0]},
    all(){const s=sql.prepare(query);try{s.bind(args);const results=[];while(s.step())results.push(s.getAsObject());return {results}}finally{s.free()}},
    run(){sql.run(query,args);dirty=true;return {meta:{changes:sql.getRowsModified()}}}}
 }
 const db={prepare,batch(list){sql.run('BEGIN');try{for(const item of list)item.run();sql.run('COMMIT')}catch(e){sql.run('ROLLBACK');throw e}}}
 const role=new URL(location.href).searchParams.get('demoRole')||'owner'
 const sessions=saved.sessions||{}
 const url=new URL(path,location.origin)
 const headers=new Headers(options.headers)
 const res=await api({url:url.href,method:options.method||'GET',headers:{get:n=>n.toLowerCase()==='cookie'?sessions[role]||'':headers.get(n)},json:async()=>JSON.parse(options.body),text:async()=>options.body},db)
 const session=res.headers.get('x-local-session')
 if(session)sessions[role]=session.split(';')[0]
 if(dirty||session){
 let data='',bytes=sql.export()
 for(let i=0;i<bytes.length;i+=8192)data+=String.fromCharCode(...bytes.subarray(i,i+8192))
 localStorage.setItem(key,JSON.stringify({bytes:btoa(data),sessions}))
 }
 if(path.endsWith('/invites')&&res.ok){
 const result=await res.json()
 const uri=new URL(result.url)
 return Response.json({url:location.origin+'/?demoRole='+crypto.randomUUID()+'&join='+uri.pathname.slice(8)})
 }
 return res
 }finally{sql.close()}
}
window.relayLocal=(...args)=>{
 const run=()=>handle(...args)
 const task=navigator.locks?navigator.locks.request(key,run):queue.then(run)
 queue=task.catch(()=>{})
 return task
}
async function start(){
 const u=new URL(location.href)
 if(u.searchParams.has('join')){
 const r=await window.relayLocal('/invite/'+encodeURIComponent(u.searchParams.get('join')))
 if(r.status!==303)throw Error('Open a fresh local invitation in this same browser.')
 const dest=new URL(r.headers.get('Location'),location.origin)
 dest.searchParams.set('demoRole',u.searchParams.get('demoRole'))
 history.replaceState(null,'',dest)
 }
 await ready
 await import('../hosted/client.tsx')
}
start().catch(e=>{document.getElementById('root').textContent=e.message+' Return to the homepage to open your board.'})
