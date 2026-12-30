// Cloudflare Workers Free + D1 binding DB. Pairing only, no file uploads.
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; connect-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}
function reply(text,status=200,type='text/plain'){
  return new Response(text,{status,headers:{...headers,'Content-Type':type+'; charset=UTF-8'}})
}
export default {
 async fetch(req,env){
  const u=new URL(req.url)
  if(req.method==='GET'&&Object.hasOwn(pages,u.pathname))return reply(pages[u.pathname],200,u.pathname==='/'?'text/html':'application/javascript')
  if(req.method!=='POST'||u.pathname!=='/pair'||req.headers.get('Origin')!==u.origin||req.headers.get('Content-Type')!=='application/json')return reply('',404)
  if(!req.headers.get('content-length')||Number(req.headers.get('content-length'))>26000)return reply('',413)
  const {id,op,data,owner}=await req.json().catch(()=>null)||{}
  if(!/^[a-f0-9]{64}$/.test(id)||typeof id!=='string')return reply('',400)
  const db=env.DB,now=Math.floor(Date.now()/1000)
  const run=(sql,...args)=>db.prepare(sql).bind(...args)
  const valid=typeof data==='string'&&/^[a-zA-Z0-9+/=]{64,24576}$/.test(data)
  try{
   if(op==='offer'&&valid&&typeof owner==='string'&&/^[a-f0-9]{32}$/.test(owner)){
    await db.batch([db.prepare('CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY,owner TEXT,offer TEXT,answer TEXT,expires INTEGER)'),db.prepare('CREATE INDEX IF NOT EXISTS expiry ON rooms(expires)'),run('DELETE FROM rooms WHERE id IN (SELECT id FROM rooms WHERE expires<=? LIMIT 100)',now),run('INSERT INTO rooms(id,owner,offer,expires) VALUES(?,?,?,?)',id,owner,data,now+600)])
    return reply('ok')
   }
   if(op==='delete'&&typeof owner==='string'){
    await run('DELETE FROM rooms WHERE id=? AND owner=?',id,owner).run()
    return reply('ok')
   }
   if(op==='answer'&&valid){
    const r=await run('UPDATE rooms SET answer=? WHERE id=? AND expires>? AND answer IS NULL',data,id,now).run()
    return r.meta.changes?reply('ok'):reply('',409)
   }
   if(op==='read'){
    const r=await run('SELECT offer,answer FROM rooms WHERE id=? AND expires>?',id,now).first()
    if(!r)return reply('',410)
    return r.answer?reply('',409):reply(r.offer)
   }
   if(op==='poll'&&typeof owner==='string'){
    const r=await run('SELECT answer FROM rooms WHERE id=? AND owner=? AND expires>?',id,owner,now).first()
    return r?reply(r.answer||''):reply('',410)
   }
   return reply('',400)
  }catch{return reply('Pairing unavailable',503)}
 }
}
