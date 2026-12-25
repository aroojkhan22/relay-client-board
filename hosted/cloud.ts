export async function respond(req:Request){
 const url=new URL(req.url), method=req.method
 if(method!=='GET' && req.headers.get('origin')!=='https://relay-client-board.vercel.app')return Response.json({error:'Invalid origin'},{status:403})
 const session=req.headers.get('cookie')?.match(/(?:^|; *)relay_session=[a-f0-9-]{72}(?=;|$)/)?.[0].replace(/^; */,'')||''
 const body=method==='GET'?undefined:await req.text()
 if(body && body.length>64000)return new Response(null,{status:413})
 const r=await fetch('https://ejtqqxfbhsrdvlkcuhew.supabase.co/functions/v1/relay-cloud',{method,body,cache:'no-store',headers:{'x-board-session':session,'x-path':url.pathname+url.search}})
 const headers=new Headers({'content-type':'application/json','cache-control':'private, no-store'})
 const cookie=r.headers.get('x-session'),location=r.headers.get('x-redirect')
 if(cookie?.startsWith('relay_session='))headers.set('set-cookie',cookie)
 if(location?.startsWith('/?project=')){headers.set('location',location);return new Response(null,{status:303,headers})}
 return new Response(r.body,{status:r.status,headers})
}
